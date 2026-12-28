package dev.pulseops;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class Reports {
    private final JdbcTemplate db;
    private final PulseOps.Settings settings;

    Reports(JdbcTemplate db, PulseOps.Settings settings) {
        this.db = db;
        this.settings = settings;
    }

    record Bucket(String day, Integer hour, long checks, long passed, Long average, Long p95) {}
    record Report(String name, List<Bucket> buckets) {}
    record History(long time, List<Report> reports) {}

    @GetMapping("/api/reports")
    History reports() {
        var end = Instant.now().atOffset(ZoneOffset.UTC);
        var start = end.toLocalDate().minusDays(6).atStartOfDay().atOffset(ZoneOffset.UTC);
        var reports = settings.targets().stream().map(target -> {
            var buckets = db.query("""
                    with samples as (
                      select checked_at at time zone 'UTC' as stamp, status,
                             case when status <> 0 then latency_ms end as latency
                      from checks where url = ? and checked_at between ? and ?
                    )
                    select stamp::date as day, extract(hour from stamp)::int as hour,
                           count(*) as checks, count(*) filter (where status between 200 and 399) as passed,
                           round(avg(latency))::bigint as average,
                           percentile_disc(0.95) within group (order by latency) as p95
                    from samples
                    group by grouping sets ((), (stamp::date), (stamp::date, extract(hour from stamp)::int))
                    order by day nulls first, hour nulls first
                    """, (row, index) -> new Bucket(row.getString("day"), row.getObject("hour", Integer.class),
                    row.getLong("checks"), row.getLong("passed"), row.getObject("average", Long.class),
                    row.getObject("p95", Long.class)), target.url().toString(), start, end);
            return new Report(target.name(), buckets);
        }).toList();
        return new History(end.toInstant().toEpochMilli(), reports);
    }

    // Only public aliases and visitor-facing measurements cross this boundary.
    record Outage(long started, Long resolved) {}
    record Service(String name, String state, long checks, long passed, List<Outage> outages) {}
    record Status(long time, List<Service> services) {}

    @GetMapping("/api/status")
    Status status() {
        var services = settings.targets().stream()
                .filter(t -> t.publicName() != null && !t.publicName().isBlank())
                .map(this::service).toList();
        return new Status(System.currentTimeMillis(), services);
    }

    private Service service(PulseOps.Target target) {
        String url = target.url().toString();
        var outages = db.query("""
                select started_at, resolved_at from incidents
                where url = ? and (resolved_at is null or resolved_at >= now() - interval '7 days')
                order by started_at desc limit 30
                """, (row, index) -> {
            var resolved = row.getTimestamp("resolved_at");
            return new Outage(row.getTimestamp("started_at").getTime(), resolved == null ? null : resolved.getTime());
        }, url);
        return db.queryForObject("""
                select count(*) as checks, count(*) filter (where status between 200 and 399) as passed,
                       (array_agg(status order by checked_at desc)
                          filter (where checked_at >= now() - interval '45 seconds'))[1] as latest
                from checks where url = ? and checked_at >= now() - interval '24 hours'
                """, (row, index) -> {
            var latest = row.getObject("latest", Integer.class);
            String state = latest == null ? "Unknown" : latest >= 200 && latest < 400 ? "Operational" : "Outage";
            return new Service(target.publicName(), state, row.getLong("checks"), row.getLong("passed"), outages);
        }, url);
    }
}
