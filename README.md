# PulseOps

Personal infrastructure monitoring built in small, runnable increments. The first milestone follows a request from an HTTP probe through storage to a live dashboard.

## Roadmap

1. **HTTP monitoring** — scheduled website and API checks, PostgreSQL history, Next.js dashboard and Docker Compose for local dependencies.
2. **Live updates** — stream check results over WebSocket, use Redis for event distribution, and recover missed samples after reconnecting.
3. **Incident response** — group consecutive failures, track acknowledgement and recovery, and send email and Discord notifications.
4. **Infrastructure** — collect server and application metrics with Prometheus, build Grafana dashboards and surface resource trends in PulseOps.
5. **Reporting** — latency heatmaps, historical reports and a public status page with explicitly selected services.
6. **Portfolio release** — reproducible demo, architecture walkthrough, screenshots, CI and deployment guide.

## Run the collector

Use Java 21, Maven 3.9+ and Docker Compose. From the repository root run

```sh
docker compose -p pulseops up -d --wait
cd api
mvn test
mvn spring-boot:run
```

Open [the monitor feed](http://127.0.0.1:8080/api/monitors). The default target checks the API's own health route. To replace it, create a gitignored `api/monitors.properties` and restart the API from the api directory.

```properties
pulse.targets[0].name=My website
pulse.targets[0].url=https://example.com
pulse.targets[1].name=Local API
pulse.targets[1].url=http://127.0.0.1:8080/health
```

Use distinct URLs for services you own or have permission to monitor. Keep secrets out of URLs. The collector stores each URL in PostgreSQL and exposes it to the local dashboard. Keep both servers on loopback because this personal setup has no authentication.

Each round sends concurrent GET requests and waits 15 seconds after completion. Latency measures time to response headers. HTTP 200–399 counts as up, redirects are not followed, and status 0 means no HTTP response. The API returns the past hour and prunes checks older than seven days hourly.

Stop the API with Ctrl+C and run `docker compose -p pulseops down` from the repository root. The database volume persists across restarts.
