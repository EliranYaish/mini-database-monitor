package com.example.collector.repository;

import com.example.collector.model.IntervalRow;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Table monitoring.statement_interval: one row per statement per polling interval. */
@Repository
@RequiredArgsConstructor
public class StatementIntervalRepository {

    static final String INSERT_STATEMENT_INTERVAL = SqlConstants.MARKER + """
            INSERT INTO monitoring.statement_interval
                   (ts, interval_seconds, queryid, dbid, userid, calls, total_exec_time, mean_exec_time, rows, was_reset)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """;

    private final JdbcTemplate jdbc;

    public void insertAll(Instant ts, double intervalSeconds, List<IntervalRow> rows) {
        Timestamp when = Timestamp.from(ts);
        jdbc.batchUpdate(INSERT_STATEMENT_INTERVAL, rows, rows.size(), (ps, r) -> {
            ps.setTimestamp(1, when);
            ps.setDouble(2, intervalSeconds);
            ps.setLong(3, r.key().queryid());
            ps.setLong(4, r.key().dbid());
            ps.setLong(5, r.key().userid());
            ps.setLong(6, r.calls());
            ps.setDouble(7, r.totalExecTime());
            ps.setDouble(8, r.meanExecTime());
            ps.setLong(9, r.rows());
            ps.setBoolean(10, r.wasReset());
        });
    }
}
