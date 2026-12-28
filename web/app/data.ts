export type Sample = {
  time: number;
  latency: number;
  status: number;
  up: boolean;
};
export type Monitor = { name: string; url: string; samples: Sample[] };

export function demoData(now: number): Monitor[] {
  return [
    "Public website",
    "Gateway API",
    "Authentication",
    "Media CDN",
    "Billing API",
  ].map((name, i) => ({
    name,
    url:
      "https://" + ["www", "api", "auth", "cdn", "billing"][i] + ".example.com",
    samples: Array.from({ length: 240 }, (_, index) => {
      const tick = Math.floor(now / 15000) - 239 + index;
      const n = tick + 17 * i;
      const up = !((i === 4 && index >= 233) || (i === 1 && index === 155));
      const latency = Math.round(
        [104, 176, 133, 65, 215][i] +
          20 * Math.sin(n / 6) +
          38 * Math.abs(Math.sin(n * n)) +
          120 * Math.pow(Math.abs(Math.cos(n / 13)), 38),
      );
      return { time: tick * 15000, latency, up, status: up ? 200 : 503 };
    }),
  }));
}

export function uptime(samples: Sample[]) {
  return samples.length
    ? ((100 * samples.filter((s) => s.up).length) / samples.length).toFixed(2) +
        "%"
    : "—";
}

export function average(samples: Sample[]) {
  const responses = samples.filter((s) => s.status);
  return responses.length
    ? Math.round(
        responses.reduce((sum, s) => sum + s.latency, 0) / responses.length,
      )
    : null;
}
