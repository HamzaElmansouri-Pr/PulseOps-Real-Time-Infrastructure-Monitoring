export const resources = ["cpu", "memory", "disk", "heap"] as const;
type Key = (typeof resources)[number];
export type Point = { time: number; value: number };
export type Snapshot = {
  time: number;
  online: boolean;
  series: Record<Key, Point[]>;
};
type Series = {
  metric: { __name__: string; resource?: string };
  values: [number, string][];
};

export function parseResources(rows: Series[], time: number): Snapshot {
  const series: Snapshot["series"] = {
    cpu: [],
    memory: [],
    disk: [],
    heap: [],
  };
  const up = rows.find((row) => row.metric.__name__ === "up")?.values ?? [];
  const successful = new Set(up.filter(([, v]) => v === "1").map(([t]) => t));
  for (const row of rows) {
    const key =
      row.metric.__name__ === "system_cpu_usage"
        ? "cpu"
        : (row.metric.resource as Key);
    if (!resources.includes(key)) continue;
    for (const [t, v] of row.values) {
      const ratio = Number(v);
      if (successful.has(t) && ratio >= 0 && ratio <= 1)
        series[key].push({ time: t * 1000, value: 100 * ratio });
    }
  }
  return { time, online: successful.has(time / 1000), series };
}

export function simulatedResources(time: number, minutes: number): Snapshot {
  const series: Snapshot["series"] = {
    cpu: [],
    memory: [],
    disk: [],
    heap: [],
  };
  for (
    let tick = Math.floor(time / 5000) - minutes * 12 + 1;
    tick <= Math.floor(time / 5000);
    tick++
  ) {
    const values = [
      28 + 12 * Math.sin(tick / 6) + 22 * Math.sin(tick * tick) ** 8,
      61 + 4 * Math.cos(tick / 16),
      73 + 0.4 * Math.sin(tick / 80),
      22 + (tick % 34),
    ];
    resources.forEach((key, i) =>
      series[key].push({ time: tick * 5000, value: values[i] }),
    );
  }
  return { time, online: true, series };
}
