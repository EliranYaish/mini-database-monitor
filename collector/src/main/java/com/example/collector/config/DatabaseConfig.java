package com.example.collector.config;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Builds the DataSource from the {@code collector.db.*} properties, which application.yml fills from the
 * environment variables DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD.
 * Use the Supabase Session pooler host (IPv4, port 5432), not the Transaction pooler (6543).
 */
@Configuration
public class DatabaseConfig {

    @Bean
    public DataSource dataSource(
            @Value("${collector.db.host:}") String host,
            @Value("${collector.db.port:5432}") int port,
            @Value("${collector.db.name:postgres}") String name,
            @Value("${collector.db.user:}") String user,
            @Value("${collector.db.password:}") String password) {

        if (host.isBlank() || user.isBlank() || password.isBlank()) {
            throw new IllegalStateException("Database is not configured. Set DB_HOST, DB_USER and DB_PASSWORD "
                    + "(see collector/.env.example).");
        }

        HikariConfig cfg = new HikariConfig();
        cfg.setJdbcUrl("jdbc:postgresql://" + host + ":" + port + "/" + name + "?sslmode=require");
        cfg.setUsername(user);
        cfg.setPassword(password);
        cfg.setMaximumPoolSize(2); // free tiers have few connections
        cfg.setPoolName("collector");
        cfg.addDataSourceProperty("ApplicationName", "mini-dbm-collector");
        return new HikariDataSource(cfg);
    }
}
