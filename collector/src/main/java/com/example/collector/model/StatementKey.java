package com.example.collector.model;

/** Identity of a statement in pg_stat_statements. */
public record StatementKey(long queryid, long dbid, long userid) {
}
