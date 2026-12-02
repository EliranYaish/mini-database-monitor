package com.example.collector.config;

import static com.example.collector.repository.SqlConstants.QUERY_SERIES_FUNCTION;
import static com.example.collector.repository.SqlConstants.STATEMENT_INTERVAL_TABLE;
import static com.example.collector.repository.SqlConstants.STATEMENT_TABLE;
import static com.example.collector.repository.SqlConstants.TOP_QUERIES_FUNCTION;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Creates the monitoring tables and the read functions used by the UI on startup, but only what is missing.
 * Sources: db/monitoring-schema.sql, then db/monitoring-views.sql. The SQL is also idempotent on its own.
 * Note: if you change a function in monitoring-views.sql, drop it (or run the file by hand) once, because
 * an existing function is not replaced here.
 * (Making the schema reachable by the public key is a separate, Supabase-specific step:
 * db/supabase-expose-monitoring.sql plus the Exposed schemas setting in the dashboard.)
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SchemaInitializer implements ApplicationRunner {

    private record Script(String file, List<String> requiredObjects, String existsSql) {
    }

    // existsSql returns true when everything the script creates is already there.
    private static final List<Script> SCRIPTS = List.of(
            new Script("monitoring-schema.sql", List.of(STATEMENT_TABLE, STATEMENT_INTERVAL_TABLE),
                    "SELECT to_regclass('" + STATEMENT_TABLE + "') IS NOT NULL "
                            + "AND to_regclass('" + STATEMENT_INTERVAL_TABLE + "') IS NOT NULL"),
            new Script("monitoring-views.sql", List.of(TOP_QUERIES_FUNCTION, QUERY_SERIES_FUNCTION),
                    "SELECT to_regprocedure('" + TOP_QUERIES_FUNCTION + "') IS NOT NULL "
                            + "AND to_regprocedure('" + QUERY_SERIES_FUNCTION + "') IS NOT NULL"));

    private final JdbcTemplate jdbc;

    @Override
    public void run(ApplicationArguments args) throws IOException {
        for (Script script : SCRIPTS) {
            if (Boolean.TRUE.equals(jdbc.queryForObject(script.existsSql(), Boolean.class))) {
                log.info("{} already exists, skipping {}", script.requiredObjects(), script.file());
                continue;
            }
            try (InputStream in = new ClassPathResource(script.file()).getInputStream()) {
                jdbc.execute(new String(in.readAllBytes(), StandardCharsets.UTF_8));
            }
            log.info("applied {}", script.file());
        }
        log.info("monitoring schema is ready");
    }
}
