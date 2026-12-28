import type { Monitor } from "./data";

export type Transport = "WebSocket" | "HTTP fallback";

export function subscribe(
  receive: (monitors: Monitor[], transport: Transport) => void,
  unavailable: () => void,
) {
  let stopped = false;
  let socket: WebSocket | undefined;
  let request: AbortController | undefined;
  let retry: number | undefined;
  let polling: number | undefined;
  let watchdog: number | undefined;
  let delay = 1000;

  async function poll() {
    if (request) return;
    const current = new AbortController();
    request = current;
    try {
      const response = await fetch("/api/monitors", {
        cache: "no-store",
        signal: AbortSignal.any([current.signal, AbortSignal.timeout(4500)]),
      });
      if (!response.ok) throw Error();
      const snapshot = await response.json();
      if (!current.signal.aborted) receive(snapshot, "HTTP fallback");
    } catch {
      if (!current.signal.aborted) unavailable();
    } finally {
      if (request === current) request = undefined;
    }
  }

  function fallback() {
    if (stopped || polling !== undefined) return;
    poll();
    polling = window.setInterval(poll, 5000);
  }

  function connect() {
    const client = new WebSocket("ws://127.0.0.1:8080/ws/monitors");
    socket = client;
    watchdog = window.setTimeout(() => client.close(), 5000);
    client.onmessage = (event) => {
      if (stopped) return;
      const monitors = JSON.parse(event.data);
      clearInterval(polling);
      polling = undefined;
      request?.abort();
      request = undefined;
      clearTimeout(watchdog);
      // A silent Redis subscription must not leave a healthy-looking frozen view.
      watchdog = window.setTimeout(() => {
        fallback();
        watchdog = window.setTimeout(() => client.close(), 30000);
      }, 30000);
      delay = 1000;
      receive(monitors, "WebSocket");
    };
    client.onclose = () => {
      if (stopped) return;
      clearTimeout(watchdog);
      fallback();
      retry = window.setTimeout(connect, delay);
      delay = Math.min(15000, delay * 2);
    };
  }

  connect();
  return () => {
    stopped = true;
    clearTimeout(retry);
    clearTimeout(watchdog);
    clearInterval(polling);
    request?.abort();
    socket?.close();
  };
}
