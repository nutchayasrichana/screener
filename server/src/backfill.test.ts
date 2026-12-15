import { describe, expect, it } from "vitest";
import { backfillOrder } from "./backfill.ts";

describe("backfillOrder", () => {
  it("puts the busiest coins (by 24h volume) first", () => {
    const base = { price: 1, change24h: 0, openInterest: 0, funding: 0 };
    const order = backfillOrder([
      { ...base, symbol: "SMALL", volume24h: 10 },
      { ...base, symbol: "BIG", volume24h: 1000 },
      { ...base, symbol: "MID", volume24h: 100 },
    ]);
    expect(order).toEqual(["BIG", "MID", "SMALL"]);
  });
});
