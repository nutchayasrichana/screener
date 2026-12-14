import { useMemo, useState } from "react";
import { AlertControls } from "./AlertControls.tsx";
import {
  arrangeRows,
  DEFAULT_SORT,
  type SortKey,
  type SortState,
  toggleSort,
} from "./arrange.ts";
import { ExchangePicker } from "./ExchangePicker.tsx";
import { MarketTable } from "./MarketTable.tsx";
import { StatusBadge } from "./StatusBadge.tsx";
import { useAlerts } from "./useAlerts.ts";
import { useExchange } from "./useExchange.ts";
import { useMarketFeed } from "./useMarketFeed.ts";
import { usePinned } from "./usePinned.ts";

export function App() {
  const [exchange, setExchange] = useExchange();
  // Live data from /ws for the chosen exchange: a snapshot on connect,
  // then updates every second.
  const { markets, status } = useMarketFeed(exchange);
  const { pinned, togglePin } = usePinned(exchange);
  const { settings, setSettings, alerting } = useAlerts(markets);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [query, setQuery] = useState("");

  // Search, pin and sort. useMemo re-runs this only when one of the inputs
  // changes, e.g. on every live update or when the user clicks a header.
  const rows = useMemo(
    () => arrangeRows(markets.values(), { sort, query, pinned }),
    [markets, sort, query, pinned],
  );

  function handleSort(key: SortKey): void {
    setSort((current) => toggleSort(current, key));
  }

  return (
    <div className="min-h-screen text-neutral-200">
      <header className="flex items-center gap-3 border-b border-neutral-800 px-3 py-3">
        <h1 className="text-lg font-semibold">Perp Screener</h1>
        <ExchangePicker value={exchange} onChange={setExchange} />
        {markets.size > 0 && (
          <span className="text-xs text-neutral-500">
            {markets.size} markets
          </span>
        )}
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search ticker…"
          aria-label="Search ticker"
          className="ml-4 w-48 rounded border border-neutral-800 bg-neutral-900 px-2 py-1 text-sm placeholder:text-neutral-600 focus:border-neutral-600 focus:outline-none"
        />
        <div className="ml-auto flex items-center gap-4">
          <AlertControls
            settings={settings}
            onChange={setSettings}
            alertCount={alerting.size}
          />
          <StatusBadge status={status} />
        </div>
      </header>

      <main>
        {markets.size === 0 ? (
          <p className="p-3 text-sm text-neutral-500">
            {status === "reconnecting"
              ? "Can't reach the server. Retrying…"
              : "Loading markets…"}
          </p>
        ) : (
          <>
            <MarketTable
              rows={rows}
              sort={sort}
              onSort={handleSort}
              pinned={pinned}
              onTogglePin={togglePin}
              alerting={alerting}
            />
            {rows.length === 0 && (
              <p className="p-3 text-sm text-neutral-500">
                No markets match “{query.trim()}”.
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
