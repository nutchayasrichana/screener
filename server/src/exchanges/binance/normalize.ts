// Turns Binance USDⓈ-M Futures data into our MarketBase / FeedEvent shapes.
// Pure functions (no network), so they are easy to unit test.
//
// Binance differences from Hyperliquid, handled here:
// - Symbols look like "BTCUSDT"; we show the base asset ("BTC", "1000PEPE").
// - Funding is paid every 1, 4 or 8 hours depending on the coin; we convert
//   it to an hourly rate so it can be compared with Hyperliquid.
// - Numbers arrive as strings, like Hyperliquid.

import { isRecord, toNumber } from "../../parse.ts";
import type { Candle, FeedEvent, MarketBase, Trade } from "../types.ts";

/** Binance's default funding interval, for coins not listed in fundingInfo. */
export const DEFAULT_FUNDING_HOURS = 8;

export interface BinanceSymbol {
  /** Binance's name, e.g. "BTCUSDT". */
  raw: string;
  /** What we show, e.g. "BTC". */
  display: string;
}

/**
 * Picks the markets we show from /fapi/v1/exchangeInfo:
 * perpetual contracts, currently trading, priced in USDT, on a crypto coin
 * (not an index like BTCDOMUSDT).
 */
export function parseSymbols(exchangeInfo: unknown): BinanceSymbol[] {
  if (!isRecord(exchangeInfo) || !Array.isArray(exchangeInfo.symbols)) {
    throw new Error("Unexpected Binance exchangeInfo response");
  }
  const items: unknown[] = exchangeInfo.symbols;
  const result: BinanceSymbol[] = [];
  for (const item of items) {
    if (
      isRecord(item) &&
      typeof item.symbol === "string" &&
      typeof item.baseAsset === "string" &&
      item.contractType === "PERPETUAL" &&
      item.status === "TRADING" &&
      item.quoteAsset === "USDT" &&
      item.underlyingType === "COIN"
    ) {
      result.push({ raw: item.symbol, display: item.baseAsset });
    }
  }
  return result;
}

/**
 * Reads /fapi/v1/fundingInfo: coins whose funding interval is not the default.
 * Returns symbol -> hours, e.g. "BTCUSDT" -> 4.
 */
export function parseFundingIntervals(
  fundingInfo: unknown,
): Map<string, number> {
  const result = new Map<string, number>();
  if (!Array.isArray(fundingInfo)) return result;
  const items: unknown[] = fundingInfo;
  for (const item of items) {
    if (
      isRecord(item) &&
      typeof item.symbol === "string" &&
      typeof item.fundingIntervalHours === "number" &&
      item.fundingIntervalHours > 0
    ) {
      result.set(item.symbol, item.fundingIntervalHours);
    }
  }
  return result;
}

/** A funding rate paid every `intervalHours`, converted to a per-hour rate. */
export function hourlyFunding(rate: number, intervalHours: number): number {
  return rate / intervalHours;
}

/** Turns an array of objects into a map keyed by their "symbol" field. */
function bySymbol(list: unknown): Map<string, Record<string, unknown>> {
  const result = new Map<string, Record<string, unknown>>();
  if (!Array.isArray(list)) return result;
  const items: unknown[] = list;
  for (const item of items) {
    if (isRecord(item) && typeof item.symbol === "string") {
      result.set(item.symbol, item);
    }
  }
  return result;
}

/**
 * Builds the starting market list from three REST responses:
 * - tickers  (/fapi/v1/ticker/24hr):  24h % change and USDT volume
 * - premium  (/fapi/v1/premiumIndex): mark price and current funding rate
 * Open interest is not included (Binance only gives it one coin at a time),
 * so it starts as null and is filled in later.
 */
