import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  devIndicators: false,
  async rewrites() {
    return [
      {
        source: "/api/monitors",
        destination: "http://127.0.0.1:8080/api/monitors",
      },
    ];
  },
};
export default config;
