import { describe, expect, it } from "vitest";
import type { MarketBase } from "./exchanges/types.ts";
import { MINUTE_MS } from "./rolling.ts";
import { MarketStore } from "./store.ts";

function base(symbol: string, price: number): MarketBase {
  return {
    symbol,
    price,
    change24h: 0,
    volume24h: 0,
    openInterest: 0,
    funding: 0,
  };
}

// A fake clock: tests move time forward by changing `time`.
function fakeClock() {
  const clock = { time: 0, now: () => clock.time };
  return clock;
}

describe("MarketStore", () => {
  it("returns loaded rows with null rolling metrics at first", () => {
    const store = new MarketStore(fakeClock().now);
    store.load([base("BTC", 100)]);
    expect(store.getRows()).toEqual([
      {
        ...base("BTC", 100),
        change1m: null,
        change5m: null,
        change15m: null,
        volume5m: null,
        sparkline: [100],
      },
    ]);
  });

  it("computes rolling metrics from live updates and trades", () => {
    const clock = fakeClock();
    const store = new MarketStore(clock.now);
    store.load([base("BTC", 100)]);

    clock.time = 5 * MINUTE_MS;
    store.updateBase(base("BTC", 110));
    store.addTrade({
      symbol: "BTC",
      price: 110,
      size: 2,
      time: clock.time,
      id: 1,
    });

    const [row] = store.getRows();
    expect(row?.price).toBe(110);
    expect(row?.change5m).toBeCloseTo(10);
    expect(row?.change15m).toBeNull();
    expect(row?.volume5m).toBe(220);
  });

  it("takeChangedRows returns only changed coins, then resets", () => {
    const store = new MarketStore(fakeClock().now);
    store.load([base("BTC", 100), base("ETH", 10)]);

    store.updateBase(base("ETH", 11));
    expect(store.takeChangedRows().map((r) => r.symbol)).toEqual(["ETH"]);
    expect(store.takeChangedRows()).toEqual([]);
  });

  it("ignores coins that were not loaded", () => {
    const store = new MarketStore(fakeClock().now);
    store.load([base("BTC", 100)]);
    store.updateBase(base("NEW", 1));
    store.addTrade({ symbol: "NEW", price: 1, size: 1, time: 0, id: 1 });
    expect(store.takeChangedRows()).toEqual([]);
    expect(store.symbols()).toEqual(["BTC"]);
  });
});
