package com.example.collector.repository;

import com.example.collector.config.CollectorProperties;
import com.example.collector.model.Snapshot;
import com.example.collector.model.Statement;
import com.example.collector.model.StatementKey;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Reads cumulative counters from pg_stat_statements. */
@Repository
@RequiredArgsConstructor
public class PgStatStatementsRepository {

    private static final String SCHEMA_PLACEHOLDER = "{schema}";

    /** Where the extension lives: "extensions" on Supabase, often "public" elsewhere (same idea as `load.js check`). */
    static final String FIND_SCHEMA = SqlConstants.MARKER + """
            SELECT n.nspname
              FROM pg_extension e
              JOIN pg_namespace n ON n.oid = e.extnamespace
             WHERE e.extname = 'pg_stat_statements'
            """;

    /** pg_stat_statements_info exists from PostgreSQL 14; its stats_reset tells us about global resets. */
    static final String READ_STATS_RESET = SqlConstants.MARKER + """
            SELECT stats_reset FROM {schema}.pg_stat_statements_info
            """;

    /**
     * Only this database; skip rows hidden from our role; skip statements of ignored (platform) roles;
     * skip our own statements. The single parameter is the comma separated list of ignored role names.
     */
    static final String READ_STATEMENTS = SqlConstants.MARKER + """
            SELECT queryid, dbid, userid, query, calls, total_exec_time, rows
              FROM {schema}.pg_stat_statements
             WHERE queryid IS NOT NULL
               AND dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
               AND userid NOT IN (SELECT oid FROM pg_roles WHERE rolname = ANY (string_to_array(?, ',')))
               AND query <> '<insufficient privilege>'
               AND query NOT LIKE '""" + SqlConstants.MARKER_LIKE + "'";

    private final JdbcTemplate jdbc;
    private final CollectorProperties properties;
    private String schema; // quoted schema name, found once

    public Snapshot read() {
        String s = schema();
        Instant statsReset = readStatsReset(s);

        Map<StatementKey, Statement> stats = new HashMap<>();
        String ignoredRoles = String.join(",", properties.ignoredRoles());
        jdbc.query(READ_STATEMENTS.replace(SCHEMA_PLACEHOLDER, s), rs -> {
            StatementKey key = new StatementKey(rs.getLong("queryid"), rs.getLong("dbid"), rs.getLong("userid"));
            stats.put(key, new Statement(key, rs.getString("query"), rs.getLong("calls"),
                    rs.getDouble("total_exec_time"), rs.getLong("rows")));
        }, ignoredRoles);
        return new Snapshot(Instant.now(), statsReset, stats);
    }

    private String schema() {
        if (schema == null) {
            List<String> found = jdbc.queryForList(FIND_SCHEMA, String.class);
            if (found.isEmpty()) {
                throw new IllegalStateException("pg_stat_statements is not installed in this database");
            }
            schema = "\"" + found.get(0).replace("\"", "\"\"") + "\"";
        }
        return schema;
    }

    private Instant readStatsReset(String s) {
        List<Timestamp> found = jdbc.queryForList(READ_STATS_RESET.replace(SCHEMA_PLACEHOLDER, s), Timestamp.class);
        return found.isEmpty() || found.get(0) == null ? null : found.get(0).toInstant();
    }
}
