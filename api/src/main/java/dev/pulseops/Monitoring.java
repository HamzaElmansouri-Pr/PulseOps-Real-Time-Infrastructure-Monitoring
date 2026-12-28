package dev.pulseops;

import java.util.List;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.dao.DataAccessException;
import org.slf4j.LoggerFactory;
import java.util.concurrent.Executors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;

@RestController
class Monitoring {
    private final PulseOps.Settings settings;
    private final JdbcTemplate db;
    private final Probe probe;
    private final Incidents incidents;
    private final StringRedisTemplate redis;

    Monitoring(PulseOps.Settings settings, JdbcTemplate db, Probe probe, StringRedisTemplate redis,
               Incidents incidents) {
        this.settings = settings;
        this.db = db;
        this.probe = probe;
        this.redis = redis;
        this.incidents = incidents;
    }

    @Scheduled(initialDelay = 2000, fixedDelay = 15000)
    void collect() throws Exception {
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var tasks = settings.targets().stream().map(target -> pool.submit(() -> {
                var result = probe.check(target.url());
                incidents.recordCheck(target, result);
                return null;
            })).toList();
            for (var task : tasks) task.get();
        }
        refresh();
    }

    @PostMapping(value = "/api/incidents/{id}/acknowledge", headers = "X-PulseOps=dashboard")
    void acknowledge(@PathVariable long id) {
        if (incidents.acknowledge(id)) refresh();
    }

    private void refresh() {
        try {
            redis.convertAndSend(LiveConfig.CHANNEL, "refresh");
        } catch (DataAccessException unavailable) {
            LoggerFactory.getLogger(Monitoring.class).warn("Checks saved, Redis notification failed: {}",
                    unavailable.getMessage());
        }
    }

    @Scheduled(fixedDelayString = "PT1H")
    void expire() {
        db.update("delete from checks where checked_at < now() - interval '7 days'");
    }

    @GetMapping("/health")
    String health() {
        return "ok";
    }

    record Sample(long time, int status, long latency, boolean up) {}
    record Monitor(String name, String url, List<Sample> samples, List<Incidents.Incident> incidents) {}

    @GetMapping("/api/monitors")
    List<Monitor> monitors() {
        return settings.targets().stream().map(target -> {
            String url = target.url().toString();
            var samples = db.query("""
                    select checked_at, status, latency_ms from checks
                    where url = ? and checked_at >= now() - interval '1 hour'
                    order by checked_at
                    """, (row, index) -> {
                var result = new Probe.Result(row.getInt(2), row.getLong(3));
                return new Sample(row.getTimestamp(1).getTime(), result.status(), result.latency(), result.up());
            }, url);
            return new Monitor(target.name(), url, samples, incidents.history(url));
        }).toList();
    }
}
