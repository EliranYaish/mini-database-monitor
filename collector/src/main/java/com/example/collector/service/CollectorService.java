package com.example.collector.service;

import com.example.collector.model.IntervalRow;
import com.example.collector.model.Snapshot;
import com.example.collector.repository.PgStatStatementsRepository;
import java.time.Duration;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Polls pg_stat_statements every collector.poll-seconds (default 15) and stores the deltas.
 * Spring's scheduler runs this on a single thread with fixedDelay, so polls never overlap.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CollectorService {

    private final PgStatStatementsRepository statStatements;
    private final IntervalService intervalService;
    private Snapshot previous; // only touched by the scheduler thread

    @Scheduled(fixedDelayString = "#{${collector.poll-seconds:15} * 1000}")
    public void poll() {
        try {
            Snapshot current = statStatements.read();
            List<IntervalRow> rows = DeltaCalculator.compute(previous, current);
            if (previous == null) {
                log.info("baseline taken: {} statements", current.stats().size());
            } else {
                double seconds = Duration.between(previous.takenAt(), current.takenAt()).toMillis() / 1000.0;
                intervalService.store(current.takenAt(), seconds, rows);
                log.info("stored {} statement deltas for the last {}s", rows.size(), Math.round(seconds));
            }
            // Advance the baseline only after a successful write; on failure the next poll covers a longer interval.
            previous = current;
        } catch (Exception e) {
            log.error("poll failed, will retry: {}", e.getMessage());
        }
    }
}
