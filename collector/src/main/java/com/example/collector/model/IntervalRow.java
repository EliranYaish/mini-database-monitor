package com.example.collector.model;

/**
 * What one statement did between two polls.
 *
 * @param wasReset true when the counters were restarted before this interval (reset or new statement),
 *                 so the delta equals the current counters
 */
public record IntervalRow(StatementKey key, String query, long calls, double totalExecTime, double meanExecTime,
                          long rows, boolean wasReset) {
}
