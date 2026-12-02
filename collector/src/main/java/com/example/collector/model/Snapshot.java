package com.example.collector.model;

import java.time.Instant;
import java.util.Map;

/**
 * One poll of pg_stat_statements.
 *
 * @param takenAt    when we read it
 * @param statsReset value of pg_stat_statements_info.stats_reset (null if unavailable)
 * @param stats      cumulative counters per statement
 */
public record Snapshot(Instant takenAt, Instant statsReset, Map<StatementKey, Statement> stats) {
}
