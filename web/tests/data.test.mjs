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
