// In-memory state for every market: the latest Hyperliquid numbers plus a rolling window.
// No database: if the server restarts, it starts fresh.

import type { MarketRow } from "@screener/shared";
import type {
  Candle,
  MarketBase,
  MarketChanges,
  Trade,
} from "./exchanges/types.ts";
import { MINUTE_MS, RollingWindow } from "./rolling.ts";

interface CoinState {
  base: MarketBase;
  window: RollingWindow;
}

export class MarketStore {
  private coins = new Map<string, CoinState>();
  /** Symbols that changed since the last takeChangedRows() call. */
  private changed = new Set<string>();

  /** @param now returns the current time; tests can pass a fake clock. */
  constructor(private readonly now: () => number = Date.now) {}

  /** Loads the starting list of markets (from the REST snapshot). */
  load(bases: MarketBase[]): void {
    const now = this.now();
    for (const base of bases) {
      const window = new RollingWindow(now);
      window.addPrice(now, base.price);
      this.coins.set(base.symbol, { base, window });
    }
  }

  symbols(): string[] {
    return [...this.coins.keys()];
  }

  /** Applies fresh numbers for one coin from the live feed. */
  update(symbol: string, changes: MarketChanges): void {
    const coin = this.coins.get(symbol);
    if (!coin) return; // a coin we didn't load at startup: ignore
    // Keep the old values for fields that didn't change.
    coin.base = { ...coin.base, ...changes };
    if (changes.price !== undefined) {
      coin.window.addPrice(this.now(), changes.price);
    }
    this.changed.add(symbol);
  }

  /**
   * Adds one coin's past candles (backfill), so its rolling metrics and
   * sparkline have values right away instead of after 15 minutes.
   */
  addHistory(symbol: string, candles: readonly Candle[], since: number): void {
    const coin = this.coins.get(symbol);
    if (!coin) return;
    coin.window.addHistory(candles, since, this.now());
    this.changed.add(symbol);
  }

  addTrade(trade: Trade): void {
    const coin = this.coins.get(trade.symbol);
    if (!coin) return;
    if (coin.window.addTrade(trade.time, trade.price * trade.size, trade.id)) {
      this.changed.add(trade.symbol);
    }
  }

  /** Every market, with rolling metrics computed for right now. */
  getRows(): MarketRow[] {
    const now = this.now();
    return [...this.coins.values()].map((coin) => toRow(coin, now));
  }

  /** Only the markets that changed since the last call, then resets the list. */
  takeChangedRows(): MarketRow[] {
    const now = this.now();
    const rows: MarketRow[] = [];
    for (const symbol of this.changed) {
      const coin = this.coins.get(symbol);
      if (coin) rows.push(toRow(coin, now));
    }
    this.changed.clear();
    return rows;
  }
}

function toRow(coin: CoinState, now: number): MarketRow {
  coin.window.prune(now);
  return {
    ...coin.base,
    change1m: coin.window.changePct(now, MINUTE_MS),
    change5m: coin.window.changePct(now, 5 * MINUTE_MS),
    change15m: coin.window.changePct(now, 15 * MINUTE_MS),
    volume5m: coin.window.volume(now, 5 * MINUTE_MS),
    volume15m: coin.window.volume(now, 15 * MINUTE_MS),
    sparkline: coin.window.sparkline(now),
  };
}
