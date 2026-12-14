import type { MarketRow } from "@screener/shared";
import { describe, expect, it } from "vitest";
import {
  applyMessage,
  flashDirection,
  type MarketMap,
  parseServerMessage,
} from "./marketState.ts";

function row(symbol: string, price: number): MarketRow {
  return {
    symbol,
    price,
    change1m: null,
    change5m: null,
    change15m: null,
    change24h: 0,
    volume5m: null,
    volume15m: null,
    volume24h: 0,
    openInterest: 0,
    funding: 0,
    sparkline: [],
  };
}

describe("parseServerMessage", () => {
  it("reads snapshot and update messages", () => {
    const text = JSON.stringify({ type: "update", rows: [row("BTC", 1)] });
    expect(parseServerMessage(text)).toEqual({
      type: "update",
      rows: [row("BTC", 1)],
    });
  });

  it("returns null for anything else", () => {
    expect(parseServerMessage("not json")).toBeNull();
    expect(parseServerMessage("42")).toBeNull();
    expect(parseServerMessage('{"type":"hello","rows":[]}')).toBeNull();
    expect(parseServerMessage('{"type":"update"}')).toBeNull();
  });
});

describe("applyMessage", () => {
  const start: MarketMap = new Map([
    ["BTC", row("BTC", 100)],
    ["ETH", row("ETH", 10)],
  ]);

  it("update changes only the rows it contains", () => {
    const next = applyMessage(start, {
      type: "update",
      rows: [row("ETH", 11)],
    });
    expect(next.get("BTC")?.price).toBe(100);
    expect(next.get("ETH")?.price).toBe(11);
  });

  it("snapshot replaces everything", () => {
    const next = applyMessage(start, {
      type: "snapshot",
      rows: [row("SOL", 5)],
    });
    expect([...next.keys()]).toEqual(["SOL"]);
  });

  it("returns a new map and leaves the old one unchanged", () => {
    const next = applyMessage(start, {
      type: "update",
      rows: [row("BTC", 200)],
    });
    expect(next).not.toBe(start);
    expect(start.get("BTC")?.price).toBe(100);
  });
});

describe("flashDirection", () => {
  it("tells whether the price went up, down or stayed the same", () => {
    expect(flashDirection(100, 101)).toBe("up");
    expect(flashDirection(100, 99)).toBe("down");
    expect(flashDirection(100, 100)).toBeNull();
  });
});
