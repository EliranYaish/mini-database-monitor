package com.example.collector.service;

import com.example.collector.model.IntervalRow;
import com.example.collector.repository.StatementIntervalRepository;
import com.example.collector.repository.StatementRepository;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Stores one polling interval: the statements and their deltas, in one transaction. */
@Service
@RequiredArgsConstructor
public class IntervalService {

    private final StatementRepository statementRepository;
    private final StatementIntervalRepository intervalRepository;

    @Transactional
    public void store(Instant ts, double intervalSeconds, List<IntervalRow> rows) {
        if (rows.isEmpty()) {
            return;
        }
        statementRepository.insertIfMissing(rows);
        intervalRepository.insertAll(ts, intervalSeconds, rows);
    }
}
