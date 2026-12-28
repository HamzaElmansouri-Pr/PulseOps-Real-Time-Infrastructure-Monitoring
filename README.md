# PulseOps

Personal infrastructure monitoring built in small, runnable increments. The first milestone follows a request from an HTTP probe through storage to a live dashboard.

## Roadmap

1. **HTTP monitoring** — scheduled website and API checks, PostgreSQL history, Next.js dashboard and Docker Compose for local dependencies.
2. **Live updates** — stream check results over WebSocket, use Redis for event distribution, and recover missed samples after reconnecting.
3. **Incident response** — group consecutive failures, track acknowledgement and recovery, and send email and Discord notifications.
4. **Infrastructure** — collect server and application metrics with Prometheus, build Grafana dashboards and surface resource trends in PulseOps.
5. **Reporting** — latency heatmaps, historical reports and a public status page with explicitly selected services.
6. **Portfolio release** — reproducible demo, architecture walkthrough, screenshots, CI and deployment guide.
