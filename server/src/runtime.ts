// Runs one exchange: loads its markets, keeps them updated from the live feed,
// and holds them in a MarketStore.

import { backfillOrder, runBackfill } from "./backfill.ts";
import type { ExchangeAdapter, MarketBase } from "./exchanges/types.ts";
import { MarketStore } from "./store.ts";

const SNAPSHOT_RETRY_MS = 5_000;

export interface ExchangeRuntime {
  store: MarketStore;
  /** True once the starting markets are loaded. */
  isReady: () => boolean;
  /** Resolves once the starting markets are loaded. */
  ready: Promise<void>;
}

/** Gets the starting list of markets, retrying every 5s until it works. */
async function loadSnapshot(adapter: ExchangeAdapter): Promise<MarketBase[]> {
  for (;;) {
    try {
      return await adapter.loadSnapshot();
    } catch (err) {
      console.error(
        `${adapter.name}: loading markets failed, retrying in 5s:`,
        err,
      );
      await new Promise((resolve) => setTimeout(resolve, SNAPSHOT_RETRY_MS));
    }
  }
}

/**
 * Starts an exchange in the background and returns right away.
 * Each exchange starts on its own, so one being down doesn't block the others.
 */
export function startExchange(adapter: ExchangeAdapter): ExchangeRuntime {
  const store = new MarketStore();
  let loaded = false;

  const ready = loadSnapshot(adapter).then((bases) => {
    store.load(bases);
    loaded = true;
    console.log(`${adapter.name}: loaded ${bases.length} markets`);

    adapter.startFeed(store.symbols(), (event) => {
      if (event.type === "market") {
        store.update(event.symbol, event.changes);
      } else {
        for (const trade of event.trades) store.addTrade(trade);
      }
    });

    // In the background: load the last 16 minutes of candles for every coin,
    // so the rolling columns fill in right away instead of after 15 minutes.
    void runBackfill(adapter, store, backfillOrder(bases));
  });

  return { store, isReady: () => loaded, ready };
}
