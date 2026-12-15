import { isRecord, toNumber } from "../../parse.ts";
import type { Candle, MarketBase } from "../types.ts";

// Turns Hyperliquid's raw data into clean MarketBase objects.
//
// The raw response is a pair [meta, assetCtxs]:
//   meta.universe[i] -> { name: "BTC", isDelisted?: true, ... }
//   assetCtxs[i]     -> { markPx: "48697.0", prevDayPx: "47571.0", dayNtlVlm: "...",
//                         openInterest: "...", funding: "...", ... }
// The same index i means the same coin. Every number arrives as a string.
// The WebSocket "activeAssetCtx" feed sends the same ctx shape for one coin at a time.
//
// This is a "pure" function: no network, same input -> same output.
// That makes it easy to unit test.

/** Builds one MarketBase from a coin's ctx, or returns null if any number is missing or broken. */
export function toMarketBase(symbol: string, ctx: unknown): MarketBase | null {
  if (!isRecord(ctx)) return null;
  const price = toNumber(ctx.markPx);
  const prevDayPx = toNumber(ctx.prevDayPx);
  const volume24h = toNumber(ctx.dayNtlVlm);
  const oiCoins = toNumber(ctx.openInterest);
  const funding = toNumber(ctx.funding);

  if (
    price === null ||
    prevDayPx === null ||
    volume24h === null ||
    oiCoins === null ||
    funding === null
  ) {
    return null;
  }

  return {
    symbol,
    price,
    // Avoid dividing by zero for brand-new coins with no previous price.
    change24h: prevDayPx > 0 ? ((price - prevDayPx) / prevDayPx) * 100 : 0,
    volume24h,
    // Hyperliquid gives open interest in coins; multiply by price to get USD.
    openInterest: oiCoins * price,
    funding,
  };
}

/**
 * Converts the raw metaAndAssetCtxs response into MarketBase rows.
 * Skips delisted coins and rows with broken numbers.
 * Throws if the overall shape is wrong (e.g. Hyperliquid changed its API).
 */
export function normalizeMarkets(raw: unknown): MarketBase[] {
  if (!Array.isArray(raw) || raw.length < 2) {
    throw new Error(
      "Unexpected Hyperliquid response: expected [meta, assetCtxs]",
    );
  }
  const [meta, ctxs]: unknown[] = raw;
  if (
    !isRecord(meta) ||
    !Array.isArray(meta.universe) ||
    !Array.isArray(ctxs)
  ) {
    throw new Error(
      "Unexpected Hyperliquid response: missing universe or assetCtxs",
    );
  }

  const universe: unknown[] = meta.universe;
  const rows: MarketBase[] = [];
  universe.forEach((asset, i) => {
    const ctx: unknown = ctxs[i];
    if (!isRecord(asset) || typeof asset.name !== "string") return;
    if (asset.isDelisted === true) return;

    const row = toMarketBase(asset.name, ctx);
    if (row) rows.push(row);
  });
  return rows;
}

/**
 * Reads a candleSnapshot response: [{ t, o, c, h, l, v, ... }, ...].
 * Hyperliquid gives volume in coins (v), so we estimate USD as
 * v x the minute's "typical price" (high + low + close) / 3.
 * Broken items are skipped.
 */
export function parseCandles(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) throw new Error("Unexpected Hyperliquid candles");
  const items: unknown[] = raw;
  const candles: Candle[] = [];
  for (const item of items) {
    if (!isRecord(item) || typeof item.t !== "number") continue;
    const open = toNumber(item.o);
    const close = toNumber(item.c);
    const high = toNumber(item.h);
    const low = toNumber(item.l);
    const size = toNumber(item.v);
    if (
      open === null ||
      close === null ||
      high === null ||
      low === null ||
      size === null
    ) {
      continue;
    }
    candles.push({
      start: item.t,
      open,
      close,
      notional: (size * (high + low + close)) / 3,
    });
  }
  return candles;
}
