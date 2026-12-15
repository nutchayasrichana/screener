// The "contract" every exchange adapter must follow.
//
// Each exchange (Hyperliquid, later Binance) has its own API and data shapes.
// An adapter hides those differences: it turns the exchange's data into the
// same MarketBase / Trade objects, so the rest of the server doesn't care
// which exchange the data came from.

import type { ExchangeId, MarketRow } from "@screener/shared";

/**
 * A MarketRow without the rolling 1m/5m/15m metrics and the sparkline.
 * Exchanges give us these fields directly; the rolling ones are computed in rolling.ts.
 */
export type MarketBase = Omit<
  MarketRow,
  "change1m" | "change5m" | "change15m" | "volume5m" | "volume15m" | "sparkline"
>;

/** One trade, used for 5m volume. */
export interface Trade {
  symbol: string;
  price: number;
  size: number;
  /** When the trade happened (ms since 1970). */
  time: number;
  /** The exchange's id for this trade, used to avoid counting it twice. */
  id: number;
}

/**
 * One minute of past trading, used to fill in the rolling window at startup
 * ("backfill"), so the 1m-15m columns don't have to wait 15 minutes.
 */
export interface Candle {
  /** Start of the minute (ms since 1970). */
  start: number;
  /** Price at the start of the minute. */
  open: number;
  /** Price at the end of the minute (or the latest price, for the current minute). */
  close: number;
  /** USD traded during this minute (so far, for the current minute). */
  notional: number;
}

/**
 * Some fields of one market that changed. Only the fields that are present
 * are updated; e.g. Binance sends price and 24h stats in separate messages.
 */
export type MarketChanges = Partial<Omit<MarketBase, "symbol">>;

/** Something useful that arrived from an exchange's live feed. */
export type FeedEvent =
  | { type: "market"; symbol: string; changes: MarketChanges }
  | { type: "trades"; trades: Trade[] };

export interface ExchangeAdapter {
  id: ExchangeId;
  /** Human-readable name for logs, e.g. "Hyperliquid". */
  name: string;
  /** Downloads the starting list of markets once (REST). Throws on failure. */
  loadSnapshot(): Promise<MarketBase[]>;
  /**
   * Connects to the live feed for these symbols and calls `onEvent` for every
   * update. Must reconnect by itself until `stop()` is called.
   */
  startFeed(
    symbols: string[],
    onEvent: (event: FeedEvent) => void,
  ): { stop: () => void };
  /** Downloads one coin's 1-minute candles from `since` until now. Throws on failure. */
  fetchCandles(symbol: string, since: number): Promise<Candle[]>;
  /** How long to wait between fetchCandles calls, to stay under the exchange's rate limit. */
  candleGapMs: number;
}
