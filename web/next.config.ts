import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  devIndicators: false,
  async rewrites() {
    return [
      {
        source: "/api/reports",
        destination: "http://127.0.0.1:8080/api/reports",
      },
      {
        source: "/api/status",
        destination: "http://127.0.0.1:8080/api/status",
      },
      {
        source: "/api/incidents/:id/acknowledge",
        destination: "http://127.0.0.1:8080/api/incidents/:id/acknowledge",
      },
      {
        source: "/api/monitors",
        destination: "http://127.0.0.1:8080/api/monitors",
      },
    ];
  },
};
export default config;
