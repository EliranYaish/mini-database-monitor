-- Mini DBM home assignment: demo "shop" schema + seed data.
-- Run with:  node load/load.js seed     (recommended; disables statement timeouts)
-- or:        psql "$DATABASE_URL" -f db/schema.sql
--
-- Size: ~150 MB, fits in Supabase / Neon free tiers.
-- Intentional design flaws (part of the exercise - do NOT fix them):
--   * order_items.order_id has a foreign key but NO index
--   * orders.created_at / orders.status are not indexed

SET statement_timeout = 0;

CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

DROP TABLE IF EXISTS order_items, orders, products, customers CASCADE;

CREATE TABLE customers (
  id          bigint PRIMARY KEY,
  email       text        NOT NULL,
  city        text        NOT NULL,
  created_at  timestamptz NOT NULL
);

CREATE TABLE products (
  id        bigint PRIMARY KEY,
  name      text          NOT NULL,
  category  text          NOT NULL,
  price     numeric(10,2) NOT NULL
);

CREATE TABLE orders (
  id           bigserial PRIMARY KEY,
  customer_id  bigint        NOT NULL REFERENCES customers(id),
  status       text          NOT NULL,
  total        numeric(12,2) NOT NULL,
  created_at   timestamptz   NOT NULL
);

CREATE TABLE order_items (
  id          bigserial PRIMARY KEY,
  order_id    bigint        NOT NULL REFERENCES orders(id),   -- no index on purpose
  product_id  bigint        NOT NULL REFERENCES products(id),
  qty         int           NOT NULL,
  price       numeric(10,2) NOT NULL
);

SELECT setseed(0.42);

INSERT INTO customers
SELECT g,
       'user' || g || '@example.com',
       (ARRAY['Vienna','Linz','Graz','Tel Aviv','Haifa','Boston','Detroit','Barcelona'])[1 + (g % 8)],
       now() - (random() * interval '3 years')
FROM generate_series(1, 50000) g;

INSERT INTO products
SELECT g,
       'Product ' || g,
       (ARRAY['books','games','garden','kitchen','sports','toys'])[1 + (g % 6)],
       round((5 + random() * 495)::numeric, 2)
FROM generate_series(1, 2000) g;

INSERT INTO orders (customer_id, status, total, created_at)
SELECT 1 + floor(random() * 50000)::bigint,
       (ARRAY['new','paid','shipped','delivered','cancelled'])[1 + floor(random() * 5)::int],
       round((10 + random() * 990)::numeric, 2),
       now() - (random() * interval '2 years')
FROM generate_series(1, 500000);

INSERT INTO order_items (order_id, product_id, qty, price)
SELECT 1 + floor(random() * 500000)::bigint,
       1 + floor(random() * 2000)::bigint,
       1 + floor(random() * 5)::int,
       round((5 + random() * 495)::numeric, 2)
FROM generate_series(1, 1500000);

CREATE INDEX idx_orders_customer_id ON orders (customer_id);

ANALYZE customers, products, orders, order_items;
