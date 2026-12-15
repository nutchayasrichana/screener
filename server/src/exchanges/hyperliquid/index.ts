// Hyperliquid, wrapped in the common ExchangeAdapter shape.

import type { ExchangeAdapter } from "../types.ts";
import { normalizeMarkets, parseCandles } from "./normalize.ts";
import { fetchCandleSnapshot, fetchMetaAndAssetCtxs } from "./rest.ts";
import { startHyperliquidFeed } from "./socket.ts";

export const hyperliquid: ExchangeAdapter = {
  id: "hyperliquid",
  name: "Hyperliquid",
  loadSnapshot: async () => normalizeMarkets(await fetchMetaAndAssetCtxs()),
  startFeed: startHyperliquidFeed,
  fetchCandles: async (symbol, since) =>
    parseCandles(await fetchCandleSnapshot(symbol, since)),
  // Hyperliquid allows 1200 "weight" per minute, and a candle request costs
  // about 20, so ~50 requests per minute keeps us safely under the limit.
  candleGapMs: 1_200,
};
