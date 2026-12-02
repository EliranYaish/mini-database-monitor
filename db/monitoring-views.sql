-- Read functions for the React UI (called through supabase-js: supabase.schema('monitoring').rpc(...)).
-- Run after db/monitoring-schema.sql (the collector creates it) and db/supabase-expose-monitoring.sql.
--
-- Functions instead of plain views because the time window must be a parameter.
-- queryid is returned as text: it is a 64-bit integer and JavaScript numbers lose precision above 2^53.

-- Top queries in the last N minutes, most expensive (total time) first.
CREATE OR REPLACE FUNCTION monitoring.top_queries(window_minutes int DEFAULT 15)
RETURNS TABLE (
  queryid  text,
  query    text,
  calls    bigint,
  total_ms double precision,
  mean_ms  double precision,
  rows     bigint
)
LANGUAGE sql STABLE AS $$
  SELECT i.queryid::text                                   AS queryid,
         max(s.query)                                      AS query,
         sum(i.calls)::bigint                              AS calls,
         sum(i.total_exec_time)                            AS total_ms,
         sum(i.total_exec_time) / nullif(sum(i.calls), 0)  AS mean_ms,
         sum(i.rows)::bigint                               AS rows
    FROM monitoring.statement_interval i
    JOIN monitoring.statement s USING (queryid, dbid, userid)
   WHERE i.ts >= now() - make_interval(mins => window_minutes)
   GROUP BY i.queryid
   ORDER BY sum(i.total_exec_time) DESC
   LIMIT 200
$$;

-- One query over time: mean latency and calls per interval.
CREATE OR REPLACE FUNCTION monitoring.query_series(p_queryid text, window_minutes int DEFAULT 15)
RETURNS TABLE (
  ts      timestamptz,
  calls   bigint,
  mean_ms double precision
)
LANGUAGE sql STABLE AS $$
  SELECT i.ts                                              AS ts,
         sum(i.calls)::bigint                              AS calls,
         sum(i.total_exec_time) / nullif(sum(i.calls), 0)  AS mean_ms
    FROM monitoring.statement_interval i
   WHERE i.queryid = p_queryid::bigint
     AND i.ts >= now() - make_interval(mins => window_minutes)
   GROUP BY i.ts
   ORDER BY i.ts
$$;

GRANT EXECUTE ON FUNCTION monitoring.top_queries(int)           TO anon, authenticated;
GRANT EXECUTE ON FUNCTION monitoring.query_series(text, int)    TO anon, authenticated;
