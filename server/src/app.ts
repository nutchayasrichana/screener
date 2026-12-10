import { Hono } from "hono";
import { fetchMetaAndAssetCtxs } from "./hyperliquid.ts";
import { normalizeMarkets } from "./normalize.ts";

// The Hono app holds all HTTP routes.
// It is kept separate from index.ts so tests can use it without starting a real server.
export const app = new Hono();

// Simple check that the server is running.
app.get("/health", (c) => c.json({ ok: true }));

// Snapshot of every Hyperliquid perp, fetched fresh on each request.
app.get("/markets", async (c) => {
  try {
    const raw = await fetchMetaAndAssetCtxs();
    return c.json(normalizeMarkets(raw));
  } catch (err) {
    console.error("GET /markets failed:", err);
    // 502 = "Bad Gateway": our server is fine, but the upstream (Hyperliquid) failed.
    return c.json({ error: "Failed to load markets from Hyperliquid" }, 502);
  }
});
