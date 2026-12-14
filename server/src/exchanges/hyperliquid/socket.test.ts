import { describe, expect, it } from "vitest";
import { parseHlMessage } from "./socket.ts";

describe("parseHlMessage", () => {
  it("parses an activeAssetCtx message into a MarketBase", () => {
    const event = parseHlMessage({
      channel: "activeAssetCtx",
      data: {
        coin: "BTC",
        ctx: {
          markPx: "100.0",
          prevDayPx: "80.0",
          dayNtlVlm: "5000",
          openInterest: "2",
          funding: "0.0001",
        },
      },
    });
    expect(event).toEqual({
      type: "market",
      symbol: "BTC",
      changes: {
        price: 100,
        change24h: 25,
        volume24h: 5000,
        openInterest: 200,
        funding: 0.0001,
      },
    });
  });

  it("parses trades and skips broken ones", () => {
    const event = parseHlMessage({
      channel: "trades",
      data: [
        { coin: "ETH", px: "2000.5", sz: "0.1", time: 1000, tid: 7, side: "B" },
        { coin: "ETH", px: "oops", sz: "0.1", time: 1000, tid: 8 },
      ],
    });
    expect(event).toEqual({
      type: "trades",
      trades: [{ symbol: "ETH", price: 2000.5, size: 0.1, time: 1000, id: 7 }],
    });
  });

  it("ignores messages we don't use", () => {
    expect(parseHlMessage({ channel: "pong" })).toBeNull();
    expect(
      parseHlMessage({ channel: "subscriptionResponse", data: {} }),
    ).toBeNull();
    expect(parseHlMessage("hello")).toBeNull();
    expect(parseHlMessage({ channel: "trades", data: [] })).toBeNull();
  });
});
