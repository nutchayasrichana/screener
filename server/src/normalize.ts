import type { MarketRow } from "@screener/shared";

// Turns Hyperliquid's raw "metaAndAssetCtxs" response into clean MarketRow objects.
//
// The raw response is a pair [meta, assetCtxs]:
//   meta.universe[i] -> { name: "BTC", isDelisted?: true, ... }
//   assetCtxs[i]     -> { markPx: "48697.0", prevDayPx: "47571.0", dayNtlVlm: "...",
//                         openInterest: "...", funding: "...", ... }
// The same index i means the same coin. Every number arrives as a string.
//
// This is a "pure" function: no network, same input -> same output.
// That makes it easy to unit test.

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}

/** Converts a string like "48697.0" to a number. Returns null if it isn't a valid number. */
function toNumber(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Builds one MarketRow, or returns null if any number is missing or broken. */
function toMarketRow(symbol: string, ctx: UnknownRecord): MarketRow | null {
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
 * Converts the raw metaAndAssetCtxs response into MarketRows.
 * Skips delisted coins and rows with broken numbers.
 * Throws if the overall shape is wrong (e.g. Hyperliquid changed its API).
 */
export function normalizeMarkets(raw: unknown): MarketRow[] {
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
  const rows: MarketRow[] = [];
  universe.forEach((asset, i) => {
    const ctx: unknown = ctxs[i];
    if (!isRecord(asset) || typeof asset.name !== "string" || !isRecord(ctx))
      return;
    if (asset.isDelisted === true) return;

    const row = toMarketRow(asset.name, ctx);
    if (row) rows.push(row);
  });
  return rows;
}
