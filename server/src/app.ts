import { serveStatic } from "@hono/node-server/serve-static";
import type { ExchangeId } from "@screener/shared";
import { Hono } from "hono";
import { parseExchange } from "./exchanges/index.ts";
import type { ExchangeRuntime } from "./runtime.ts";

// The Hono app holds all HTTP routes.
// It is kept separate from index.ts so tests can use it without starting a real server.
//
// `clientDir` is the built web page (client/dist). When it is given, this
// server also serves the page itself, so in production one program on one
// address does everything. In development it is left out: Vite serves the
// page on port 5173 instead.
export function createApp(
  exchanges: ReadonlyMap<ExchangeId, ExchangeRuntime>,
  clientDir?: string,
): Hono {
  const app = new Hono();

  // Simple check that the server is running.
  app.get("/health", (c) => c.json({ ok: true }));

  // Every market of one exchange, read from its in-memory store
  // (kept up to date by the live feed). ?exchange=hyperliquid is the default.
  app.get("/markets", (c) => {
    const id = parseExchange(c.req.query("exchange"));
    const runtime = id ? exchanges.get(id) : undefined;
    if (!runtime) {
      return c.json({ error: "Unknown exchange" }, 400);
    }
    if (!runtime.isReady()) {
      // 503 = "Service Unavailable": try again in a moment.
      return c.json({ error: "Markets are still loading" }, 503);
    }
    return c.json(runtime.store.getRows());
  });

  // Any other path: a file from the built web page, e.g. / -> index.html,
  // /assets/index-abc123.js -> that file.
  if (clientDir) {
    app.use("/*", serveStatic({ root: clientDir }));
  }

  return app;
}
