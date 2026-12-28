import test from "node:test";
import assert from "node:assert/strict";
import { parseResources, simulatedResources } from "../app/resources.ts";

test("scrape failures and missing samples leave gaps instead of reporting zero", () => {
  const result = parseResources(
    [
      {
        metric: { __name__: "up" },
        values: [
          [5, "1"],
          [10, "0"],
          [15, "1"],
        ],
      },
      {
        metric: { __name__: "system_cpu_usage" },
        values: [
          [5, "0"],
          [10, "0.5"],
          [15, "NaN"],
        ],
      },
      {
        metric: { __name__: "pulseops_resource_ratio", resource: "disk" },
        values: [[15, "0.82"]],
      },
    ],
    15000,
  );
  assert.equal(result.online, true);
  assert.deepEqual(result.series.cpu, [{ time: 5000, value: 0 }]);
  assert.deepEqual(result.series.disk, [{ time: 15000, value: 82 }]);
  assert.deepEqual(result.series.heap, []);
  assert.equal(parseResources([], 15000).online, false);
});

test("demo ranges use the same five-second resolution as Prometheus", () => {
  for (const minutes of [5, 15, 60]) {
    const { series } = simulatedResources(1800000000000, minutes);
    for (const points of Object.values(series)) {
      assert.equal(points.length, 12 * minutes);
      assert.equal(points.at(-1).time - points.at(-2).time, 5000);
      assert(points.every((p) => p.value >= 0 && p.value <= 100));
    }
  }
});
