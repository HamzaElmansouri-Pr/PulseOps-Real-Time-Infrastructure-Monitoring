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
import { average, demoData, uptime, type Monitor } from "./data";

import Incidents from "./incidents";
import { subscribe, type Transport } from "./feed";

import Chart from "./chart";
import Infrastructure from "./infrastructure";

import Reports from "./reports";

export default function Dashboard({
  demoOnly = false,
}: {
  demoOnly?: boolean;
}) {
  const [view, setView] = useState(0);
  const infra = view === 1;
  const [sessionStart, setSessionStart] = useState(Date.now);
  const [demo, setDemo] = useState(demoOnly);
  const [minutes, setMinutes] = useState(15);
  const [data, setData] = useState<Monitor[]>([]);
  const [now, setNow] = useState(0);
  const [error, setError] = useState(false);
  const [url, setUrl] = useState("");
  const [transport, setTransport] = useState<Transport>("WebSocket");
  useEffect(() => {
    if (view !== 0) return;
    if (demo) {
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
  }, [demo, view, sessionStart]);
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
          {demoOnly ? (
            <span className="demoBadge">Interactive demo</span>
          ) : (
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
                      setSessionStart(Date.now());
                      setDemo(!!i);
                    }
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </nav>
      </header>
      <main>
        <div className="views">
          {["Overview", "Infrastructure", "Reports"].map((label, i) => (
            <button
              key={label}
              aria-pressed={view === i}
              onClick={() => {
                if (view !== i) {
                  setData([]);
                  setError(false);
                  setView(i);
                }
              }}
            >
              {label}
            </button>
          ))}
          <a
            href={demo ? "/demo/status" : "/status"}
            target="_blank"
            rel="noreferrer"
          >
            Status <ArrowUpRight size={14} />
          </a>
        </div>
        {view === 2 ? (
          <Reports key={String(demo)} demo={demo} sessionStart={sessionStart} />
        ) : (
          <>
            <section>
              <div>
                <h1>{infra ? "Infrastructure" : "Overview"}</h1>
                {!infra && (
                  <>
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
                  </>
                )}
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
            {infra ? (
              <Infrastructure
                key={String(demo) + minutes}
                demo={demo}
                minutes={minutes}
              />
            ) : error ? (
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
                    <Chart
                      points={selected.samples
                        .filter((s) => s.status)
                        .map((s) => ({ time: s.time, value: s.latency }))}
                      now={now}
                      minutes={minutes}
                    />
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
                            <b
                              className={!s ? "pending" : s.up ? "up" : "down"}
                            >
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
          </>
        )}
      </main>
    </>
  );
}
