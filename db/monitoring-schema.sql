-- Tables written by the collector (also applied idempotently when the collector starts).
-- `pg_stat_statements` counters are cumulative; these tables store what happened between two polls.

CREATE SCHEMA IF NOT EXISTS monitoring;

-- One row per statement: the query text is stored once.
CREATE TABLE IF NOT EXISTS monitoring.statement (
  queryid    bigint      NOT NULL,
  dbid       oid         NOT NULL,
  userid     oid         NOT NULL,
  query      text        NOT NULL,
  first_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (queryid, dbid, userid)
);

-- One row per statement per interval (deltas, not totals).
CREATE TABLE IF NOT EXISTS monitoring.statement_interval (
  ts               timestamptz      NOT NULL,  -- end of the interval
  interval_seconds double precision NOT NULL,
  queryid          bigint           NOT NULL,
  dbid             oid              NOT NULL,
  userid           oid              NOT NULL,
  calls            bigint           NOT NULL,  -- calls in this interval
  total_exec_time  double precision NOT NULL,  -- ms spent in this interval
  mean_exec_time   double precision NOT NULL,  -- total_exec_time / calls, ms
  rows             bigint           NOT NULL,
  was_reset        boolean          NOT NULL DEFAULT false  -- counters restarted before this interval
);

CREATE INDEX IF NOT EXISTS statement_interval_ts_idx      ON monitoring.statement_interval (ts DESC);
CREATE INDEX IF NOT EXISTS statement_interval_queryid_idx ON monitoring.statement_interval (queryid, ts DESC);
