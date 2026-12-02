package com.example.collector.service;

import com.example.collector.model.IntervalRow;
import com.example.collector.model.Snapshot;
import com.example.collector.model.Statement;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Turns two cumulative snapshots into per-interval deltas. Pure logic: no database, no clock.
 *
 * <ul>
 *   <li><b>Normal:</b> delta = current - previous.</li>
 *   <li><b>Global reset</b> (stats_reset changed: server restart, idle suspend, pg_stat_statements_reset()):
 *       every counter restarted from 0, so delta = current values.</li>
 *   <li><b>Single statement reset or eviction + re-entry</b> (its calls or total time went down):
 *       delta = current values for that statement only.</li>
 *   <li><b>First seen</b> (not in the previous snapshot): it started from 0, so delta = current values.</li>
 *   <li>No previous snapshot (first poll after start): we only learn the baseline, nothing is emitted.</li>
 *   <li>Statements with no new calls are skipped.</li>
 * </ul>
 */
public final class DeltaCalculator {

    private DeltaCalculator() {
    }

    public static List<IntervalRow> compute(Snapshot previous, Snapshot current) {
        List<IntervalRow> rows = new ArrayList<>();
        if (previous == null) {
            return rows;
        }
        boolean globalReset = statsResetChanged(previous, current);

        for (Statement now : current.stats().values()) {
            Statement before = previous.stats().get(now.key());

            boolean countersRestarted = globalReset
                    || before == null
                    || now.calls() < before.calls()
                    || now.totalExecTime() < before.totalExecTime();

            long calls;
            double totalTime;
            long rowCount;
            if (countersRestarted) {
                calls = now.calls();
                totalTime = now.totalExecTime();
                rowCount = now.rows();
            } else {
                calls = now.calls() - before.calls();
                totalTime = now.totalExecTime() - before.totalExecTime();
                rowCount = now.rows() - before.rows();
            }

            if (calls <= 0) {
                continue;
            }
            // Mean of this interval, never the cumulative mean_exec_time.
            rows.add(new IntervalRow(now.key(), now.query(), calls, totalTime, totalTime / calls,
                    rowCount, countersRestarted));
        }
        return rows;
    }

    private static boolean statsResetChanged(Snapshot previous, Snapshot current) {
        return !Objects.equals(previous.statsReset(), current.statsReset());
    }
}
