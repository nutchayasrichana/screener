import { describe, expect, it } from "vitest";
import { DEFAULT_EXCHANGE, parseExchange } from "./index.ts";

describe("parseExchange", () => {
  it("uses the default when no exchange is given", () => {
    expect(parseExchange(undefined)).toBe(DEFAULT_EXCHANGE);
    expect(parseExchange(null)).toBe(DEFAULT_EXCHANGE);
    expect(parseExchange("")).toBe(DEFAULT_EXCHANGE);
  });

  it("accepts a known exchange", () => {
    expect(parseExchange("hyperliquid")).toBe("hyperliquid");
    expect(parseExchange("binance")).toBe("binance");
  });

  it("rejects an unknown exchange", () => {
    expect(parseExchange("nasdaq")).toBeNull();
  });
});
