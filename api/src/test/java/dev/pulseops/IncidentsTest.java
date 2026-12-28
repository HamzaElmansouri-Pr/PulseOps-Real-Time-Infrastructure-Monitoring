package dev.pulseops;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import static org.junit.jupiter.api.Assertions.*;

class IncidentsTest {
    @Test
    @EnabledIfEnvironmentVariable(named = "PULSE_TEST_DB", matches = "true")
    void groupsFailuresAcknowledgesOnceAndReopensAfterRecovery() throws Exception {
        String password = System.getenv().getOrDefault("DB_PASSWORD", "pulseops");
        try (var connection = new SingleConnectionDataSource(
                "jdbc:postgresql://127.0.0.1:55432/pulseops", "pulseops", password, true)) {
            var db = new JdbcTemplate(connection);
            var schema = new ClassPathResource("schema.sql").getContentAsString(StandardCharsets.UTF_8);
            db.execute(schema.replace("CREATE TABLE IF NOT EXISTS", "CREATE TEMP TABLE"));
            var events = new ArrayList<Object>();
            var service = new Incidents(db, events::add);
            var target = new PulseOps.Target("Test", URI.create("http://localhost"), null);
            String url = target.url().toString();
            var down = new Probe.Result(503, 12);
            var up = new Probe.Result(200, 7);
            service.recordCheck(target, up);
            service.recordCheck(target, down);
            var id = service.history(url).getFirst().id();
            assertTrue(service.acknowledge(id));
            assertFalse(service.acknowledge(id));
            service.recordCheck(target, new Probe.Result(0, 4000));
            assertEquals(1, events.size());
            service.recordCheck(target, up);
            service.recordCheck(target, up);
            var incident = service.history(url).getFirst();
            assertEquals(2, incident.failures());
            assertEquals(503, incident.status());
            assertNotNull(incident.acknowledged());
            assertNotNull(incident.resolved());
            assertFalse(service.acknowledge(id));
            assertEquals(2, events.size());
            service.recordCheck(target, down);
            assertEquals(2, service.history(url).size());
            assertEquals(3, events.size());
            assertNull(service.history(url).getFirst().resolved());
        }
    }
}
