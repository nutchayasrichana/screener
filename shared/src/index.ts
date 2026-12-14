// Shared types used by both server/ and client/.

/** One row of the screener table: one Hyperliquid perpetual market. */
export interface MarketRow {
  /** Ticker name, e.g. "BTC". */
  symbol: string;
  /** Current mark price in USD. */
  price: number;
  /**
   * Price change over the last 1, 5 and 15 minutes, in percent.
   * null = the server has not been running long enough to know yet.
   */
  change1m: number | null;
  change5m: number | null;
  change15m: number | null;
  /** Price change over the last 24 hours, in percent (e.g. 3.42 means +3.42%). */
  change24h: number;
  /** Traded volume over the last 5 minutes, in USD. null = not enough data yet. */
  volume5m: number | null;
  /** Traded volume over the last 15 minutes, in USD. null = not enough data yet. */
  volume15m: number | null;
  /** Traded volume over the last 24 hours, in USD. */
  volume24h: number;
  /** Total open positions, in USD. null = not loaded yet (Binance loads it slowly). */
  openInterest: number | null;
  /** Current hourly funding rate as a fraction (e.g. 0.0000125 = 0.00125%). */
  funding: number;
  /**
   * Recent prices for the mini chart, oldest first: one point every 30s over
   * the last 15 minutes (up to 30 points). Shorter right after the server starts.
   */
  sparkline: number[];
}

/**
 * Messages the server sends to clients over the /ws WebSocket.
 * - "snapshot": every market, sent once right after a client connects.
 * - "update": only the markets that changed, sent about once per second.
 */
export type ServerMessage =
  | { type: "snapshot"; rows: MarketRow[] }
  | { type: "update"; rows: MarketRow[] };

/**
 * Exchanges the screener can show. The client picks one with ?exchange=
 * on GET /markets and /ws.
 */
export type ExchangeId = "hyperliquid" | "binance";
