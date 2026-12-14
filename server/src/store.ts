// In-memory state for every market: the latest Hyperliquid numbers plus a rolling window.
// No database: if the server restarts, it starts fresh.

import type { MarketRow } from "@screener/shared";
import type { HlTrade } from "./hlSocket.ts";
import type { MarketBase } from "./normalize.ts";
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
  updateBase(base: MarketBase): void {
    const coin = this.coins.get(base.symbol);
    if (!coin) return; // a coin we didn't load at startup: ignore
    coin.base = base;
    coin.window.addPrice(this.now(), base.price);
    this.changed.add(base.symbol);
  }

  addTrade(trade: HlTrade): void {
    const coin = this.coins.get(trade.coin);
    if (!coin) return;
    if (coin.window.addTrade(trade.time, trade.px * trade.sz, trade.tid)) {
      this.changed.add(trade.coin);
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
    volume5m: coin.window.volume5m(now),
    sparkline: coin.window.sparkline(now),
  };
}
