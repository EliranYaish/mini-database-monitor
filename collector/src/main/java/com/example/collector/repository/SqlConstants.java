package com.example.collector.repository;

/** Names and fragments shared by the SQL the collector sends. */
public final class SqlConstants {

    /**
     * Every SQL statement the collector sends starts with this comment. pg_stat_statements keeps the comment in the
     * query text, so the collector can recognise and ignore its own statements.
     */
    public static final String MARKER = "/* mini-dbm-collector */";
    /** The same marker as a LIKE pattern. */
    public static final String MARKER_LIKE = "%mini-dbm-collector%";

    /** Schema owned by the collector. Created by db/monitoring-schema.sql. */
    public static final String SCHEMA = "monitoring";
    public static final String STATEMENT_TABLE = SCHEMA + ".statement";
    public static final String STATEMENT_INTERVAL_TABLE = SCHEMA + ".statement_interval";

    /** Read functions for the UI, created by db/monitoring-views.sql. */
    public static final String TOP_QUERIES_FUNCTION = SCHEMA + ".top_queries(integer)";
    public static final String QUERY_SERIES_FUNCTION = SCHEMA + ".query_series(text,integer)";
}
