package com.example.collector.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The collector ignores its own queries by tagging every statement it sends with a comment and filtering that
 * comment out when it reads pg_stat_statements. These tests guard the two halves of that contract without a
 * database: every SQL carries the tag, and the filter matches the tag.
 */
class OwnQueriesFilterTest {

    private static final List<String> ALL_COLLECTOR_SQL = List.of(
            PgStatStatementsRepository.FIND_SCHEMA,
            PgStatStatementsRepository.READ_STATS_RESET,
            PgStatStatementsRepository.READ_STATEMENTS,
            StatementRepository.INSERT_STATEMENT,
            StatementIntervalRepository.INSERT_STATEMENT_INTERVAL);

    @Test
    void everySqlTheCollectorSendsStartsWithTheMarker() {
        for (String sql : ALL_COLLECTOR_SQL) {
            assertTrue(sql.startsWith(SqlConstants.MARKER), "missing marker: " + sql);
        }
    }

    @Test
    void theLikePatternMatchesTheMarker() {
        String core = SqlConstants.MARKER_LIKE.replace("%", "");
        assertTrue(SqlConstants.MARKER.contains(core), "pattern does not match the marker");
        assertEquals("%" + core + "%", SqlConstants.MARKER_LIKE);
    }

    @Test
    void theReadQueryExcludesStatementsCarryingTheMarker() {
        assertTrue(PgStatStatementsRepository.READ_STATEMENTS.contains("NOT LIKE '" + SqlConstants.MARKER_LIKE + "'"));
    }

    @Test
    void theReadQueryExcludesIgnoredRoles() {
        assertTrue(PgStatStatementsRepository.READ_STATEMENTS.contains("userid NOT IN"));
    }
}
