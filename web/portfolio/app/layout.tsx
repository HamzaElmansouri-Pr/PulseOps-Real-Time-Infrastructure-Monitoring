import "../../app/style.css";

export const metadata = {
  title: "PulseOps · Interactive demo",
  description:
    "Explore simulated outages, infrastructure metrics and latency reports.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
