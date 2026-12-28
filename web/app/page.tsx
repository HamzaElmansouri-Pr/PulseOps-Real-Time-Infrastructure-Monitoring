"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  MonitorCheck,
  Clock3,
  Gauge,
  Globe,
  ArrowUpRight,
  ChevronDown,
} from "lucide-react";
import { average, demoData, uptime, type Monitor, type Sample } from "./data";

import Incidents from "./incidents";
import { subscribe, type Transport } from "./feed";

const clock = (time: number) =>
  new Date(time).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });

function Chart({
  samples,
  now,
  minutes,
}: {
  samples: Sample[];
  now: number;
  minutes: number;
}) {
  const [cursor, setCursor] = useState<number | null>(null);
  const points = samples.filter((s) => s.status);
  const peak = Math.max(4, ...points.map((s) => s.latency));
  const step = 10 ** Math.floor(Math.log10(peak / 4));
  const max = 4 * step * Math.ceil(peak / (4 * step));
  const x = (s: Sample) => 100 * (1 - (now - s.time) / (minutes * 60000));
  const y = (s: Sample) => 100 - (100 * s.latency) / max;
  const nearest =
    cursor === null
      ? undefined
      : points.reduce<Sample | undefined>(
          (a, b) =>
            !a || Math.abs(x(b) - cursor) < Math.abs(x(a) - cursor) ? b : a,
          undefined,
        );
  const groups: Sample[][] = [];
  points.forEach((s, i) => {
    if (!i || s.time - points[i - 1].time > 30000) groups.push([]);
    groups[groups.length - 1].push(s);
  });
  return (
    <div
      className="plot"
      onPointerLeave={() => setCursor(null)}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        setCursor((100 * (e.clientX - box.left)) / box.width);
      }}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <div className="grid" key={i} style={{ top: i * 25 + "%" }}>
          <span>{(max * (4 - i)) / 4}</span>
        </div>
      ))}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-label="Response time in milliseconds"
      >
        <defs>
          <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#48e2c0" stopOpacity=".27" />
            <stop offset="1" stopColor="#48e2c0" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {groups.map((g) => {
          const path = "M" + g.map((s) => x(s) + "," + y(s)).join(" L");
          return (
            <g key={g[0].time}>
              <path fill="url(#area)" d={path + " V100 H" + x(g[0]) + " Z"} />
              <path
                d={path}
                stroke="#48e2c0"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                fill="none"
                strokeLinejoin="round"
              />
            </g>
          );
        })}
      </svg>
      {groups.map((g) => (
        <i
          className="dot"
          key={g[0].time}
          style={{
            left: x(g[g.length - 1]) + "%",
            top: y(g[g.length - 1]) + "%",
          }}
        />
      ))}
      {!points.length && <small>Waiting for HTTP responses</small>}
      {nearest && (
        <div className="cursor" style={{ left: x(nearest) + "%" }}>
          <b style={x(nearest) > 65 ? { right: 8 } : { left: 8 }}>
            {new Date(nearest.time).toLocaleTimeString("en-GB")} ·{" "}
            {nearest.latency} ms
          </b>
        </div>
      )}
      <div className="ticks">
        {[4, 3, 2, 1, 0].map((i) => (
          <span key={i}>{i ? clock(now - i * minutes * 15000) : "Now"}</span>
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  const [demo, setDemo] = useState(false);
  const [minutes, setMinutes] = useState(15);
  const [data, setData] = useState<Monitor[]>([]);
  const [now, setNow] = useState(0);
  const [error, setError] = useState(false);
  const [url, setUrl] = useState("");
  const [transport, setTransport] = useState<Transport>("WebSocket");
  useEffect(() => {
    if (demo) {
      const sessionStart = Date.now();
      const update = () => {
        const time = Date.now();
        setNow(time);
        setData(demoData(time, sessionStart));
      };
      update();
      const timer = setInterval(update, 5000);
      return () => clearInterval(timer);
    }
    return subscribe(
      (snapshot, mode) => {
        setTransport(mode);
        setNow(Date.now());
        setData(snapshot);
        setError(false);
      },
      () => {
        setData([]);
        setError(true);
      },
    );
  }, [demo]);
  const monitors = data.map((m) => ({
    ...m,
    samples: m.samples.filter((s) => now - s.time <= minutes * 60000),
  }));
  const selected = monitors.find((m) => m.url === url) ?? monitors[0];
  const all = monitors.flatMap((m) => m.samples);
  const latest = (m: Monitor) => {
    const s = m.samples.at(-1);
    return s && now - s.time < 45000 ? s : undefined;
  };
  const healthy = monitors.filter((m) => latest(m)?.up).length;
  const down = monitors.filter((m) => latest(m)?.up === false).length;
  const avg = average(all);
  return (
    <>
      <header>
        <nav>
          <strong>
            <Activity size={24} />
            PulseOps
          </strong>
          <div className="switch">
            {["Live", "Demo"].map((label, i) => (
              <button
                key={label}
                aria-pressed={demo === !!i}
                onClick={() => {
                  if (demo !== !!i) {
                    setData([]);
                    setError(false);
                    setUrl("");
                    setDemo(!!i);
                  }
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </nav>
      </header>
      <main>
        <section>
          <div>
            <h1>Overview</h1>
            <p>
              {demo
                ? "Simulated data"
                : error
                  ? "Connection lost"
                  : !data.length
                    ? "Connecting…"
                    : transport}{" "}
              ·{" "}
              {data.length
                ? "Updated " + new Date(now).toLocaleTimeString("en-GB")
                : error
                  ? "Retrying every 5s"
                  : "Waiting for checks"}
            </p>
          </div>
          <div className="switch">
            {[5, 15, 60].map((t) => (
              <button
                key={t}
                aria-pressed={minutes === t}
                onClick={() => setMinutes(t)}
              >
                {t === 60 ? "1h" : t + "m"}
              </button>
            ))}
          </div>
        </section>
        {error ? (
          <article role="alert">
            Cannot reach the collector. Check Spring Boot and PostgreSQL, or
            choose Demo to explore sample data.
          </article>
        ) : (
          data.length > 0 && (
            <>
              <div className="cards">
                <article>
                  <label>
                    <MonitorCheck />
                    Healthy monitors
                  </label>
                  <h2>
                    {healthy}
                    <em> / {monitors.length}</em>
                  </h2>
                  <p>
                    {down} down · {monitors.length - healthy - down} pending
                  </p>
                </article>
                <article>
                  <label>
                    <Gauge />
                    Uptime
                  </label>
                  <h2>{uptime(all)}</h2>
                  <p>
                    {all.filter((s) => s.up).length} of {all.length} checks
                    passed
                  </p>
                </article>
                <article>
                  <label>
                    <Clock3 />
                    Avg. response
                  </label>
                  <h2>
                    {avg ?? "—"}
                    {avg !== null && <em> ms</em>}
                  </h2>
                  <p>Across all monitors</p>
                </article>
              </div>
              <Incidents
                key={demo ? "demo" : "live"}
                monitors={data}
                demo={demo}
              />
              <article className="chart">
                <section>
                  <h3>
                    Response time <em>ms</em>
                  </h3>
                  <div className="select">
                    <select
                      aria-label="Chart monitor"
                      value={selected.url}
                      onChange={(e) => setUrl(e.target.value)}
                    >
                      {monitors.map((m) => (
                        <option key={m.url} value={m.url}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={15} />
                  </div>
                </section>
                <Chart samples={selected.samples} now={now} minutes={minutes} />
              </article>
              <article className="table">
                <h3>
                  Monitors <em>{monitors.length}</em>
                </h3>
                <div className="row headings">
                  <span>Endpoint</span>
                  <span>Status</span>
                  <span>Uptime</span>
                  <span>Latest</span>
                  <span>Recent checks</span>
                </div>
                {monitors.map((m) => {
                  const s = latest(m);
                  return (
                    <button
                      key={m.url}
                      className="row"
                      aria-pressed={selected.url === m.url}
                      onClick={() => {
                        setUrl(m.url);
                        document
                          .querySelector(".chart")
                          ?.scrollIntoView({ block: "nearest" });
                      }}
                    >
                      <span className="name">
                        <Globe size={18} />
                        <span>
                          {m.name}
                          <small>{m.url}</small>
                        </span>
                      </span>
                      <span>
                        <b className={!s ? "pending" : s.up ? "up" : "down"}>
                          {!s ? "Pending" : s.up ? "Up" : "Down"}
                        </b>
                      </span>
                      <span>{uptime(m.samples)}</span>
                      <span>
                        {s?.status ? s.latency + " ms" : "—"}
                        <small>
                          {s
                            ? s.status
                              ? "HTTP " + s.status
                              : "No response"
                            : "Awaiting check"}
                        </small>
                      </span>
                      <span className="bars">
                        {m.samples.slice(-36).map((c) => (
                          <i
                            key={c.time}
                            title={
                              new Date(c.time).toLocaleTimeString() +
                              " · " +
                              (c.status || "No response")
                            }
                            className={c.up ? "up" : "down"}
                          />
                        ))}
                      </span>
                      <ArrowUpRight size={16} />
                    </button>
                  );
                })}
              </article>
            </>
          )
        )}
      </main>
    </>
  );
}