export function buildSnapshot(
  symbols: readonly BinanceSymbol[],
  tickers: unknown,
  premium: unknown,
  fundingHours: ReadonlyMap<string, number>,
): MarketBase[] {
  const tickerOf = bySymbol(tickers);
  const premiumOf = bySymbol(premium);
  const rows: MarketBase[] = [];

  for (const { raw, display } of symbols) {
    const ticker = tickerOf.get(raw);
    const prem = premiumOf.get(raw);
    if (!ticker || !prem) continue;

    const price = toNumber(prem.markPrice);
    const rate = toNumber(prem.lastFundingRate);
    const change24h = toNumber(ticker.priceChangePercent);
    const volume24h = toNumber(ticker.quoteVolume);
    if (
      price === null ||
      rate === null ||
      change24h === null ||
      volume24h === null
    ) {
      continue;
    }

    rows.push({
      symbol: display,
      price,
      change24h,
      volume24h,
      openInterest: null,
      funding: hourlyFunding(
        rate,
        fundingHours.get(raw) ?? DEFAULT_FUNDING_HOURS,
      ),
    });
  }
  return rows;
}

/** What the stream parser needs to know about our symbols. */
export interface StreamContext {
  /** "BTCUSDT" -> "BTC", or undefined for a coin we don't show. */
  displayOf: (raw: string) => string | undefined;
  /** Funding interval in hours for a Binance symbol. */
  fundingHoursOf: (raw: string) => number;
}

/**
 * Turns one WebSocket message into FeedEvents. Binance sends three kinds:
 * - an array of "markPriceUpdate" (every 1s): mark price + funding rate
 * - an array of "24hrTicker" (every 1s, changed coins only): 24h % + volume
 * - a single "aggTrade": one trade, for 5m volume
 * Anything else (e.g. subscription replies) gives an empty list.
 */
export function parseStreamMessage(
  raw: unknown,
  ctx: StreamContext,
): FeedEvent[] {
  if (Array.isArray(raw)) {
    const items: unknown[] = raw;
    const events: FeedEvent[] = [];
    for (const item of items) {
      const event = parseArrayItem(item, ctx);
      if (event) events.push(event);
    }
    return events;
  }

  if (isRecord(raw) && raw.e === "aggTrade") {
    const trade = parseAggTrade(raw, ctx);
    return trade ? [{ type: "trades", trades: [trade] }] : [];
  }
  return [];
}

function parseArrayItem(item: unknown, ctx: StreamContext): FeedEvent | null {
  if (!isRecord(item) || typeof item.s !== "string") return null;
  const symbol = ctx.displayOf(item.s);
  if (!symbol) return null;

  if (item.e === "markPriceUpdate") {
    const price = toNumber(item.p);
    const rate = toNumber(item.r);
    if (price === null || rate === null) return null;
    return {
      type: "market",
      symbol,
      changes: {
        price,
        funding: hourlyFunding(rate, ctx.fundingHoursOf(item.s)),
      },
    };
  }

  if (item.e === "24hrTicker") {
    const change24h = toNumber(item.P);
    const volume24h = toNumber(item.q);
    if (change24h === null || volume24h === null) return null;
    return { type: "market", symbol, changes: { change24h, volume24h } };
  }
  return null;
}

function parseAggTrade(
  item: Record<string, unknown>,
  ctx: StreamContext,
): Trade | null {
  if (typeof item.s !== "string") return null;
  const symbol = ctx.displayOf(item.s);
  const price = toNumber(item.p);
  const size = toNumber(item.q);
  if (
    !symbol ||
    price === null ||
    size === null ||
    typeof item.T !== "number" ||
    typeof item.a !== "number"
  ) {
    return null;
  }
  return { symbol, price, size, time: item.T, id: item.a };
}

/** Reads /fapi/v1/openInterest: open positions in coins, or null if broken. */
export function parseOpenInterest(raw: unknown): number | null {
  return isRecord(raw) ? toNumber(raw.openInterest) : null;
}

/**
 * Reads /fapi/v1/klines: an array of arrays,
 * [openTime, open, high, low, close, volume, closeTime, quoteVolume, ...].
 * quoteVolume is already in USDT. Broken items are skipped.
 */
export function parseKlines(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) throw new Error("Unexpected Binance klines");
  const items: unknown[] = raw;
  const candles: Candle[] = [];
  for (const item of items) {
    if (!Array.isArray(item)) continue;
    const fields: unknown[] = item;
    const start = fields[0];
    const open = toNumber(fields[1]);
    const close = toNumber(fields[4]);
    const notional = toNumber(fields[7]);
    if (
      typeof start !== "number" ||
      open === null ||
      close === null ||
      notional === null
    ) {
      continue;
    }
    candles.push({ start, open, close, notional });
  }
  return candles;
}
