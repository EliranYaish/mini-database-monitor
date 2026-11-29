#!/usr/bin/env node
// Mini DBM load generator.
//
//   export DATABASE_URL='postgresql://user:pass@host:5432/postgres'
//   node load.js check     verify connectivity + pg_stat_statements access
//   node load.js seed      create schema and seed data (~150 MB, a few minutes)
//   node load.js run       generate workload until Ctrl+C (or --minutes N)
//   node load.js regress   drop an index -> one query gets much slower
//   node load.js heal      recreate the index
//   node load.js reset     try pg_stat_statements_reset() (may not be permitted)
//
// Opens at most 7 connections, safe for free tiers.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_NAME = 'mini-dbm-load';

function connectionConfig() {
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    console.error('DATABASE_URL is not set. See README "Database setup".');
    process.exit(1);
  }
  const url = new URL(raw);
  // We set SSL explicitly below; an sslmode in the URL would override it.
  url.searchParams.delete('sslmode');
  const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  return {
    connectionString: url.toString(),
    ssl: local || process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: false },
    application_name: APP_NAME,
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
let stopping = false;

async function withClient(fn) {
  const client = new pg.Client(connectionConfig());
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end().catch(() => {});
  }
}

// ---------- commands ----------

async function check() {
  await withClient(async (c) => {
    const v = await c.query('SHOW server_version');
    console.log(`Connected. PostgreSQL ${v.rows[0].server_version}`);
    try {
      await c.query('CREATE EXTENSION IF NOT EXISTS pg_stat_statements');
    } catch (e) {
      console.log(`  (could not CREATE EXTENSION: ${e.message} - may already exist in another schema)`);
    }
    const ext = await c.query(
      `SELECT n.nspname AS schema, e.extversion
         FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
        WHERE e.extname = 'pg_stat_statements'`);
    if (!ext.rows.length) throw new Error('pg_stat_statements is not installed and could not be created.');
    const { schema, extversion } = ext.rows[0];
    console.log(`pg_stat_statements ${extversion} installed in schema "${schema}"`);
    const n = await c.query(`SELECT count(*)::int AS n FROM ${schema}.pg_stat_statements`);
    console.log(`pg_stat_statements readable: ${n.rows[0].n} rows`);
    const hidden = await c.query(
      `SELECT count(*)::int AS n FROM ${schema}.pg_stat_statements WHERE query = '<insufficient privilege>'`);
    if (hidden.rows[0].n > 0) {
      console.log(`  note: ${hidden.rows[0].n} rows show "<insufficient privilege>" (other roles' queries). That is fine.`);
    }
    const act = await c.query('SELECT count(*)::int AS n FROM pg_stat_activity');
    console.log(`pg_stat_activity readable: ${act.rows[0].n} sessions`);
    const seeded = await c.query(`SELECT to_regclass('public.orders') IS NOT NULL AS ok`);
    console.log(seeded.rows[0].ok ? 'Demo schema present.' : 'Demo schema missing -> run: node load.js seed');
    console.log('\nAll good.');
  });
}

async function seed() {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  console.log('Seeding (this takes 1-5 minutes on a free tier)...');
  const t0 = Date.now();
  await withClient((c) => c.query(sql));
  console.log(`Done in ${Math.round((Date.now() - t0) / 1000)} s.`);
}

async function regress() {
  await withClient((c) => c.query('DROP INDEX IF EXISTS idx_orders_customer_id'));
  console.log('Dropped idx_orders_customer_id. "orders by customer" queries will now be much slower.');
}

async function heal() {
  await withClient((c) => c.query('CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders (customer_id)'));
  console.log('Recreated idx_orders_customer_id.');
}

async function reset() {
  await withClient(async (c) => {
    try {
      await c.query('SELECT pg_stat_statements_reset()');
      console.log('pg_stat_statements counters reset.');
    } catch (e) {
      console.log(`Reset not permitted on this provider (${e.message}).`);
      console.log('Counters also reset whenever the server restarts (e.g. Neon compute suspend).');
    }
  });
}

// ---------- workload ----------

function loop(name, intervalMs, fn) {
  return (async () => {
    while (!stopping) {
      try {
        await fn();
      } catch (e) {
        if (!stopping) console.warn(`[${name}] ${e.message}`);
      }
      await sleep(intervalMs());
    }
  })();
}

