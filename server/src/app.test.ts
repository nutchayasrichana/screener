import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExchangeId } from "@screener/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import type { ExchangeRuntime } from "./runtime.ts";
import { MarketStore } from "./store.ts";

// A fake exchange runtime with one market, so we can test routes
// without connecting to a real exchange.
function fakeRuntime(ready: boolean): ExchangeRuntime {
  const store = new MarketStore(() => 0);
  store.load([
    {
      symbol: "BTC",
      price: 100,
      change24h: 0,
      volume24h: 0,
      openInterest: 0,
      funding: 0,
    },
  ]);
  return { store, isReady: () => ready, ready: Promise.resolve() };
}

function appWith(ready: boolean) {
  return createApp(
    new Map<ExchangeId, ExchangeRuntime>([["hyperliquid", fakeRuntime(ready)]]),
  );
}

describe("GET /markets", () => {
  it("returns the default exchange's markets", async () => {
    const res = await appWith(true).request("/markets");
    expect(res.status).toBe(200);
    const rows: unknown = await res.json();
    expect(rows).toMatchObject([{ symbol: "BTC", price: 100 }]);
  });

  it("accepts ?exchange=hyperliquid", async () => {
    const res = await appWith(true).request("/markets?exchange=hyperliquid");
    expect(res.status).toBe(200);
  });

  it("returns 400 for an unknown exchange", async () => {
    const res = await appWith(true).request("/markets?exchange=nasdaq");
    expect(res.status).toBe(400);
  });

  it("returns 503 while the exchange is still loading", async () => {
    const res = await appWith(false).request("/markets");
    expect(res.status).toBe(503);
  });
});

describe("serving the built web page", () => {
  it("serves files from clientDir when it is given", async () => {
    const dir = mkdtempSync(join(tmpdir(), "screener-client-"));
    writeFileSync(join(dir, "index.html"), "<h1>Perp Screener</h1>");
    const app = createApp(new Map(), dir);

    const page = await app.request("/");
    expect(page.status).toBe(200);
    expect(await page.text()).toBe("<h1>Perp Screener</h1>");
    // API routes still work.
    expect((await app.request("/health")).status).toBe(200);
    rmSync(dir, { recursive: true });
  });

  it("serves no page without clientDir (development)", async () => {
    const app = createApp(new Map());
    expect((await app.request("/")).status).toBe(404);
  });
});
