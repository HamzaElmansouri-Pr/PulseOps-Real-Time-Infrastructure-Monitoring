# PulseOps

PulseOps tracks website uptime, API response times and the resources used by the machine running the collector. Inspect outages, acknowledge incidents and compare CPU, memory, disk and JVM trends in a local Next.js dashboard.

![PulseOps demo with five monitors and an hour of response times](docs/dashboard.png)

## Try the interactive demo

Run the simulated dashboard with Node.js 22.13+ and npm. No credentials or services are needed.

```sh
cd web
npm ci
npm run dev
```

Open [the demo](http://127.0.0.1:3000/demo). Acknowledge the Billing API outage, compare resource usage, inspect a slow hour in **Reports** and open [visitor status](http://127.0.0.1:3000/demo/status). Stop the development server before starting another dashboard on the same port.

[Architecture walkthrough](docs/architecture.md) · [Static demo and deployment guide](docs/deployment.md) · [CI runs and demo downloads](https://github.com/HamzaElmansouri-Pr/PulseOps-Real-Time-Infrastructure-Monitoring/actions/workflows/verify.yml)

| Latency reports | Visitor status |
| --- | --- |
| [![Hourly P95 heatmap and daily reports](docs/reports.png)](docs/reports.png) | [![Service availability and incident history](docs/status.png)](docs/status.png) |

## Project scope

- **Spring Boot and PostgreSQL** collect concurrent HTTP checks, group outages and calculate hourly, daily and weekly performance.
- **Redis and WebSocket** deliver dashboard snapshots, with HTTP fallback during interruptions.
- **Next.js** provides the operator interface, a visitor status page and an independent static demo.
- **Prometheus and Grafana** track resource usage and JVM behavior. Docker Compose starts the four supporting services.
- **Email and Discord** can notify an operator when an incident opens or resolves.

## Run the collector

Use Java 21, Maven 3.9+ and Docker Compose on Linux. Prometheus and Grafana use host networking to reach loopback services. For HTTP monitoring alone, append `db redis` to the Compose command. From the repository root run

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

## Open the dashboard

With the collector running, open a second terminal at the repository root. Use Node.js 22.13+ and npm.

```sh
cd web
npm ci
npm test
npm run dev
```

Open [PulseOps](http://127.0.0.1:3000). **Live** uses WebSocket updates. If the connection closes or no snapshot arrives for 30 seconds, the dashboard switches to HTTP polling every five seconds. It automatically resumes streaming when messages return. **Demo** uses simulated data in your browser and works without Java or Docker. Select a monitor row to change the chart, then hover over a point to inspect its response time. Use the range controls to compare the last 5, 15 or 60 minutes.

Uptime counts successful checks divided by all recorded attempts in the selected window. Missing checks do not count as downtime. The average excludes requests without HTTP responses. A monitor with no check in 45 seconds shows as pending. The bars show up to 36 recent checks per monitor.

For a production build check, run `npm run build` inside `web` with the development server stopped.

## Infrastructure

Select **Infrastructure** to see five-second readings for the machine running Spring Boot. The 5-minute, 15-minute and 1-hour views fill as Prometheus collects samples. **Demo** simulates a complete window locally.

![Infrastructure charts in demo mode](docs/infrastructure.png)

| Chart | Measurement |
| --- | --- |
| Host CPU | System CPU usage reported by the JVM across logical processors |
| Host memory | Total less available memory on Linux, with JVM-reported free memory as a fallback |
| Disk usage | Allocated share of the filesystem containing the API working directory |
| JVM heap | Used Java heap divided by its maximum capacity |

[Prometheus](http://127.0.0.1:9090/targets) scrapes [Spring Boot Actuator](http://127.0.0.1:8080/actuator/prometheus) every five seconds. The named metrics volume has seven-day and 512 MB retention settings. The dashboard reads a fixed Prometheus query through Next.js. Failed scrapes leave gaps. A collector outage and an unreachable Prometheus server are shown separately.

[Grafana](http://127.0.0.1:3001/d/pulseops-host) includes host and process CPU, memory and disk, heap allocation, thread counts, garbage collection pauses and scrape health. The dashboard and data source load from `monitoring/` on startup. Grafana allows anonymous viewing on loopback. Keep these services local.

After the first two scrapes, run `node --test web/integration/resources.mjs` with Node 22.13+ from the repository root to compare the dashboard readings to Prometheus and check the Grafana configuration.

## Live event flow

After each round commits to PostgreSQL, the collector publishes a refresh notification to the Redis Pub/Sub channel `pulseops:checks`. Subscribers with connected dashboards read the last hour once and broadcast a shared JSON snapshot over `ws://127.0.0.1:8080/ws/monitors`. Each new connection also receives a fresh snapshot. This trades some bandwidth for straightforward recovery without an event log. Redis holds no check history.

Start PostgreSQL and Redis before Spring Boot. With the collector running, run `node --test web/integration/live.mjs` from the repository root on Node 22.13+ to verify delivery across a collection round and a reconnect.

## Incidents and alerts

In **Demo**, expand Billing API to see the detection time, choose **Acknowledge**, then open **History** to inspect the recovered Gateway API incident. Demo actions stay in the browser.

The first failed check opens an incident. Subsequent failures increment its count until a successful check resolves it. Acknowledgement records that someone saw the outage and leaves the downtime clock running. Durations run from detection to the first successful check, including gaps when the collector was offline. Incident records persist separately from seven-day check retention. Each monitor includes its latest 30 incidents.

Alerts are optional. Configure either channel in the API process environment, then restart the collector. Keep addresses, passwords and webhook URLs out of version control.

| Variable | Purpose |
| --- | --- |
| `PULSE_ALERTS_DISCORD` | Private Discord webhook URL |
| `PULSE_ALERTS_FROM`, `PULSE_ALERTS_TO` | SMTP sender and recipient |
| `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT` | SMTP server and port |
| `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` | SMTP login when required |
| `SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH` | Set to `true` for authenticated SMTP |
| `SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE`, `SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_REQUIRED` | Set both to `true` for mandatory STARTTLS |

Opening and recovery each trigger one asynchronous delivery attempt per configured channel after the database commit. Delivery failures are logged without automatic retries. Alerts include the monitor name, initial HTTP status and detection time. Use non-sensitive monitor names.

Run `PULSE_TEST_DB=true mvn test` inside `api` with Compose running to include the PostgreSQL lifecycle test. It uses temporary tables scoped to its own connection.

## Reports and public status

**Reports** groups checks by UTC hour and day for today and the six preceding dates. Select a monitor and focus, hover or tap a heatmap cell to inspect it. The daily table exports to CSV. Availability is the fraction of successful attempts. Mean latency and discrete P95 use all HTTP responses, including error responses, and exclude timeouts. PostgreSQL computes each percentile directly from the individual latencies in that period. Missing checks remain blank. The current date is partial.

[Service status](http://127.0.0.1:3000/status) starts empty. Opt in by adding a public alias alongside the existing name and URL in `api/monitors.properties`, then restart the API.

```properties
pulse.targets[0].name=Internal service label
pulse.targets[0].url=http://127.0.0.1:8080/health
pulse.targets[0].public-name=API
```

The visitor page refreshes every 15 seconds. It shows the alias, current state, 24-hour check availability and up to 30 recent or ongoing outages per public service in the last seven days. After 45 seconds without a check, the state becomes unknown. The public API omits URLs, internal names, response codes and acknowledgement details. Publishing an alias also makes historical availability and incident timestamps for that URL visible. Keep the unauthenticated operator dashboard private.
