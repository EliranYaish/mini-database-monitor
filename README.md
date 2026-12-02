# Mini Database Monitor

A small tool that answers: *which queries are slowing the database down, and since when?*

- **Collector** (Java, Spring Boot) polls `pg_stat_statements` every N seconds and stores per-interval deltas in a
  `monitoring` schema in the same database.
- **UI** (React, TypeScript) shows the top queries of the last 5 / 15 / 60 minutes, colour-coded by latency; clicking a
  query shows its mean latency and calls per interval.

```
collector/   Java 21, Spring Boot 3.5, Gradle, JdbcTemplate, Lombok, JUnit 5, Mockito
ui/          React 18, TypeScript, Vite, recharts, supabase-js, Vitest
db/          schema.sql (demo shop, from the assignment), monitoring-schema.sql, monitoring-views.sql,
             supabase-expose-monitoring.sql
load/        seed and workload generator (from the assignment)
```

## Contents

1. [How to run it](#1-how-to-run-it)
2. [Database provider](#2-database-provider)
3. [Key decisions and trade-offs](#3-key-decisions-and-trade-offs)
4. [Use cases and how each was verified](#4-use-cases-and-how-each-was-verified)
5. [AI usage](#5-ai-usage)
6. [What I would do next](#6-what-i-would-do-next)

---

## 1. How to run it

Requirements: JDK 21, Node 18+, a Supabase project (see section 2). Every command is shown for **Windows
(PowerShell)** and for **macOS / Linux (bash)**. Environment variables set in a shell last only for that terminal
window; set them again in each new one.

**Step 1: seed the demo shop and start traffic.** Use the Session pooler connection string and URL-encode special
characters in the password.

Windows (PowerShell):

```powershell
cd load
npm install
$env:DATABASE_URL = 'postgresql://USER:PASSWORD@HOST:5432/postgres'
node load.js check
node load.js seed
node load.js run          # keep it running while you try the tool
```

macOS / Linux (bash):

```bash
cd load
npm install
export DATABASE_URL='postgresql://USER:PASSWORD@HOST:5432/postgres'
node load.js check
node load.js seed
node load.js run          # keep it running while you try the tool
```

**Step 2: start the collector.** It reads the connection from environment variables (see
[`collector/.env.example`](collector/.env.example)); nothing secret is in the repository.

| Variable | Meaning | Default |
|---|---|---|
| `DB_HOST` | Session pooler host | required |
| `DB_PORT` | port | `5432` |
| `DB_NAME` | database | `postgres` |
| `DB_USER` | e.g. `postgres.<project-ref>` | required |
| `DB_PASSWORD` | database password | required |
| `POLL_SECONDS` | polling interval | `15` |

Windows (PowerShell):

```powershell
$env:DB_HOST = 'aws-0-<region>.pooler.supabase.com'
$env:DB_USER = 'postgres.<project-ref>'
$env:DB_PASSWORD = '<your-db-password>'
cd collector
.\gradlew.bat bootRun
```

macOS / Linux (bash):

```bash
export DB_HOST='aws-0-<region>.pooler.supabase.com'
export DB_USER='postgres.<project-ref>'
export DB_PASSWORD='<your-db-password>'
cd collector
./gradlew bootRun
```

Here the password is used as is, with no URL-encoding. In IntelliJ, set the same variables under
Run > Edit Configurations > Environment variables instead of in a shell.

On start it creates the tables and read functions **only if they are missing**. Expect `baseline taken`, then
`stored N statement deltas for the last 15s` on every poll. The first poll stores nothing: it only sets the baseline.

**Step 3: let the UI read the schema (Supabase, once).**

1. In the SQL editor, run `db/supabase-expose-monitoring.sql` (grants read access to `anon`). Run it again if the
   tables were created after the first run.
2. In the dashboard, Data API settings, add `monitoring` to **Exposed schemas** and save. Until then the API answers
   `Invalid schema: monitoring`; without the grants it answers `permission denied for schema monitoring`.

**Step 4: start the UI.**

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable key) in `ui/.env.local`, a file that git ignores.

Windows (PowerShell):

```powershell
cd ui
copy .env.example .env.local     # then edit .env.local
npm install
npm run dev                      # http://localhost:5173
```

macOS / Linux (bash):

```bash
cd ui
cp .env.example .env.local       # then edit .env.local
npm install
npm run dev                      # http://localhost:5173
```

**Tests.**

Windows (PowerShell):

```powershell
cd collector; .\gradlew.bat test      # 16 tests
cd ..\ui;     npm test                # 14 tests
```

macOS / Linux (bash):

```bash
(cd collector && ./gradlew test)      # 16 tests
(cd ui && npm test)                   # 14 tests
```

**Try the scenarios** (from `load/`, while the workload and the collector are running): `node load.js regress` drops an
index and one query becomes slow, `node load.js heal` restores it, `node load.js reset` resets the counters.

---

## 2. Database provider

**Supabase** (free tier), PostgreSQL with `pg_stat_statements`.

- Connection through the **Session pooler** (IPv4, port 5432). The direct connection may be IPv6-only, and the
  Transaction pooler (6543) breaks session-level behaviour and prepared statements.
- `pg_stat_statements` is installed in the `extensions` schema. The collector does not hard-code that: it asks
  `pg_extension` where the extension lives (as `load.js check` does), so it also works where it is in `public`.
- Because the provider is Supabase, the UI reads the `monitoring` schema **directly with `supabase-js`** and the public
  (publishable) key. There is **no backend API**. Two SQL functions do the aggregation (see below).

---

## 3. Key decisions and trade-offs

### Table design

| Table | Content |
|---|---|
| `monitoring.statement` | `queryid, dbid, userid` (key), `query`, `first_seen`. The SQL text is stored **once**. |
| `monitoring.statement_interval` | one row per statement per interval: `ts, interval_seconds, queryid, dbid, userid, calls, total_exec_time, mean_exec_time, rows, was_reset`. Indexes on `(ts)` and `(queryid, ts)`. |

- Splitting the text from the facts keeps the fact table small (a row is a few numbers, not a SQL string).
- The UI reads through two functions, not views, because the time window must be a parameter:
  `monitoring.top_queries(window_minutes)` and `monitoring.query_series(queryid, window_minutes)`. The mean is
  `sum(total time) / sum(calls)`, never an average of means. `queryid` is returned as **text**: it is a 64-bit integer
  and JavaScript numbers lose precision above 2^53.

### Delta and reset logic

`pg_stat_statements` counters are cumulative since the last reset, so the collector stores `current - previous`. The
logic is a pure class, `DeltaCalculator`, covered by unit tests.

| Situation | Handling |
|---|---|
| Normal | delta = current − previous; interval mean = Δtotal / Δcalls (never the cumulative `mean_exec_time`) |
| Global reset (restart, idle suspend, `pg_stat_statements_reset()`) | detected by a changed `pg_stat_statements_info.stats_reset`; counters restarted at 0, so delta = current values, never negative |
| Reset of one statement, or eviction and re-entry | its `calls` or total time went **down**; delta = current values for that statement only |
| Statement seen for the first time | it started at 0, so delta = current values |
| First poll after the collector starts | baseline only, nothing stored (the interval is unknown) |
| No new calls | no row |

Related decisions:

- The interval length is measured between the two actual snapshots, not assumed to be `POLL_SECONDS`.
- If a write fails, the baseline is **not** advanced, so the next interval covers the longer period and nothing is lost.
- **Own queries are ignored:** every SQL the collector sends starts with the comment `/* mini-dbm-collector */`
  (`pg_stat_statements` keeps comments and has no `application_name`), and the read filters it out. Statements of
  platform roles (`collector.ignored-roles`: Supabase internals plus `anon`, `authenticated`, `service_role`) and
  rows hidden from the collector's role are skipped too.
- **Code structure:** `config`, `model`, `repository` (one class per table or source, SQL kept next to its parameter
  binding as constants), `service` (`CollectorService` schedules, `IntervalService` owns the transaction). No
  controller: the collector serves no HTTP.
- **UI:** one page with a sortable, scrollable table (long SQL clamped to two lines, shown in full with a Copy button in
  the panel), a chart that opens on click and closes on a second click, loading / empty / error states, and colour by
  mean latency (under 100 ms green, 100–400 yellow, 400–1000 orange, 1000 and over red; thresholds in
  `ui/src/lib/severity.ts`). Bonus implemented (one): window selector 5 / 15 / 60 minutes with auto-refresh.

### Trade-offs and known limitations

- In the interval where a reset happens, the calls made before the reset are lost (their counters are gone). I chose to
  under-report rather than report something wrong. `was_reset` marks these intervals; the UI does not show it yet.
- The interval timestamp comes from the collector's clock while the UI window uses the database's `now()`; a large
  clock skew would shift the window.
- Tables and functions are created only if missing, so an edited function is **not** replaced on the next start; drop it
  or run the SQL file by hand.
- `monitoring-views.sql` grants to `anon` and `authenticated`, which exist on Supabase but not on plain PostgreSQL;
  the collector would fail on start there.
- SSL is always on (`sslmode=require`), so a local PostgreSQL without SSL needs a small change.
- `statement_interval` grows without limit (a few dozen rows every 15 seconds): fine for the assignment, not for long
  runs.
- **No integration test against a real PostgreSQL.** The 16 collector tests cover the delta and reset logic (no
  database), the service flow (mocked repositories) and the own-query filter (checks the SQL text only). The SQL itself
  (`READ_STATEMENTS`, the `ON CONFLICT` inserts, `SchemaInitializer`, the read functions) never runs in an automated
  test; I verified it by hand against Supabase (regress / heal / reset, and 0 of 63 stored statements carrying the
  collector's marker). I left it out because `pg_stat_statements` needs `shared_preload_libraries`, so a test container
  needs a custom setup and Docker on the reviewer's machine, which could make a plain `gradlew test` fail. See section 6.
- Statements of the same role as the collector (`postgres` here) are all collected, including pooler noise such as
  `DISCARD ALL`; there is no text-based filter.

---

## 4. Use cases and how each was verified

| # | Use case | How it was verified |
|---|---|---|
| 1 | As an on-call engineer, I can see which query consumed the most database time in the last 15 minutes. | **Manual:** with `load.js run` active, the weekly report, the unindexed `order_items` lookup and the lock-wait `UPDATE products` are at the top by total time. **Automated:** `format.test.ts` (sorting by total, mean and calls, both directions, input not mutated). |
| 2 | As an on-call engineer, I can tell when a query got slower and when it recovered. | **Manual, `load.js`:** `regress` dropped the index; the orders-by-customer query went from a mean of 1–5 ms to about 400 ms (peak 880 ms) with fewer calls per interval; `heal` brought it back to 1–3 ms within a few intervals. |
| 3 | As an operator, I can trust the numbers after a counter reset. | **Automated:** `DeltaCalculatorTest` (global reset, also when counters already grew past the old values; reset of one statement; never negative). **Manual:** `load.js reset` produced one interval with a small, plausible call count, then normal values; no negative or huge values. |
| 4 | As an operator, a collector that restarts, fails or is stopped does not distort the history. | **Automated:** `CollectorServiceTest` (first poll is baseline only; after a restart the next interval is one poll long; a failed write keeps the old baseline; a failed read does not stop polling). **Manual:** the collector was stopped and restarted several times; the first interval after each gap was normal. |
| 5 | As an operator, the collector's own queries and the platform's internal traffic do not pollute the list. | **Automated:** `OwnQueriesFilterTest` (every collector SQL carries the marker, the filter matches it, ignored roles are excluded). **Manual:** 0 of 63 stored statements contained the marker; internal API statements that were still showing led to the role fix (section 5). |
| 6 | As an on-call engineer, I get a clear screen in every state. | **Manual:** loading while fetching; the error state seen live (`Invalid schema: monitoring` before the schema was exposed); the empty state with the workload stopped and the 5-minute window. **Automated:** `severity.test.ts` (colour boundaries at 99.9 / 100 / 399.9 / 400 / 999.9 / 1000 ms). |

---

## 5. AI usage

**Tool:** Claude Code (Claude Sonnet 5.5) in the desktop app. **Used for:** reading the assignment and helper scripts,
drafting the collector, SQL, UI and tests, running builds and tests, reading results through the same read-only API the
UI uses, and reviewing code together with me. Each row below is a design point: what the AI first did or suggested, and
what I decided, whether that was to change it or to keep it.

| Topic | What the AI first did or suggested | What I decided |
|---|---|---|
| Framework | recommended plain Java: Spring adds little to a collector this small | **Spring Boot** with Gradle |
| Structure | one flat package | layers: `config`, `model`, `repository`, `service` |
| Injection | explicit constructors | I asked about `@Autowired` / Lombok: constructor injection with `@RequiredArgsConstructor` |
| Repository | one `IntervalRepository` wrote to two tables and held `@Transactional` | split into `StatementRepository`, `StatementIntervalRepository` and an `IntervalService` that owns the transaction |
| Delta and reset logic | designed and implemented by the AI (reset detection by `stats_reset` and by a falling counter, first poll as baseline only, first-seen statements counted from zero); I approved it in the plan | verified, not rewritten: unit tests for each case, and a real `load.js reset` against the database (use cases 3 and 4) |
| Table design | proposed two tables (`statement` for the text, `statement_interval` for the numbers) and mentioned a single table as a simpler option | I asked for the pros and cons, and kept **two tables**: the SQL text is stored once instead of in every row (about 290,000 rows a day), and old intervals can be deleted without losing the text. The price is a join on read and a transaction on write. |
| SQL placement | marker and SQL strings inline in the methods | SQL as text-block constants next to each repository, shared names in a `SqlConstants` class |
| Configuration | parsed `DATABASE_URL` as well as `collector.db.*` | removed `DATABASE_URL`; settings come from environment variables referenced in `application.yml`; no password in the repository, as the assignment requires |
| Code review | listed: `GRANT` to `anon` failing outside Supabase, collector clock vs database clock, functions not refreshed once they exist, the name `was_reset`, no retention, SSL always on | I rejected its fix for the clock (an extra `SELECT now()` per poll) and chose to change nothing; these are documented in section 3 and below |
| Noise in results | filtered by a list of internal role names | asked to hide Supabase's own statements (see the example below) |
| UI | table and chart stacked | chart on the right, closed by default, opened on click, closed by a second click, switched by clicking another row; colours with my thresholds (100 / 400 / 1000 ms), text only on orange and red; sources split by type (`api`, `components`, `hooks`, `lib`, `types`, `styles`) |

I ran the load scenarios (`regress`, `heal`, `reset`) myself; the AI read the results from the API and checked them
against what I saw.

**Where the AI was wrong or misleading.** To hide Supabase's internal queries it filtered by *role name* and listed
`supabase_admin`, `authenticator`, `pgbouncer` and a few others, and said that would clean the list. I saw in the UI that
`pgrst_source ...` queries were still there. They are PostgREST calls made for this UI, and
`pg_stat_statements.userid` is the role the statement runs as, which the Data API switches to `anon` (or
`authenticated` / `service_role`). The list was missing exactly those roles; adding them fixed it. A smaller case: a
test contained a meaningless assertion (`assertFalse(false)`) that could never fail; I found it in review and replaced
it with checks on what should actually happen.

---

## 6. What I would do next

- Read the time from the database, and make the `GRANT`s conditional on the roles existing, so it runs on any
  PostgreSQL.
- Use a migration tool (Flyway) instead of "create if missing", and add a retention job that deletes old intervals.
- Run the collector with a dedicated least-privilege database role.
- Mark reset intervals (`was_reset`) in the chart, and alert when a query's mean crosses a threshold.
- An integration test with a real PostgreSQL (Testcontainers) for the read query and the own-query filter; a UI
  component test or a Playwright flow; code-split the UI bundle (about 800 kB, mostly recharts).
- The "current sessions" view from `pg_stat_activity`, to show the lock waits that `load.js` produces.
