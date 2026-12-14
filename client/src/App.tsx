import { useMemo } from "react";
import { MarketTable } from "./MarketTable.tsx";
import { StatusBadge } from "./StatusBadge.tsx";
import { useMarketFeed } from "./useMarketFeed.ts";

export function App() {
  // Live data from /ws: a snapshot on connect, then updates every second.
  const { markets, status } = useMarketFeed();

  // Biggest markets first. Clickable sorting comes in PR 6.
  // useMemo re-sorts only when the market data changes.
  const rows = useMemo(
    () => [...markets.values()].sort((a, b) => b.volume24h - a.volume24h),
    [markets],
  );

  return (
    <div className="min-h-screen text-neutral-200">
      <header className="flex items-center gap-3 border-b border-neutral-800 px-3 py-3">
        <h1 className="text-lg font-semibold">Hyperliquid Screener</h1>
        {rows.length > 0 && (
          <span className="text-xs text-neutral-500">
            {rows.length} markets
          </span>
        )}
        <div className="ml-auto">
          <StatusBadge status={status} />
        </div>
      </header>

      <main>
        {rows.length === 0 ? (
          <p className="p-3 text-sm text-neutral-500">
            {status === "reconnecting"
              ? "Can't reach the server. Retrying…"
              : "Loading markets…"}
          </p>
        ) : (
          <MarketTable rows={rows} />
        )}
      </main>
    </div>
  );
}
