package com.example.collector.repository;

import com.example.collector.model.IntervalRow;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Table monitoring.statement: the query text, stored once per statement. */
@Repository
@RequiredArgsConstructor
public class StatementRepository {

    static final String INSERT_STATEMENT = SqlConstants.MARKER + """
            INSERT INTO monitoring.statement (queryid, dbid, userid, query)
            VALUES (?, ?, ?, ?)
            ON CONFLICT (queryid, dbid, userid) DO NOTHING
            """;

    private final JdbcTemplate jdbc;

    /** Inserts statements we have not stored before; existing ones are left alone. */
    public void insertIfMissing(List<IntervalRow> rows) {
        jdbc.batchUpdate(INSERT_STATEMENT, rows, rows.size(), (ps, r) -> {
            ps.setLong(1, r.key().queryid());
            ps.setLong(2, r.key().dbid());
            ps.setLong(3, r.key().userid());
            ps.setString(4, r.query());
        });
    }
}
