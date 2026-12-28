import "./style.css";
export const metadata = { title: "PulseOps · Monitoring overview" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
