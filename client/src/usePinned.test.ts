import { describe, expect, it } from "vitest";
import { parseExchangeId } from "./exchanges.ts";
import { parsePinned, serializePinned } from "./usePinned.ts";

describe("parsePinned", () => {
  it("reads pins saved per exchange", () => {
    expect(
      parsePinned('{"hyperliquid":["BTC","ETH"],"binance":["SOL"]}'),
    ).toEqual({
      hyperliquid: new Set(["BTC", "ETH"]),
      binance: new Set(["SOL"]),
    });
  });

  it("treats the old single-list format as Hyperliquid pins", () => {
    expect(parsePinned('["BTC","ETH"]')).toEqual({
      hyperliquid: new Set(["BTC", "ETH"]),
    });
  });

  it("ignores unknown exchanges and non-string symbols", () => {
    expect(parsePinned('{"nasdaq":["AAPL"],"binance":["SOL",42]}')).toEqual({
      binance: new Set(["SOL"]),
    });
  });

  it("returns no pins for missing or broken data", () => {
    expect(parsePinned(null)).toEqual({});
    expect(parsePinned("not json")).toEqual({});
    expect(parsePinned("42")).toEqual({});
  });
});

describe("serializePinned", () => {
  it("round-trips through parsePinned", () => {
    const pins = { hyperliquid: new Set(["BTC"]), binance: new Set(["SOL"]) };
    expect(parsePinned(serializePinned(pins))).toEqual(pins);
  });
});

describe("parseExchangeId", () => {
  it("accepts known exchanges only", () => {
    expect(parseExchangeId("binance")).toBe("binance");
    expect(parseExchangeId("nasdaq")).toBeNull();
    expect(parseExchangeId(null)).toBeNull();
  });
});
