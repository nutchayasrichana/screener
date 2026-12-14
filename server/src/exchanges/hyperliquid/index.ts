// Hyperliquid, wrapped in the common ExchangeAdapter shape.

import type { ExchangeAdapter } from "../types.ts";
import { normalizeMarkets } from "./normalize.ts";
import { fetchMetaAndAssetCtxs } from "./rest.ts";
import { startHyperliquidFeed } from "./socket.ts";

export const hyperliquid: ExchangeAdapter = {
  id: "hyperliquid",
  name: "Hyperliquid",
  loadSnapshot: async () => normalizeMarkets(await fetchMetaAndAssetCtxs()),
  startFeed: startHyperliquidFeed,
};
