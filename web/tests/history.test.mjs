import { demoData } from "../app/data.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  availability,
  dayNames,
  summarize,
  dailyCsv,
  demoHistory,
} from "../app/history.ts";

test("UTC reports cross the year boundary and stop at the current hour", () => {
  const time = Date.parse("2026-01-01T01:02:00Z");
  assert.equal(dayNames(time)[0], "2025-12-26");
  const { buckets } = demoHistory(time, demoData(time)).reports[0];
  const hours = buckets.filter((b) => b.hour !== null);
  assert.equal(hours.length, 146);
  assert.equal(hours.at(-1).hour, 1);
  assert.equal(
    buckets[0].checks,
    hours.reduce((sum, b) => sum + b.checks, 0),
  );
});
test("discrete P95, true zero, and missing samples stay distinct in exports", () => {
  const data = summarize(
    "2026-01-01",
    null,
    Array.from({ length: 20 }, (_, i) => i + 1),
    1,
  );
  assert.equal(data.p95, 19);
  assert.equal(availability(data), "95.00%");
  const empty = summarize("2026-01-02", null, [], 0);
  assert.equal(availability(empty), "—");
  assert.match(dailyCsv([data, empty]), /95.00%,11,19\r\n2026-01-02,0,0,,,$/);
  assert.equal(summarize(null, null, [0], 0).average, 0);
});

test("the demo report counts the same failures as the incident timeline", () => {
  const time = Date.parse("2026-02-17T15:16:00Z");
  const monitors = demoData(time, time - 60000);
  const { reports } = demoHistory(time, monitors);
  for (const [index, { buckets }] of reports.entries()) {
    const total = buckets[0];
    assert.equal(
      total.checks - total.passed,
      monitors[index].incidents[0]?.failures ?? 0,
    );
  }
});
