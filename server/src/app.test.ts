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
