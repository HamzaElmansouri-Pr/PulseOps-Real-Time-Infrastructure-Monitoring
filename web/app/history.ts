import type { Monitor } from "./data";
export type Bucket = {
  day: string | null;
  hour: number | null;
  checks: number;
  passed: number;
  average: number | null;
  p95: number | null;
};
export type History = {
  time: number;
  reports: { name: string; buckets: Bucket[] }[];
};
export const dayNames = (time: number) =>
  Array.from({ length: 7 }, (_, i) =>
    new Date(time - (6 - i) * 86400000).toISOString().slice(0, 10),
  );
export const availability = ({
  checks,
  passed,
}: Pick<Bucket, "checks" | "passed">) =>
  checks ? ((passed / checks) * 100).toFixed(2) + "%" : "—";
export function summarize(
  day: string | null,
  hour: number | null,
  values: number[],
  failed: number,
): Bucket {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    day,
    hour,
    checks: values.length,
    passed: values.length - failed,
    average: values.length
      ? Math.round(values.reduce((sum, n) => sum + n, 0) / values.length)
      : null,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? null,
  };
}

export function demoHistory(time: number, monitors: Monitor[]): History {
  return {
    time,
    reports: monitors.map(({ name, samples, incidents }, i) => {
      const recent = new Map(samples.map((s) => [s.time, s.latency]));
      const buckets: Bucket[] = [];
      const week: number[] = [];
      let failures = 0;
      for (const day of dayNames(time)) {
        const daily: number[] = [];
        let missed = 0;
        for (let hour = 0; hour < 24; hour++) {
          const start = Date.parse(day) + hour * 3600000;
          if (start > time) break;
          const tick = Math.floor(start / 3600000) + i * 3;
          const load =
            70 +
            35 * i +
            100 * Math.sin(tick * 3.7) ** 2 +
            180 * Math.sin((hour / 24) * Math.PI) ** 8 +
            (tick % 17 === 0 ? 420 : 0);
          const values = Array.from(
            { length: Math.min(240, 1 + Math.floor((time - start) / 15000)) },
            (_, n) =>
              recent.get(start + n * 15000) ??
              Math.round(load * (0.5 + 0.5 * Math.sin(n + tick) ** 2)),
          );
          const failed = values.filter((_, n) => {
            const t = start + n * 15000;
            return incidents.some(
              (incident) =>
                t >= incident.started &&
                (incident.resolved === null || t < incident.resolved),
            );
          }).length;
          buckets.push(summarize(day, hour, values, failed));
          daily.push(...values);
          missed += failed;
        }
        buckets.push(summarize(day, null, daily, missed));
        week.push(...daily);
        failures += missed;
      }
      return {
        name,
        buckets: [summarize(null, null, week, failures), ...buckets],
      };
    }),
  };
}

export function dailyCsv(days: Bucket[]) {
  return [
    "date_utc,checks,passed,availability,average_ms,p95_ms",
    ...days.map((b) =>
      [
        b.day,
        b.checks,
        b.passed,
        b.checks ? availability(b) : "",
        b.average,
        b.p95,
      ].join(","),
    ),
  ].join("\r\n");
}
