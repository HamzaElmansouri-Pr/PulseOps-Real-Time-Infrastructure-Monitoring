import assert from "node:assert/strict";
import test, { before } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

async function read(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200, url);
  return response.json();
}

// The first WebSocket event can arrive before Prometheus has scraped the JVM.
// Wait for two successful scrapes, independently of the application under test.
before(async () => {
  const params = new URLSearchParams({
    query: 'sum_over_time(up{job="pulseops"}[30s])',
  });
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    params.set("time", String(Math.floor(Date.now() / 1000)));
    const { data } = await read("http://127.0.0.1:9090/api/v1/query?" + params);
    if (Number(data.result[0]?.value[1]) >= 2) return;
    await delay(1000);
  }
  assert.fail(
    "Prometheus did not scrape PulseOps successfully twice within 45 seconds",
  );
});

test("the infrastructure endpoint matches the same Prometheus timestamp", async () => {
  const api = "http://127.0.0.1:3000/api/resources?minutes=";
  assert.equal((await fetch(api + "10")).status, 400);
  for (const range of [5, 15, 60]) {
    const snapshot = await read(api + range);
    assert.equal(snapshot.online, true);
    const query =
      '{job="pulseops",__name__=~"pulseops_resource_ratio|system_cpu_usage"}';
    const params = new URLSearchParams({
      query,
      time: String(snapshot.time / 1000),
    });
    const { data } = await read("http://127.0.0.1:9090/api/v1/query?" + params);
    for (const name of ["cpu", "disk", "memory", "heap"]) {
      const metric = data.result.find((r) =>
        name === "cpu"
          ? r.metric.__name__ === "system_cpu_usage"
          : r.metric.resource === name,
      );
      const last = snapshot.series[name].at(-1);
      assert.equal(last.time, snapshot.time);
      assert.equal(last.value, 100 * Number(metric.value[1]));
    }
  }
});

test("Grafana has provisioned the PulseOps dashboard and its Prometheus source", async () => {
  const url = "http://127.0.0.1:3001/api";
  const { dashboard } = await read(url + "/dashboards/uid/pulseops-host");
  assert.equal(dashboard.panels.length, 6);
  const source = await read(url + "/datasources/uid/pulseops-prom");
  assert.equal(source.type, "prometheus");
  for (const panel of dashboard.panels) {
    assert.equal(panel.datasource.uid, source.uid);
    for (const { expr } of panel.targets) {
      const params = new URLSearchParams({ query: expr });
      const { data } = await read(
        "http://127.0.0.1:9090/api/v1/query?" + params,
      );
      // Some collectors have not yet observed a GC pause after startup.
      if (!expr.includes("jvm_gc_pause")) assert(data.result.length > 0, expr);
    }
  }
});
