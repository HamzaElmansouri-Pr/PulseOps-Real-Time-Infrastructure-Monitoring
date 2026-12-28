package dev.pulseops;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

class ReportsTest {
    @Test
    @EnabledIfEnvironmentVariable(named = "PULSE_TEST_DB", matches = "true")
    void aggregatesActualResponsesAndPublishesOnlyOptedInAliases() throws Exception {
        try (var connection = new SingleConnectionDataSource(
                "jdbc:postgresql://127.0.0.1:55432/pulseops", "pulseops",
                System.getenv().getOrDefault("DB_PASSWORD", "pulseops"), true)) {
            var db = new JdbcTemplate(connection);
            var schema = new ClassPathResource("schema.sql").getContentAsString(StandardCharsets.UTF_8);
            db.execute(schema.replace("CREATE TABLE IF NOT EXISTS", "CREATE TEMP TABLE"));
            var visible = new PulseOps.Target("internal", URI.create("https://private.test"), "Shop");
            var hidden = new PulseOps.Target("secret", URI.create("https://hidden.test"), null);
            var controller = new Reports(db, new PulseOps.Settings(List.of(visible, hidden)));
            var empty = controller.reports().reports().getFirst().buckets().getFirst();
            assertEquals(0, empty.checks());
            assertNull(empty.p95());
            assertEquals("Unknown", controller.status().services().getFirst().state());
            db.execute("""
                    insert into checks(url, checked_at, status, latency_ms) values
                    ('https://private.test', now() - interval '8 days', 200, 999),
                    ('https://private.test', now() - interval '3 seconds', 200, 20),
                    ('https://private.test', now() - interval '2 seconds', 503, 60),
                    ('https://private.test', now(), 0, 8000),
                    ('https://hidden.test', now(), 200, 3);
                    insert into incidents(url, initial_status) values ('https://private.test', 503);
                    """);
            var total = controller.reports().reports().getFirst().buckets().getFirst();
            assertEquals(3, total.checks());
            assertEquals(1, total.passed());
            assertEquals(40L, total.average());
            assertEquals(60L, total.p95());
            var status = controller.status();
            assertEquals(1, status.services().size());
            var shop = status.services().getFirst();
            assertEquals("Shop", shop.name());
            assertEquals("Outage", shop.state());
            assertEquals(1, shop.outages().size());
            String json = new ObjectMapper().writeValueAsString(status);
            for (String forbidden : List.of("secret", "internal", "https", "initial_status", "acknowledged")) {
                assertFalse(json.contains(forbidden));
            }
        }
    }
}