async function run(minutes) {
  const pool = new pg.Pool({ ...connectionConfig(), max: 4 });
  const idleClient = new pg.Client(connectionConfig());
  const lockHolder = new pg.Client(connectionConfig());
  const lockWaiter = new pg.Client(connectionConfig());
  await Promise.all([idleClient.connect(), lockHolder.connect(), lockWaiter.connect()]);
  for (const c of [idleClient, lockHolder, lockWaiter]) c.on('error', (e) => console.warn(e.message));
  pool.on('error', (e) => console.warn(e.message));

  const workers = [
    // 1. Fast PK lookups: very high call count, tiny latency.
    loop('pk-lookup', () => rnd(20, 60), () =>
      pool.query('SELECT id, email, city FROM customers WHERE id = $1', [rnd(1, 50000)])),

    // 2. Orders by customer: fast while idx_orders_customer_id exists ("regress" makes it slow).
    loop('orders-by-customer', () => rnd(150, 300), () =>
      pool.query(
        'SELECT id, status, total, created_at FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 20',
        [rnd(1, 50000)])),

    // 3. Reporting query: sequential scan over orders, no index on created_at.
    loop('weekly-report', () => rnd(4000, 6000), () =>
      pool.query(`SELECT status, count(*), sum(total) FROM orders
                   WHERE created_at > now() - interval '7 days' GROUP BY status`)),

    // 4. Missing FK index: order_items.order_id is not indexed -> seq scan of 1.5M rows.
    loop('order-total', () => rnd(1500, 2500), () =>
      pool.query('SELECT sum(qty * price) AS total FROM order_items WHERE order_id = $1', [rnd(1, 500000)])),

    // 5. N+1 pattern: a burst of 20 single-row lookups instead of one IN (...) query.
    loop('n-plus-one', () => rnd(2000, 3000), async () => {
      for (let i = 0; i < 20; i++) {
        await pool.query('SELECT name, price FROM products WHERE id = $1', [rnd(1, 2000)]);
      }
    }),

    // 6. Light writes.
    loop('writes', () => rnd(800, 1200), async () => {
      await pool.query(
        `INSERT INTO orders (customer_id, status, total, created_at) VALUES ($1, 'new', $2, now())`,
        [rnd(1, 50000), rnd(10, 1000)]);
      await pool.query(`UPDATE customers SET city = city WHERE id = $1`, [rnd(1, 50000)]);
    }),

    // 7. Idle in transaction: opens a transaction, then does nothing for ~45 s.
    loop('idle-in-tx', () => 5000, async () => {
      await idleClient.query('BEGIN');
      await idleClient.query('SELECT count(*) FROM customers WHERE city = $1', ['Linz']);
      await sleep(45000);
      await idleClient.query('COMMIT');
    }),

    // 8. Blocking: holder keeps a row lock for 20 s; waiter tries to update the same row.
    loop('lock-holder', () => 10000, async () => {
      await lockHolder.query('BEGIN');
      await lockHolder.query('UPDATE products SET price = price WHERE id = 1');
      await sleep(20000);
      await lockHolder.query('COMMIT');
    }),
    loop('lock-waiter', () => 5000, async () => {
      await sleep(2000); // let the holder grab the lock first
      await lockWaiter.query(`SET lock_timeout = '25s'`);
      await lockWaiter.query('UPDATE products SET price = price WHERE id = 1');
    }),
  ];

  const stop = async () => {
    if (stopping) return;
    stopping = true;
    console.log('\nStopping workload...');
    setTimeout(() => process.exit(0), 3000).unref();
    await Promise.allSettled([pool.end(), idleClient.end(), lockHolder.end(), lockWaiter.end()]);
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  if (minutes) setTimeout(stop, minutes * 60000);

  console.log(`Workload running${minutes ? ` for ${minutes} min` : ''} (application_name=${APP_NAME}). Ctrl+C to stop.`);
  await Promise.allSettled(workers);
}

// ---------- main ----------

const [cmd, ...rest] = process.argv.slice(2);
const minIdx = rest.indexOf('--minutes');
const minutes = minIdx >= 0 ? Number(rest[minIdx + 1]) : undefined;

const commands = { check, seed, run: () => run(minutes), regress, heal, reset };
if (!commands[cmd]) {
  console.log('Usage: node load.js <check|seed|run [--minutes N]|regress|heal|reset>');
  process.exit(cmd ? 1 : 0);
}
commands[cmd]().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
