import type { MarketRow } from "@screener/shared";
import { useEffect, useState } from "react";

// Placeholder page for the scaffold. The real table comes in PR 4.
// It loads GET /markets once, only to prove the client can reach the server.
export function App() {
  const [status, setStatus] = useState("Connecting to server…");

  useEffect(() => {
    fetch("/markets")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<MarketRow[]>;
      })
      .then((rows) => setStatus(`Server OK: ${rows.length} markets loaded`))
      .catch((err: unknown) => {
        setStatus(`Server not reachable (${String(err)})`);
      });
  }, []);

  return (
    <main className="min-h-screen p-6 text-neutral-200">
      <h1 className="text-2xl font-semibold">Hyperliquid Screener</h1>
      <p className="mt-2 text-sm text-neutral-400">{status}</p>
    </main>
  );
}
