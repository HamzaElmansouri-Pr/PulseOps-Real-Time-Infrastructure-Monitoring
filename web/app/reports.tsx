import { useState, useEffect } from "react";
import { Clock3, Gauge, Timer, Download } from "lucide-react";
import { demoData } from "./data";
import {
  availability,
  dailyCsv,
  dayNames,
  demoHistory,
  type Bucket,
  type History,
} from "./history";

const ms = (value: number | null) => (value == null ? "—" : value + " ms");
const hourLabel = (hour: number) => String(hour).padStart(2, "0");
const ranges = [
  "<100",
  "100–199",
  "200–349",
  "350–599",
  "600+ ms",
  "No response",
  "No checks",
];
function tone(b?: Bucket) {
  if (!b) return 6;
  if (b.p95 === null) return 5;
  return [100, 200, 350, 600, Infinity].findIndex((edge) => b.p95! < edge);
}
const describe = (b: Bucket) =>
  [
    b.day,
    hourLabel(b.hour!) + ":00 UTC",
    "P95 " + ms(b.p95),
    "Average " + ms(b.average),
    availability(b) + " uptime",
    b.checks + " checks",
  ].join(" · ");

export default function Reports({
  demo,
  sessionStart,
}: {
  demo: boolean;
  sessionStart: number;
}) {
  const [history, setHistory] = useState<History>();
  const [index, setIndex] = useState(0);
  const [focus, setFocus] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    async function update() {
      try {
        const time = Date.now();
        let next: History;
        if (demo) next = demoHistory(time, demoData(time, sessionStart));
        else {
          const res = await fetch("/api/reports", {
            cache: "no-store",
            signal: AbortSignal.timeout(9000),
          });
          if (!res.ok) throw Error();
          next = await res.json();
        }
        if (active) {
          setHistory(next);
          setError(false);
        }
      } catch {
        if (active) setError(true);
      }
    }
    update();
    const timer = setInterval(update, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [demo, sessionStart]);
  if (error)
    return (
      <article role="alert">
        Report unavailable. Check the collector. Retrying in one minute.
      </article>
    );
  if (!history) return <p>Loading check history…</p>;
  const report = history.reports[index] ?? history.reports[0];
  const total = report.buckets[0];
  const dates = dayNames(history.time);
  const days = dates.map(
    (day) =>
      report.buckets.find((b) => b.day === day && b.hour === null) ?? {
        day,
        hour: null,
        checks: 0,
        passed: 0,
        average: null,
        p95: null,
      },
  );
  const hours = new Map(
    report.buckets
      .filter((b) => b.hour !== null)
      .map((b) => [b.day + "-" + b.hour, b]),
  );
  const selected = hours.get(focus) ?? Array.from(hours.values()).at(-1);
  return (
    <div className="report">
      <section>
        <div>
          <h1>Reports</h1>
          <p>
            {demo ? "Simulated data · " : ""}
            {dates[0]} – {dates[6]} · UTC
          </p>
        </div>
        <select
          aria-label="Report monitor"
          value={index}
          onChange={(e) => {
            setIndex(Number(e.target.value));
            setFocus("");
          }}
        >
          {history.reports.map((r, i) => (
            <option key={i} value={i}>
              {r.name}
            </option>
          ))}
        </select>
      </section>
      <div className="cards">
        <article>
          <label>
            <Gauge />
            Uptime
          </label>
          <h2>{availability(total)}</h2>
          <p>
            {total.passed.toLocaleString()} of {total.checks.toLocaleString()}{" "}
            checks passed
          </p>
        </article>
        <article>
          <label>
            <Clock3 />
            Mean latency
          </label>
          <h2>{ms(total.average)}</h2>
          <p>HTTP responses</p>
        </article>
        <article>
          <label>
            <Timer />
            P95 latency
          </label>
          <h2>{ms(total.p95)}</h2>
          <p>95th percentile</p>
        </article>
      </div>
      <article>
        <h3>
          Hourly latency <em>P95</em>
        </h3>
        <div className="scroll">
          <div className="heat">
            <span />
            {Array.from({ length: 24 }, (_, i) => (
              <span key={i}>{hourLabel(i)}</span>
            ))}
            {dates.map((day) => (
              <div className="heatDay" key={day}>
                <span>{day.slice(5)}</span>
                {Array.from({ length: 24 }, (_, h) => {
                  const key = day + "-" + h;
                  const bucket = hours.get(key);
                  const title = bucket
                    ? describe(bucket)
                    : day + " " + hourLabel(h) + ":00 UTC · No checks";
                  return (
                    <button
                      key={h}
                      disabled={!bucket}
                      aria-label={title}
                      title={title}
                      data-tone={tone(bucket)}
                      aria-pressed={!!bucket && bucket === selected}
                      onClick={() => setFocus(key)}
                      onFocus={() => setFocus(key)}
                      onPointerEnter={() => {
                        if (bucket) setFocus(key);
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <p className="reading">
          {selected ? describe(selected) : "No recorded checks in this window"}
        </p>
        <div className="legend">
          {ranges.map((label, i) => (
            <span key={label}>
              <i data-tone={i} />
              {label}
            </span>
          ))}
        </div>
      </article>
      <article>
        <section>
          <h3>Daily performance</h3>
          <a
            className="csv"
            download={"pulseops-" + (index + 1) + "-" + dates[6] + ".csv"}
            href={
              "data:text/csv;charset=utf-8," +
              encodeURIComponent(dailyCsv(days))
            }
          >
            <Download size={15} /> Export CSV
          </a>
        </section>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Date (UTC)",
                  "Checks",
                  "Failed",
                  "Uptime",
                  "Mean",
                  "P95",
                ].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.toReversed().map((b) => (
                <tr key={b.day}>
                  <td>{b.day}</td>
                  <td>{b.checks}</td>
                  <td>{b.checks - b.passed}</td>
                  <td>{availability(b)}</td>
                  <td>{ms(b.average)}</td>
                  <td>{ms(b.p95)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}
