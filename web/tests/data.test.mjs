import test from "node:test";
import assert from "node:assert/strict";
import { average, uptime } from "../app/data.ts";

test("empty windows do not report zero uptime or latency", () => {
  assert.equal(average([]), null);
  assert.equal(uptime([]), "—");
});

test("a timeout counts against uptime but has no HTTP latency", () => {
  const samples = [
    { time: 1, status: 200, latency: 100, up: true },
    { time: 2, status: 503, latency: 200, up: false },
    { time: 3, status: 0, latency: 8000, up: false },
  ];
  assert.equal(average(samples), 150);
  assert.equal(uptime(samples), "33.33%");
});

test("demo outages keep their start time and match the check history", async () => {
  const { demoData } = await import("../app/data.ts");
  const start = 3600000;
  const initial = demoData(start);
  const later = demoData(start + 30000, start);
  assert.equal(later[4].incidents[0].started, initial[4].incidents[0].started);
  assert.equal(
    later[4].incidents[0].failures,
    later[4].samples.filter((s) => !s.up).length,
  );
  assert.equal(
    later[1].incidents[0].resolved,
    later[1].incidents[0].started + 15000,
  );
});
