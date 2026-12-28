import { useId, useState } from "react";
import type { Point } from "./resources";
const clock = (time: number) =>
  new Date(time).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });

export default function Chart({
  points,
  unit = "ms",
  title = "Response time",
  now,
  minutes,
}: {
  points: Point[];
  unit?: string;
  title?: string;
  now: number;
  minutes: number;
}) {
  const [cursor, setCursor] = useState<number | null>(null);
  const id = useId();
  const peak = Math.max(4, ...points.map((s) => s.value));
  const step = 10 ** Math.floor(Math.log10(peak / 4));
  const max = unit === "%" ? 100 : 4 * step * Math.ceil(peak / (4 * step));
  const x = (s: Point) => 100 * (1 - (now - s.time) / (minutes * 60000));
  const y = (s: Point) => 100 - (100 * s.value) / max;
  const nearest =
    cursor === null
      ? undefined
      : points.reduce<Point | undefined>(
          (a, b) =>
            !a || Math.abs(x(b) - cursor) < Math.abs(x(a) - cursor) ? b : a,
          undefined,
        );
  const groups: Point[][] = [];
  points.forEach((s, i) => {
    if (!i || s.time - points[i - 1].time > (unit === "%" ? 7500 : 30000))
      groups.push([]);
    groups[groups.length - 1].push(s);
  });
  return (
    <div
      className="plot"
      onPointerLeave={() => setCursor(null)}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        setCursor((100 * (e.clientX - box.left)) / box.width);
      }}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <div className="grid" key={i} style={{ top: i * 25 + "%" }}>
          <span>{(max * (4 - i)) / 4}</span>
        </div>
      ))}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-label={title + " (" + unit + ")"}
      >
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#48e2c0" stopOpacity=".27" />
            <stop offset="1" stopColor="#48e2c0" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {groups.map((g) => {
          const path = "M" + g.map((s) => x(s) + "," + y(s)).join(" L");
          return (
            <g key={g[0].time}>
              <path
                fill={"url(#" + id + ")"}
                d={path + " V100 H" + x(g[0]) + " Z"}
              />
              <path
                d={path}
                stroke="#48e2c0"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                fill="none"
                strokeLinejoin="round"
              />
            </g>
          );
        })}
      </svg>
      {groups.map((g) => (
        <i
          className="dot"
          key={g[0].time}
          style={{
            left: x(g[g.length - 1]) + "%",
            top: y(g[g.length - 1]) + "%",
          }}
        />
      ))}
      {!points.length && <small>Waiting for samples</small>}
      {nearest && (
        <div className="cursor" style={{ left: x(nearest) + "%" }}>
          <b style={x(nearest) > 65 ? { right: 8 } : { left: 8 }}>
            {new Date(nearest.time).toLocaleTimeString("en-GB")} ·{" "}
            {+nearest.value.toFixed(1)} {unit}
          </b>
        </div>
      )}
      <div className="ticks">
        {[4, 3, 2, 1, 0].map((i) => (
          <span key={i}>{i ? clock(now - i * minutes * 15000) : "Now"}</span>
        ))}
      </div>
    </div>
  );
}
