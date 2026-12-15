// "Backfill": right after startup, download the last few minutes of 1-minute
// candles for every coin, so the 1m/5m/15m columns, the volumes and the
// sparkline have values right away instead of after 15 minutes.
//
// Exchanges only give candles for one coin per request, and limit how many
// requests we may send, so we go through the coins one at a time with a
// pause between requests (the adapter says how long). The busiest coins
// (by 24h volume) go first, because people look at those most.

import type { ExchangeAdapter, MarketBase } from "./exchanges/types.ts";
import { MINUTE_MS } from "./rolling.ts";
import type { MarketStore } from "./store.ts";

/** How far back to load: a bit more than 15 minutes, for the 15m change. */
export const BACKFILL_MS = 16 * MINUTE_MS;
const MAX_ATTEMPTS = 3;
const RETRY_PAUSE_MS = 10_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Coin symbols ordered by 24h volume, busiest first. */
export function backfillOrder(bases: readonly MarketBase[]): string[] {
  return [...bases]
    .sort((a, b) => b.volume24h - a.volume24h)
    .map((base) => base.symbol);
}

export async function runBackfill(
  adapter: ExchangeAdapter,
  store: MarketStore,
  symbols: readonly string[],
): Promise<void> {
  const startedAt = Date.now();
  let failed = 0;

  for (const symbol of symbols) {
    for (let attempt = 1; ; attempt++) {
      const since = Date.now() - BACKFILL_MS;
      try {
        const candles = await adapter.fetchCandles(symbol, since);
        store.addHistory(symbol, candles, since);
        break;
      } catch (err) {
        if (attempt >= MAX_ATTEMPTS) {
          // Give up on this coin: it fills in from live data within 15 minutes.
          failed++;
          console.warn(`${adapter.name}: backfill for ${symbol} failed:`, err);
          break;
        }
        await sleep(RETRY_PAUSE_MS); // maybe rate limited: wait, then retry
      }
    }
    await sleep(adapter.candleGapMs);
  }

  const seconds = Math.round((Date.now() - startedAt) / 1000);
  console.log(
    `${adapter.name}: backfilled ${symbols.length - failed} of ${symbols.length} markets in ${seconds}s`,
  );
}
