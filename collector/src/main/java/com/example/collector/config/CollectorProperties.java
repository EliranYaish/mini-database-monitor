package com.example.collector.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Settings under {@code collector.*} in application.yml.
 *
 * @param pollSeconds  how often pg_stat_statements is read
 * @param ignoredRoles statements run by these database roles are not collected (platform-internal traffic,
 *                     e.g. Supabase's own API and pooler queries)
 */
@ConfigurationProperties(prefix = "collector")
public record CollectorProperties(
        @DefaultValue("15") int pollSeconds,
        @DefaultValue List<String> ignoredRoles) {
}
