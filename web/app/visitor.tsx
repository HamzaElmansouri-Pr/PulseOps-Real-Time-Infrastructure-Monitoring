"use client";
import { Activity, CheckCircle2, AlertTriangle, Clock3 } from "lucide-react";
import { useState, useEffect } from "react";
import { availability } from "./history";
import { demoData } from "./data";

type Service = {
  name: string;
  state: string;
  checks: number;
  passed: number;
  outages: { started: number; resolved: number | null }[];
};
type Snapshot = { time: number; services: Service[] };

function preview(time: number, start: number): Snapshot {
  return {
    time,
    services: demoData(time, start).map((m) => {
      const failed = m.incidents.reduce((n, i) => n + i.failures, 0);
      return {
        name: m.name,
        state: m.incidents.some((i) => !i.resolved) ? "Outage" : "Operational",
        checks: 5760,
        passed: 5760 - Math.min(5760, failed),
        outages: m.incidents,
      };
    }),
  };
}

const date = (time: number) =>
  new Date(time).toISOString().slice(0, 19).replace("T", " ") + " UTC";

export default function Status({ demo = false }: { demo?: boolean }) {
  const [data, setData] = useState<Snapshot>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const start = Date.now();
    let active = true;
    async function update() {
      try {
        let next: Snapshot;
        if (demo) next = preview(Date.now(), start);
        else {
          const response = await fetch("/api/status", {
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
          });
          if (!response.ok) throw Error();
          next = await response.json();
        }
        if (active) {
          setData(next);
          setFailed(false);
        }
      } catch {
        if (active) {
          setData(undefined);
          setFailed(true);
        }
      }
    }
    update();
    const timer = setInterval(update, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [demo]);
  const services = data?.services ?? [];
  const outages = services
    .flatMap((s) => s.outages.map((i) => ({ ...i, name: s.name })))
    .sort((a, b) => b.started - a.started);
  const down = services.filter((s) => s.state === "Outage").length;
  const unknown = services.some((s) => s.state === "Unknown");
  const Icon = down ? AlertTriangle : unknown ? Clock3 : CheckCircle2;
  return (
    <>
      <header>
        <nav>
          <strong>
            <Activity size={24} />
            PulseOps
          </strong>
          {demo && <span className="demoBadge">Simulated data</span>}
        </nav>
      </header>
      <main className="visitor">
        <h1>Service status</h1>
        {data && <p>Updated {date(data.time)} · Refreshes every 15 seconds</p>}
        {!services.length ? (
          <article role="status">
            {failed
              ? "Status unavailable. Retrying shortly."
              : data
                ? "No services have been published."
                : "Checking services…"}
          </article>
        ) : (
          <>
            <article
              className={
                "banner " + (down ? "down" : unknown ? "pending" : "up")
              }
            >
              <Icon />
              {down
                ? down +
                  " service" +
                  (down === 1 ? "" : "s") +
                  " experiencing an outage"
                : unknown
                  ? "Some services are awaiting checks"
                  : "All services operational"}
            </article>
            <article>
              <section>
                <h3>Services</h3>
                <small>24-hour uptime</small>
              </section>
              {services.map((s, i) => (
                <div className="service" key={i}>
                  <b>{s.name}</b>
                  <span
                    className={
                      s.state === "Operational"
                        ? "up"
                        : s.state === "Outage"
                          ? "down"
                          : "pending"
                    }
                  >
                    {s.state}
                  </span>
                  <span>{availability(s)}</span>
                </div>
              ))}
            </article>
            <article>
              <h3>
                Incident history <em>7 days</em>
              </h3>
              {!outages.length && <p>No reported incidents.</p>}
              {outages.map((i, n) => (
                <div className="outage" key={n}>
                  <section>
                    <b>{i.name}</b>
                    <span className={i.resolved ? "up" : "down"}>
                      {i.resolved ? "Resolved" : "Ongoing"}
                    </span>
                  </section>
                  <p>Started {date(i.started)}</p>
                  {i.resolved && <p>Recovered {date(i.resolved)}</p>}
                </div>
              ))}
            </article>
          </>
        )}
      </main>
    </>
  );
}
