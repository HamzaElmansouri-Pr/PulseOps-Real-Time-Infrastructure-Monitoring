# How PulseOps works

A single Spring Boot process owns collection. Two independent paths feed the dashboard. PostgreSQL records endpoint checks and incident state. Prometheus samples the collector and the machine it runs on.

```mermaid
flowchart LR
    Targets[HTTP services] <-->|GET| API[Spring Boot]
    API -->|transaction| DB[(PostgreSQL)]
    API -->|round complete| R[(Redis Pub/Sub)]
    R -->|refresh| API
    API -->|WebSocket snapshot| Browser[Operator browser]
    Browser -->|reports and fallback| Web[Next.js]
    Web -->|REST| API
    API -->|after commit| Alerts[Optional email and Discord]
    Prom[Prometheus] -->|scrape every 5s| API
    Web -->|fixed range query| Prom
    Grafana --> Prom
    Visitor[Status page] -->|GET /api/status| Web
```

## Follow one outage

1. Every round launches one virtual thread per configured URL. A probe stops at the response headers. A 503 is a failed check with measured latency. A timeout has no HTTP latency and receives status zero.
2. The collector writes the check and its incident change in one database transaction. A partial unique index allows only one unresolved incident per URL. Consecutive failures update the count, and the first healthy response closes the incident.
3. An opening or recovery event reaches the asynchronous alert listener after commit. This avoids sending a notification for a rolled-back check. Acknowledgement records operator awareness without changing availability.
4. After the round, a Redis notification prompts the WebSocket handler to read a fresh snapshot. The snapshot includes an hour of checks and the latest 30 incidents per target. All connected clients share that snapshot.
5. If the connection drops or goes quiet, the operator view polls the HTTP endpoint. A new socket receives the current database snapshot, so recovery does not depend on replaying Redis messages.

## Reading the charts

- **HTTP performance** measures the view from the machine doing the checks. A slow sample can include name resolution, network transit and remote processing. One collector cannot identify which component caused the delay.
- **Reports** use PostgreSQL grouping sets for whole-window, daily and hourly buckets. P95 is the smallest observed response time that covers at least 95% of responses. A heatmap cell with no HTTP response is distinct from an hour without attempts.
- **Infrastructure** uses Micrometer, Actuator and five-second Prometheus scrapes. The chart endpoint accepts three fixed time ranges. Samples from a failed scrape are omitted. Grafana reads the same Prometheus source.

## Boundaries and trade-offs

The visitor endpoint uses a separate response type with a public alias and limited availability data. The operator interface and its APIs have no user authentication. They are intended for one machine. The static export contains only simulated pages and has no server-side routes.

The collector assumes a single instance. Starting multiple collectors against the same URLs would duplicate checks. Full snapshots simplify reconnects at the cost of bandwidth, and best-effort alerts can be lost if the process stops. At larger scale, assign ownership of probe schedules, switch to incremental events and use a durable outbox for delivery.

## Code map

| Area | Entry point |
| --- | --- |
| Probe and scheduler | [Probe.java](../api/src/main/java/dev/pulseops/Probe.java), [Monitoring.java](../api/src/main/java/dev/pulseops/Monitoring.java) |
| Incident transactions | [Incidents.java](../api/src/main/java/dev/pulseops/Incidents.java), [schema.sql](../api/src/main/resources/schema.sql) |
| Live delivery | [MonitorSocket.java](../api/src/main/java/dev/pulseops/MonitorSocket.java), [feed.ts](../web/app/feed.ts) |
| Reports and visitor data | [Reports.java](../api/src/main/java/dev/pulseops/Reports.java), [reports.tsx](../web/app/reports.tsx), [visitor.tsx](../web/app/visitor.tsx) |
| Resource metrics | [ResourceMetrics.java](../api/src/main/java/dev/pulseops/ResourceMetrics.java), [Grafana dashboard](../monitoring/dashboards/infrastructure.json) |
