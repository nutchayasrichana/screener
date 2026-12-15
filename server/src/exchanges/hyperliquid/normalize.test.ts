import { describe, expect, it } from "vitest";
import { normalizeMarkets, parseCandles } from "./normalize.ts";

// A small fake response shaped like Hyperliquid's real one (numbers as strings).
function ctx(overrides: Record<string, unknown> = {}) {
  return {
    markPx: "100.0",
    prevDayPx: "80.0",
    dayNtlVlm: "5000000.5",
    openInterest: "250.0",
    funding: "0.0000125",
    premium: "0.0001", // extra fields we don't use should be ignored
    ...overrides,
  };
}

describe("normalizeMarkets", () => {
  it("converts a raw row into a MarketRow with numbers", () => {
    const raw = [{ universe: [{ name: "BTC", szDecimals: 5 }] }, [ctx()]];

    expect(normalizeMarkets(raw)).toEqual([
      {
        symbol: "BTC",
        price: 100,
        change24h: 25, // (100 - 80) / 80 * 100
        volume24h: 5000000.5,
        openInterest: 25000, // 250 coins * $100
        funding: 0.0000125,
      },
    ]);
  });

  it("computes negative 24h change", () => {
    const raw = [
      { universe: [{ name: "ETH" }] },
      [ctx({ markPx: "90", prevDayPx: "100" })],
    ];
    expect(normalizeMarkets(raw)[0]?.change24h).toBeCloseTo(-10);
  });

  it("returns 0% change when the previous price is 0", () => {
    const raw = [{ universe: [{ name: "NEW" }] }, [ctx({ prevDayPx: "0" })]];
    expect(normalizeMarkets(raw)[0]?.change24h).toBe(0);
  });

  it("skips delisted coins", () => {
    const raw = [
      { universe: [{ name: "BTC" }, { name: "MATIC", isDelisted: true }] },
      [ctx(), ctx()],
    ];
    expect(normalizeMarkets(raw).map((r) => r.symbol)).toEqual(["BTC"]);
  });

  it("skips rows with missing or broken numbers", () => {
    const raw = [
      {
        universe: [{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }],
      },
      [
        ctx({ markPx: null }),
        ctx({ funding: "abc" }),
        ctx({ dayNtlVlm: "" }),
        ctx(),
      ],
    ];
    expect(normalizeMarkets(raw).map((r) => r.symbol)).toEqual(["D"]);
  });

  it("skips coins that have no matching assetCtx", () => {
    const raw = [{ universe: [{ name: "BTC" }, { name: "ETH" }] }, [ctx()]];
    expect(normalizeMarkets(raw).map((r) => r.symbol)).toEqual(["BTC"]);
  });

  it("throws when the response shape is wrong", () => {
    expect(() => normalizeMarkets(null)).toThrow();
    expect(() => normalizeMarkets({})).toThrow();
    expect(() => normalizeMarkets([{}])).toThrow();
    expect(() => normalizeMarkets([{ universe: "nope" }, []])).toThrow();
  });
});

describe("parseCandles", () => {
  it("reads candles and estimates USD volume from the typical price", () => {
    const candles = parseCandles([
      {
        t: 60_000,
        T: 119_999,
        s: "BTC",
        i: "1m",
        o: "100",
        c: "110",
        h: "120",
        l: "90",
        v: "2",
        n: 5,
      },
      { t: 120_000, o: "x", c: "1", h: "1", l: "1", v: "1" }, // broken: skipped
    ]);
    expect(candles).toEqual([
      {
        start: 60_000,
        open: 100,
        close: 110,
        notional: 2 * ((120 + 90 + 110) / 3),
      },
    ]);
  });

  it("throws if the response is not a list", () => {
    expect(() => parseCandles({ error: "rate limited" })).toThrow();
  });
});
