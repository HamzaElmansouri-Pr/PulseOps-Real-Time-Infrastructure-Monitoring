# Running and sharing PulseOps

## Publish the portfolio demo

The portfolio build is a static website. It opens directly on the five simulated monitors. It needs no database, credentials or access to your machine. The **Status** link opens the simulated visitor page.

Use Node.js 22.13+ from a clean checkout. Python is only used here as a local preview server.

```sh
cd web
npm ci
npm run demo:build
python3 -m http.server 3177 --bind 127.0.0.1 --directory portfolio/out
```

Visit [the local export](http://127.0.0.1:3177/) and [the simulated status page](http://127.0.0.1:3177/demo/status/). A successful **Verify PulseOps** GitHub Actions run also produces a `pulseops-demo` artifact containing the exported files.

For a static host, set the root directory to `web`, the build command to `npm ci && npm run demo:build` and the publish directory to `portfolio/out`. If uploading manually, publish only the contents of `web/portfolio/out/`. Serve it at the root of a dedicated domain or subdomain with directory indexes enabled. Preserve the `_next` directory and its filenames. The build assumes root-relative asset paths. Link to the site from your portfolio after confirming both pages load on a hard refresh.

**Quick demo tour**

1. Choose Billing API and inspect its response-time curve. Expand the ongoing incident and acknowledge it. The downtime timer continues until recovery.
2. Open Infrastructure and change the time range. All four charts use simulated samples.
3. In Reports, select Gateway API, inspect a high-latency hour and download the daily CSV.
4. Open Status to see how a visitor experiences an outage. Demo interactions are local to the page and reset on reload.

## Run the private stack

Use a Linux host with Java 21, Maven, Docker Compose and Node.js 22.13+. The local ports are 3000 for Next.js, 8080 for Spring Boot, 55432 for PostgreSQL, 56379 for Redis, 9090 for Prometheus and 3001 for Grafana. The two monitoring containers share the Linux host network and bind to loopback.

Start from the repository root. If you override `DB_PASSWORD`, supply the same value to Compose and Spring Boot before initializing the database volume.

```sh
docker compose -p pulseops up -d --wait
cd api
PULSE_TEST_DB=true mvn verify
java -jar target/pulseops-0.1.0.jar
```

In another terminal, start from the root again.

```sh
cd web
npm ci
npm test
npm run build
npm start
```

After two collection rounds, check the complete stack from the root.

```sh
node --test web/integration/*.mjs
```

Stop the two foreground processes with Ctrl+C. From the root run `docker compose -p pulseops down` to stop the dependencies and retain named volumes. The default database credentials are intended for this local setup. Keep monitor configuration and alert credentials out of Git.

## Sharing live status

The [local visitor view](http://127.0.0.1:3000/status) uses the public aliases in [the configuration example](../README.md#reports-and-public-status). No service is published by default.

For an externally reachable status site, keep the full application bound to loopback. Use a separate HTTPS origin with an explicit allowlist of read-only paths. Serve the built visitor page at `/status`, its assets under `/_next/static/` and the exact `GET /api/status` response. Deny other requests by default. Keep the operator routes, WebSocket, Actuator, Grafana and Prometheus private. Check the public response and incident history before sharing. An alias exposes historical data for the matching URL. This repository does not configure a public host or TLS certificates.
