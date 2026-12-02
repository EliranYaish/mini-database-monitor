package com.example.collector.model;

/** Cumulative counters of one statement, as read from pg_stat_statements. */
public record Statement(StatementKey key, String query, long calls, double totalExecTime, long rows) {
}
