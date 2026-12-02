package com.example.collector.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.collector.model.IntervalRow;
import com.example.collector.model.Snapshot;
import com.example.collector.model.Statement;
import com.example.collector.model.StatementKey;
import com.example.collector.repository.PgStatStatementsRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/** Polling behaviour around failures and restarts. The delta maths itself is in DeltaCalculatorTest. */
class CollectorServiceTest {

    private static final Instant T0 = Instant.parse("2026-01-01T10:00:00Z");
    private static final StatementKey Q = new StatementKey(1, 5, 10);

    private PgStatStatementsRepository reader;
    private IntervalService writer;
    private CollectorService service;

    @BeforeEach
    void setUp() {
        reader = mock(PgStatStatementsRepository.class);
        writer = mock(IntervalService.class);
        service = new CollectorService(reader, writer);
    }

    private static Snapshot snapshot(int secondsAfterT0, long calls) {
        Statement s = new Statement(Q, "select 1", calls, calls * 2.0, calls);
        return new Snapshot(T0.plusSeconds(secondsAfterT0), null, Map.of(Q, s));
    }

    @Test
    void firstPollAfterStart_onlyTakesTheBaseline() {
        when(reader.read()).thenReturn(snapshot(0, 100));

        service.poll();

        verify(writer, never()).store(any(), anyDouble(), any());
    }

    @Test
    void afterARestart_theTimeWhileStoppedIsNotBookedAsOneHugeInterval() {
        // A restarted collector is a new CollectorService: no previous snapshot, so nothing is stored until
        // the second poll, and that delta covers one poll interval only.
        when(reader.read()).thenReturn(snapshot(3600, 5000), snapshot(3615, 5030));

        service.poll();
        service.poll();

        ArgumentCaptor<Double> seconds = ArgumentCaptor.forClass(Double.class);
        verify(writer, times(1)).store(any(), seconds.capture(), any());
        assertEquals(15.0, seconds.getValue(), 1e-9);
    }

    @Test
    void failedWrite_keepsTheOldBaseline_soNothingIsLost() {
        when(reader.read()).thenReturn(snapshot(0, 100), snapshot(15, 130), snapshot(30, 160));
        doThrow(new RuntimeException("db down")).doNothing().when(writer).store(any(), anyDouble(), any());

        service.poll(); // baseline
        service.poll(); // write fails, must not advance the baseline
        service.poll(); // covers both intervals: 100 -> 160 over 30 s

        ArgumentCaptor<Double> seconds = ArgumentCaptor.forClass(Double.class);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<IntervalRow>> rows = ArgumentCaptor.forClass(List.class);
        verify(writer, times(2)).store(any(), seconds.capture(), rows.capture());
        assertEquals(30.0, seconds.getAllValues().get(1), 1e-9);
        assertEquals(60, rows.getAllValues().get(1).get(0).calls());
    }

    @Test
    void failedRead_doesNotStopThePollingOrStoreAnything() {
        when(reader.read()).thenThrow(new RuntimeException("connection lost")).thenReturn(snapshot(0, 100));
        doNothing().when(writer).store(any(), anyDouble(), any());

        service.poll(); // fails; the exception must not escape, or the scheduler would stop polling
        service.poll(); // recovers and takes the baseline

        verify(reader, times(2)).read();
        verify(writer, never()).store(any(), anyDouble(), any());
    }
}
