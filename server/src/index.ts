import type { Server } from "node:http";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { startHyperliquidFeed } from "./hlSocket.ts";
import { fetchMetaAndAssetCtxs } from "./hyperliquid.ts";
import { startLiveServer } from "./live.ts";
import { type MarketBase, normalizeMarkets } from "./normalize.ts";
import { MarketStore } from "./store.ts";

const port = Number(process.env.PORT ?? 3000);
const SNAPSHOT_RETRY_MS = 5_000;

/** Gets the starting list of markets over REST, retrying until it works. */
async function loadSnapshot(): Promise<MarketBase[]> {
  for (;;) {
    try {
      return normalizeMarkets(await fetchMetaAndAssetCtxs());
    } catch (err) {
      console.error("Loading markets failed, retrying in 5s:", err);
      await new Promise((resolve) => setTimeout(resolve, SNAPSHOT_RETRY_MS));
    }
  }
}

// 1. Load every market once over REST.
const store = new MarketStore();
store.load(await loadSnapshot());
console.log(`Loaded ${store.symbols().length} markets`);

// 2. Keep the store updated from Hyperliquid's live WebSocket.
startHyperliquidFeed(store.symbols(), (event) => {
  if (event.type === "assetCtx") {
    store.updateBase(event.base);
  } else {
    for (const trade of event.trades) store.addTrade(trade);
  }
});

// 3. Serve HTTP routes (GET /markets) and our own WebSocket (/ws) on the same port.
const server = serve({ fetch: createApp(store).fetch, port }, (info) => {
  console.log(`Server listening on http://localhost:${info.port}`);
});
startLiveServer(server as Server, store);
