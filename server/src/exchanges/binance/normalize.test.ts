import { describe, expect, it } from "vitest";
import {
  buildSnapshot,
  hourlyFunding,
  parseFundingIntervals,
  parseOpenInterest,
  parseStreamMessage,
  parseSymbols,
  type StreamContext,
} from "./normalize.ts";

// Small fake responses shaped like Binance's real ones.
function symbolInfo(fields: Record<string, unknown>) {
  return {
    symbol: "BTCUSDT",
    baseAsset: "BTC",
    contractType: "PERPETUAL",
    status: "TRADING",
    quoteAsset: "USDT",
    underlyingType: "COIN",
    ...fields,
  };
}

describe("parseSymbols", () => {
  it("keeps only trading USDT perpetuals on crypto coins", () => {
    const info = {
      symbols: [
        symbolInfo({}),
        symbolInfo({ symbol: "1000PEPEUSDT", baseAsset: "1000PEPE" }),
        symbolInfo({
          symbol: "BTCUSDT_261225",
          contractType: "CURRENT_QUARTER",
        }),
        symbolInfo({ symbol: "OLDUSDT", baseAsset: "OLD", status: "SETTLING" }),
        symbolInfo({ symbol: "BTCUSDC", quoteAsset: "USDC" }),
        symbolInfo({
          symbol: "BTCDOMUSDT",
          baseAsset: "BTCDOM",
          underlyingType: "INDEX",
        }),
      ],
    };
    expect(parseSymbols(info)).toEqual([
      { raw: "BTCUSDT", display: "BTC" },
      { raw: "1000PEPEUSDT", display: "1000PEPE" },
    ]);
  });

  it("throws if the response shape is wrong", () => {
    expect(() => parseSymbols({})).toThrow();
  });
});

describe("funding", () => {
  it("reads non-default funding intervals", () => {
    const intervals = parseFundingIntervals([
      { symbol: "BTCUSDT", fundingIntervalHours: 4 },
      { symbol: "BAD", fundingIntervalHours: 0 },
    ]);
    expect([...intervals]).toEqual([["BTCUSDT", 4]]);
  });

  it("converts a funding rate to an hourly rate", () => {
    expect(hourlyFunding(0.0008, 8)).toBeCloseTo(0.0001);
    expect(hourlyFunding(0.0004, 4)).toBeCloseTo(0.0001);
  });
});

describe("buildSnapshot", () => {
  const symbols = [
    { raw: "BTCUSDT", display: "BTC" },
    { raw: "ETHUSDT", display: "ETH" },
    { raw: "NOPRICEUSDT", display: "NOPRICE" },
  ];
  const tickers = [
    {
      symbol: "BTCUSDT",
      priceChangePercent: "-1.50",
      quoteVolume: "5000000.5",
    },
    { symbol: "ETHUSDT", priceChangePercent: "2.00", quoteVolume: "100" },
    { symbol: "NOPRICEUSDT", priceChangePercent: "1", quoteVolume: "1" },
  ];
  const premium = [
    { symbol: "BTCUSDT", markPrice: "47000.0", lastFundingRate: "0.00008" },
    { symbol: "ETHUSDT", markPrice: "1500.0", lastFundingRate: "-0.0004" },
  ];

  it("combines tickers and premium index into MarketBase rows", () => {
    const rows = buildSnapshot(
      symbols,
      tickers,
      premium,
      new Map([["ETHUSDT", 4]]),
    );
    expect(rows).toHaveLength(2); // NOPRICE has no premium entry
    expect(rows[0]).toEqual({
      symbol: "BTC",
      price: 47000,
      change24h: -1.5,
      volume24h: 5000000.5,
      openInterest: null, // filled in later by the OI poller
      funding: 0.00001, // 0.00008 per 8h (default)
    });
    expect(rows[1]?.funding).toBeCloseTo(-0.0001); // -0.0004 per 4h
  });
});

describe("parseStreamMessage", () => {
  const ctx: StreamContext = {
    displayOf: (raw) => ({ BTCUSDT: "BTC" })[raw],
    fundingHoursOf: () => 8,
  };

  it("reads mark price updates", () => {
    const events = parseStreamMessage(
      [
        { e: "markPriceUpdate", s: "BTCUSDT", p: "47100.5", r: "0.00016" },
        { e: "markPriceUpdate", s: "XAUUSDT", p: "3700", r: "0" }, // not shown
      ],
      ctx,
    );
    expect(events).toEqual([
      {
        type: "market",
        symbol: "BTC",
        changes: { price: 47100.5, funding: 0.00002 },
      },
    ]);
  });

  it("reads 24h tickers", () => {
    const events = parseStreamMessage(
      [{ e: "24hrTicker", s: "BTCUSDT", P: "3.25", q: "123.4" }],
      ctx,
    );
    expect(events).toEqual([
      {
        type: "market",
        symbol: "BTC",
        changes: { change24h: 3.25, volume24h: 123.4 },
      },
    ]);
  });

  it("reads aggregated trades", () => {
    const events = parseStreamMessage(
      { e: "aggTrade", s: "BTCUSDT", a: 99, p: "47000", q: "0.5", T: 1000 },
      ctx,
    );
    expect(events).toEqual([
      {
        type: "trades",
        trades: [
          { symbol: "BTC", price: 47000, size: 0.5, time: 1000, id: 99 },
        ],
      },
    ]);
  });

  it("ignores subscription replies and broken messages", () => {
    expect(parseStreamMessage({ result: null, id: 1 }, ctx)).toEqual([]);
    expect(
      parseStreamMessage(
        [{ e: "24hrTicker", s: "BTCUSDT", P: "x", q: "1" }],
        ctx,
      ),
    ).toEqual([]);
    expect(parseStreamMessage("hello", ctx)).toEqual([]);
  });
});

describe("parseOpenInterest", () => {
  it("reads open interest in coins", () => {
    expect(
      parseOpenInterest({ symbol: "BTCUSDT", openInterest: "104972.143" }),
    ).toBe(104972.143);
    expect(parseOpenInterest({ symbol: "BTCUSDT" })).toBeNull();
  });
});
