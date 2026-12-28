# PulseOps

PulseOps tracks website uptime and API response times from your machine. A Spring Boot collector records HTTP checks in PostgreSQL and a Next.js dashboard shows the results.

![PulseOps demo with five monitors and an hour of response times](docs/dashboard.png)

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

## Live event flow

After each round commits to PostgreSQL, the collector publishes a refresh notification to the Redis Pub/Sub channel `pulseops:checks`. Subscribers with connected dashboards read the last hour once and broadcast a shared JSON snapshot over `ws://127.0.0.1:8080/ws/monitors`. Each new connection also receives a fresh snapshot. This trades some bandwidth for straightforward recovery without an event log. Redis holds no check history.

Start both Compose services before Spring Boot. With the collector running, run `node --test web/integration/live.mjs` from the repository root on Node 22.13+ to verify delivery across a collection round and a reconnect.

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
