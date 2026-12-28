import { useState, useEffect } from "react";
import {
  Cpu,
  MemoryStick,
  HardDrive,
  Coffee,
  ArrowUpRight,
} from "lucide-react";
import Chart from "./chart";
import { resources, simulatedResources, type Snapshot } from "./resources";

const labels = {
  cpu: [Cpu, "Host CPU", "Across all logical processors"],
  memory: [MemoryStick, "Host memory", "Physical memory in use"],
  disk: [HardDrive, "Disk usage", "Filesystem containing the API"],
  heap: [Coffee, "JVM heap", "Used share of maximum heap"],
} as const;

export default function Infrastructure({
  demo,
  minutes,
}: {
  demo: boolean;
  minutes: number;
}) {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function update() {
      try {
        if (demo) {
          setSnapshot(simulatedResources(Date.now(), minutes));
          return;
        }
        const response = await fetch("/api/resources?minutes=" + minutes, {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(4800),
          ]),
        });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!controller.signal.aborted) {
          setSnapshot(data);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    update();
    const timer = setInterval(update, 5000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [demo, minutes]);

  return (
    <>
      <section className="source">
        <p>
          {demo
            ? "Simulated data"
            : failed
              ? "Prometheus unavailable"
              : !snapshot
                ? "Connecting to Prometheus…"
                : snapshot.online
                  ? "Prometheus · Live"
                  : "Collector unavailable"}
          {snapshot &&
            " · " + new Date(snapshot.time).toLocaleTimeString("en-GB")}
        </p>
        {!demo && (
          <a
            href="http://127.0.0.1:3001/d/pulseops-host"
            target="_blank"
            rel="noreferrer"
          >
            Open Grafana <ArrowUpRight size={16} />
          </a>
        )}
      </section>
      {failed && (
        <article role="alert">
          Cannot reach Prometheus. Check the monitoring containers. Retrying
          every five seconds.
        </article>
      )}
      {snapshot && (
        <div className="resources">
          {resources.map((key) => {
            const [Icon, name, description] = labels[key];
            const points = snapshot.series[key];
            const last = points.at(-1);
            const current =
              !failed &&
              snapshot.online &&
              last &&
              snapshot.time - last.time < 5000;
            return (
              <article key={key}>
                <label>
                  <Icon />
                  {name}
                </label>
                <h2>{current ? last.value.toFixed(1) + "%" : "—"}</h2>
                <p>{description}</p>
                <Chart
                  points={points}
                  now={snapshot.time}
                  minutes={minutes}
                  unit="%"
                  title={name}
                />
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
