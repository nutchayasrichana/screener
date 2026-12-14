import type { MarketRow } from "@screener/shared";
import { useEffect, useState } from "react";
import { MarketTable } from "./MarketTable.tsx";

// The page can be in one of three states while loading GET /markets.
type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; rows: MarketRow[] };

export function App() {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  // Load the market list once when the page opens.
  // Live updates over /ws come in PR 5.
  useEffect(() => {
    fetch("/markets")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<MarketRow[]>;
      })
      .then((rows) => {
        // Biggest markets first. Clickable sorting comes in PR 6.
        const sorted = [...rows].sort((a, b) => b.volume24h - a.volume24h);
        setState({ status: "ready", rows: sorted });
      })
      .catch((err: unknown) => {
        setState({ status: "error", message: String(err) });
      });
  }, []);

  return (
    <div className="min-h-screen text-neutral-200">
      <header className="flex items-baseline gap-3 border-b border-neutral-800 px-3 py-3">
        <h1 className="text-lg font-semibold">Hyperliquid Screener</h1>
        {state.status === "ready" && (
          <span className="text-xs text-neutral-500">
            {state.rows.length} markets
          </span>
        )}
      </header>

      <main>
        {state.status === "loading" && (
          <p className="p-3 text-sm text-neutral-500">Loading markets…</p>
        )}
        {state.status === "error" && (
          <p className="p-3 text-sm text-rose-400">
            Could not load markets ({state.message}). Is the server running?
          </p>
        )}
        {state.status === "ready" && <MarketTable rows={state.rows} />}
      </main>
    </div>
  );
}
