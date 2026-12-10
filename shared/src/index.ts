// Shared types used by both server/ and client/.

/** One row of the screener table: one Hyperliquid perpetual market. */
export interface MarketRow {
  /** Ticker name, e.g. "BTC". */
  symbol: string;
  /** Current mark price in USD. */
  price: number;
  /** Price change over the last 24 hours, in percent (e.g. 3.42 means +3.42%). */
  change24h: number;
  /** Traded volume over the last 24 hours, in USD. */
  volume24h: number;
  /** Total open positions, in USD. */
  openInterest: number;
  /** Current hourly funding rate as a fraction (e.g. 0.0000125 = 0.00125%). */
  funding: number;
}
