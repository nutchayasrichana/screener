import type { MarketRow } from "@screener/shared";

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

/**
 * A MarketRow without the rolling 1m/5m/15m metrics and the sparkline.
 * Hyperliquid gives us these fields directly; the rolling ones are computed in rolling.ts.
 */
export type MarketBase = Omit<
  MarketRow,
  "change1m" | "change5m" | "change15m" | "volume5m" | "sparkline"
>;

type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}

/** Converts a string like "48697.0" to a number. Returns null if it isn't a valid number. */
export function toNumber(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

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
