package com.example.collector.service;

import com.example.collector.model.IntervalRow;
import com.example.collector.model.Snapshot;
import com.example.collector.model.Statement;
import com.example.collector.model.StatementKey;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class DeltaCalculatorTest {

    private static final Instant T0 = Instant.parse("2026-01-01T10:00:00Z");
    private static final Instant T1 = T0.plusSeconds(15);
    private static final Instant RESET_A = Instant.parse("2026-01-01T09:00:00Z");
    private static final Instant RESET_B = Instant.parse("2026-01-01T10:00:10Z");

    private static final StatementKey Q1 = new StatementKey(1, 5, 10);
    private static final StatementKey Q2 = new StatementKey(2, 5, 10);

    private static Statement stat(StatementKey key, long calls, double totalTime, long rows) {
        return new Statement(key, "select " + key.queryid(), calls, totalTime, rows);
    }

    private static Snapshot snap(Instant at, Instant statsReset, Statement... stats) {
        Map<StatementKey, Statement> map = new LinkedHashMap<>();
        for (Statement s : stats) {
            map.put(s.key(), s);
        }
        return new Snapshot(at, statsReset, map);
    }

    @Test
    void normalInterval_isCurrentMinusPrevious() {
        Snapshot before = snap(T0, RESET_A, stat(Q1, 100, 500.0, 100));
        Snapshot now = snap(T1, RESET_A, stat(Q1, 130, 800.0, 130));

        List<IntervalRow> rows = DeltaCalculator.compute(before, now);

        assertEquals(1, rows.size());
        IntervalRow r = rows.get(0);
        assertEquals(30, r.calls());
        assertEquals(300.0, r.totalExecTime(), 1e-9);
        assertEquals(10.0, r.meanExecTime(), 1e-9);   // 300 ms / 30 calls, not the cumulative mean
        assertEquals(30, r.rows());
        assertFalse(r.wasReset());
    }

    @Test
    void globalReset_usesCurrentCounters_neverNegative() {
        Snapshot before = snap(T0, RESET_A, stat(Q1, 1000, 9000.0, 1000));
        // stats_reset changed and counters are small again
        Snapshot now = snap(T1, RESET_B, stat(Q1, 20, 100.0, 20));

        List<IntervalRow> rows = DeltaCalculator.compute(before, now);

        assertEquals(1, rows.size());
        IntervalRow r = rows.get(0);
        assertEquals(20, r.calls());
        assertEquals(100.0, r.totalExecTime(), 1e-9);
        assertEquals(5.0, r.meanExecTime(), 1e-9);
        assertTrue(r.wasReset());
    }

    @Test
    void globalReset_isDetectedEvenIfCountersAlreadyGrewPastTheOldValues() {
        Snapshot before = snap(T0, RESET_A, stat(Q1, 10, 50.0, 10));
        Snapshot now = snap(T1, RESET_B, stat(Q1, 40, 200.0, 40)); // looks like a normal +30, but it is not

        IntervalRow r = DeltaCalculator.compute(before, now).get(0);

        assertEquals(40, r.calls());
        assertTrue(r.wasReset());
    }

    @Test
    void singleStatementCounterDrop_resetsOnlyThatStatement() {
        Snapshot before = snap(T0, RESET_A, stat(Q1, 100, 500.0, 100), stat(Q2, 50, 100.0, 50));
        Snapshot now = snap(T1, RESET_A, stat(Q1, 5, 20.0, 5), stat(Q2, 60, 130.0, 60));

        List<IntervalRow> rows = DeltaCalculator.compute(before, now);

        IntervalRow q1 = rows.stream().filter(r -> r.key().equals(Q1)).findFirst().orElseThrow();
        IntervalRow q2 = rows.stream().filter(r -> r.key().equals(Q2)).findFirst().orElseThrow();
        assertEquals(5, q1.calls());
        assertTrue(q1.wasReset());
        assertEquals(10, q2.calls());
        assertFalse(q2.wasReset());
    }

    @Test
    void statementSeenForTheFirstTime_usesFullCounters() {
        Snapshot before = snap(T0, RESET_A, stat(Q1, 100, 500.0, 100));
        Snapshot now = snap(T1, RESET_A, stat(Q1, 100, 500.0, 100), stat(Q2, 7, 70.0, 7));

        List<IntervalRow> rows = DeltaCalculator.compute(before, now);

        assertEquals(1, rows.size());            // Q1 had no new calls -> no row
        IntervalRow r = rows.get(0);
        assertEquals(Q2, r.key());
        assertEquals(7, r.calls());
        assertEquals(10.0, r.meanExecTime(), 1e-9);
        assertTrue(r.wasReset());
    }

    @Test
    void firstPollAfterStart_onlyBuildsTheBaseline() {
        Snapshot now = snap(T1, RESET_A, stat(Q1, 100, 500.0, 100));

        assertTrue(DeltaCalculator.compute(null, now).isEmpty());
    }

    @Test
    void statementWithoutNewCalls_isSkipped() {
        Snapshot before = snap(T0, RESET_A, stat(Q1, 100, 500.0, 100));
        Snapshot now = snap(T1, RESET_A, stat(Q1, 100, 500.0, 100));

        assertTrue(DeltaCalculator.compute(before, now).isEmpty());
    }

    @Test
    void unknownStatsReset_onBothSides_isNotTreatedAsReset() {
        Snapshot before = snap(T0, null, stat(Q1, 10, 50.0, 10));
        Snapshot now = snap(T1, null, stat(Q1, 15, 80.0, 15));

        IntervalRow r = DeltaCalculator.compute(before, now).get(0);

        assertEquals(5, r.calls());
        assertFalse(r.wasReset());
    }
}
