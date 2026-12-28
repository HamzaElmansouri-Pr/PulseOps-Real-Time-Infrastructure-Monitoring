import assert from "node:assert/strict";
import test from "node:test";

async function read(route) {
  const response = await fetch("http://127.0.0.1:3000/api/" + route, {
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200);
  return response.json();
}

test("the daily and hourly buckets reconcile with the report totals", async () => {
  const { reports } = await read("reports");
  assert(reports.length > 0);
  for (const { buckets } of reports) {
    const [total, ...rest] = buckets;
    for (const key of ["checks", "passed"]) {
      for (const hourly of [true, false]) {
        const sum = rest
          .filter((row) => (row.hour !== null) === hourly)
          .reduce((count, row) => count + row[key], 0);
        assert.equal(sum, total[key]);
      }
    }
  }
});

test("the public status feed has only visitor-facing fields", async () => {
  const result = await read("status");
  assert.deepEqual(Object.keys(result).sort(), ["services", "time"]);
  if (process.env.EXPECT_PRIVATE === "true")
    assert.deepEqual(result.services, []);
  for (const service of result.services) {
    assert.deepEqual(Object.keys(service).sort(), [
      "checks",
      "name",
      "outages",
      "passed",
      "state",
    ]);
    for (const outage of service.outages)
      assert.deepEqual(Object.keys(outage).sort(), ["resolved", "started"]);
  }
});
