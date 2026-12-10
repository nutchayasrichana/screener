import { Hono } from "hono";
import type { MarketStore } from "./store.ts";

// The Hono app holds all HTTP routes.
// It is kept separate from index.ts so tests can use it without starting a real server.
export function createApp(store: MarketStore): Hono {
  const app = new Hono();

  // Simple check that the server is running.
  app.get("/health", (c) => c.json({ ok: true }));

  // Snapshot of every Hyperliquid perp, read from the in-memory store
  // (kept up to date by the live WebSocket feed).
  app.get("/markets", (c) => c.json(store.getRows()));

  return app;
}
