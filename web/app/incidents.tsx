import { useState, useEffect } from "react";
import type { Monitor } from "./data";

function duration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  return (
    (hours ? hours + "h " : "") +
    (minutes || hours ? minutes + "m " : "") +
    (total % 60) +
    "s"
  );
}

export default function Incidents({
  monitors,
  demo,
}: {
  monitors: Monitor[];
  demo: boolean;
}) {
  const [history, setHistory] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [demoAck, setDemoAck] = useState<number | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const incidents = monitors
    .flatMap((m) => m.incidents.map((i) => ({ ...i, name: m.name })))
    .sort((a, b) => b.started - a.started);
  const open = incidents.filter((i) => !i.resolved);
  const resolved = incidents.filter((i) => i.resolved);
  const running = open.length > 0;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);

  async function acknowledge(id: number) {
    if (demo) {
      setDemoAck(Date.now());
      return;
    }
    setPending(id);
    setFailed(false);
    try {
      const response = await fetch("/api/incidents/" + id + "/acknowledge", {
        method: "POST",
        headers: { "X-PulseOps": "dashboard" },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw Error();
    } catch {
      setFailed(true);
    } finally {
      setPending(null);
    }
  }

  return (
    <article className="incidents">
      <section>
        <h3>
          Incidents <em>{open.length} active</em>
        </h3>
        {resolved.length > 0 && (
          <button aria-expanded={history} onClick={() => setHistory(!history)}>
            {history ? "Hide history" : "History (" + resolved.length + ")"}
          </button>
        )}
      </section>
      {!running && !history && <p>No active incidents</p>}
      {failed && (
        <p role="alert">Could not acknowledge the incident. Try again.</p>
      )}
      {[...open, ...(history ? resolved : [])].map((i) => {
        const ack = demo && !i.resolved ? demoAck : i.acknowledged;
        return (
          <div className="incident" key={i.id}>
            <details>
              <summary>
                <b className={i.resolved ? "up" : ack ? "pending" : "down"}>
                  {i.resolved ? "Resolved" : ack ? "Acknowledged" : "Open"}
                </b>{" "}
                {i.name} · #{i.id}
              </summary>
              <ol>
                <li>
                  Detected {new Date(i.started).toLocaleString()} ·{" "}
                  {i.status ? "HTTP " + i.status : "No response"}
                </li>
                {ack && <li>Acknowledged {new Date(ack).toLocaleString()}</li>}
                {i.resolved && (
                  <li>Recovered {new Date(i.resolved).toLocaleString()}</li>
                )}
              </ol>
            </details>
            <span>
              {duration((i.resolved ?? now) - i.started)} · {i.failures} failed{" "}
              {i.failures === 1 ? "check" : "checks"}
            </span>
            {!ack && !i.resolved && (
              <button
                disabled={pending !== null}
                onClick={() => acknowledge(i.id)}
              >
                {pending === i.id ? "Saving…" : "Acknowledge"}
              </button>
            )}
          </div>
        );
      })}
    </article>
  );
}
