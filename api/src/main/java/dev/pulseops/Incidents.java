package dev.pulseops;

import java.sql.Timestamp;
import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class Incidents {
    record Incident(long id, long started, int status, int failures, Long acknowledged, Long resolved) {}
    record Transition(String name, Incident incident) {}

    private final JdbcTemplate db;
    private final ApplicationEventPublisher events;

    Incidents(JdbcTemplate db, ApplicationEventPublisher events) {
        this.db = db;
        this.events = events;
    }

    @Transactional
    public void recordCheck(PulseOps.Target target, Probe.Result result) {
        String url = target.url().toString();
        db.update("insert into checks(url, status, latency_ms) values(?,?,?)",
                url, result.status(), result.latency());
        if (result.up()) {
            if (db.update("""
                    update incidents set resolved_at = now()
                    where url = ? and resolved_at is null
                    """, url) == 0) return;
        } else {
            int failures = db.queryForObject("""
                    insert into incidents(url, initial_status) values(?, ?)
                    on conflict (url) where resolved_at is null
                    do update set failures = incidents.failures + 1
                    returning failures
                    """, Integer.class, url, result.status());
            if (failures > 1) return;
        }
        events.publishEvent(new Transition(target.name(), history(url).getFirst()));
    }

    boolean acknowledge(long id) {
        return db.update("""
                update incidents set acknowledged_at = now()
                where id = ? and resolved_at is null and acknowledged_at is null
                """, id) == 1;
    }

    List<Incident> history(String url) {
        return db.query("""
                select * from incidents where url = ? order by started_at desc, id desc limit 30
                """, (row, index) -> new Incident(row.getLong("id"), row.getTimestamp("started_at").getTime(),
                row.getInt("initial_status"), row.getInt("failures"),
                millis(row.getTimestamp("acknowledged_at")), millis(row.getTimestamp("resolved_at"))), url);
    }

    private static Long millis(Timestamp time) {
        return time == null ? null : time.getTime();
    }
}
