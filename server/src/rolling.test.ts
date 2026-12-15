import { describe, expect, it } from "vitest";
import { MINUTE_MS, RollingWindow, SPARKLINE_POINTS } from "./rolling.ts";

// Times are plain numbers in milliseconds. 0 = when we started watching.

describe("RollingWindow.changePct", () => {
  it("returns null before enough history exists", () => {
    const w = new RollingWindow(0);
    w.addPrice(0, 100);
    w.addPrice(30_000, 110);
    expect(w.changePct(30_000, MINUTE_MS)).toBeNull();
  });

  it("computes % change from the price one window ago", () => {
    const w = new RollingWindow(0);
    w.addPrice(0, 100);
    w.addPrice(MINUTE_MS, 105);
    expect(w.changePct(MINUTE_MS, MINUTE_MS)).toBeCloseTo(5);
  });

  it("uses the newest price that is at least one window old", () => {
    const w = new RollingWindow(0);
    w.addPrice(0, 100);
    w.addPrice(30_000, 200); // the 1m base at t=90s
    w.addPrice(90_000, 220);
    expect(w.changePct(90_000, MINUTE_MS)).toBeCloseTo(10); // 200 -> 220
  });

  it("computes 1m, 5m and 15m changes separately", () => {
    const w = new RollingWindow(0);
    w.addPrice(0, 100);
    w.addPrice(10 * MINUTE_MS, 50);
    w.addPrice(14 * MINUTE_MS, 80);
    w.addPrice(15 * MINUTE_MS, 120);
    const now = 15 * MINUTE_MS;
    expect(w.changePct(now, MINUTE_MS)).toBeCloseTo(50); // 80 -> 120
    expect(w.changePct(now, 5 * MINUTE_MS)).toBeCloseTo(140); // 50 -> 120
    expect(w.changePct(now, 15 * MINUTE_MS)).toBeCloseTo(20); // 100 -> 120
  });

  it("computes negative changes", () => {
    const w = new RollingWindow(0);
    w.addPrice(0, 100);
    w.addPrice(MINUTE_MS, 90);
    expect(w.changePct(MINUTE_MS, MINUTE_MS)).toBeCloseTo(-10);
  });

  it("still uses the latest price when samples arrive faster than once a second", () => {
    const w = new RollingWindow(0);
    w.addPrice(0, 100);
    w.addPrice(MINUTE_MS, 101);
    w.addPrice(MINUTE_MS + 200, 102); // not stored as a sample, but is the latest price
    expect(w.changePct(MINUTE_MS + 200, MINUTE_MS)).toBeCloseTo(2);
  });

  it("keeps the 15m change working after pruning", () => {
    const w = new RollingWindow(0);
    for (let t = 0; t <= 20 * MINUTE_MS; t += MINUTE_MS) {
      w.addPrice(t, 100 + t / MINUTE_MS); // 100, 101, ... 120
    }
    const now = 20 * MINUTE_MS;
    w.prune(now);
    expect(w.changePct(now, 15 * MINUTE_MS)).toBeCloseTo(
      ((120 - 105) / 105) * 100,
    );
  });
});

describe("RollingWindow.volume", () => {
  it("returns null until we have watched for 5 minutes", () => {
    const w = new RollingWindow(0);
    w.addTrade(1_000, 500, 1);
    expect(w.volume(4 * MINUTE_MS, 5 * MINUTE_MS)).toBeNull();
    expect(w.volume(5 * MINUTE_MS, 5 * MINUTE_MS)).toBe(500);
  });

  it("sums only trades from the last 5 minutes", () => {
    const w = new RollingWindow(0);
    w.addTrade(1 * MINUTE_MS, 100, 1); // too old at t=7m
    w.addTrade(3 * MINUTE_MS, 200, 2);
    w.addTrade(6 * MINUTE_MS, 300, 3);
    expect(w.volume(7 * MINUTE_MS, 5 * MINUTE_MS)).toBe(500);
  });

  it("sums the last 15 minutes, null until watched for 15 minutes", () => {
    const w = new RollingWindow(0);
    w.addTrade(1 * MINUTE_MS, 100, 1); // too old at t=17m
    w.addTrade(3 * MINUTE_MS, 200, 2);
    w.addTrade(16 * MINUTE_MS, 300, 3);
    expect(w.volume(14 * MINUTE_MS, 15 * MINUTE_MS)).toBeNull();
    expect(w.volume(17 * MINUTE_MS, 15 * MINUTE_MS)).toBe(500);
    expect(w.volume(17 * MINUTE_MS, 5 * MINUTE_MS)).toBe(300);
  });

  it("ignores a trade with the same id sent twice", () => {
    const w = new RollingWindow(0);
    expect(w.addTrade(6 * MINUTE_MS, 100, 42)).toBe(true);
    expect(w.addTrade(6 * MINUTE_MS, 100, 42)).toBe(false);
    expect(w.volume(7 * MINUTE_MS, 5 * MINUTE_MS)).toBe(100);
  });

  it("drops old trades when pruned", () => {
    const w = new RollingWindow(0);
    w.addTrade(1 * MINUTE_MS, 100, 1);
    w.addTrade(6 * MINUTE_MS, 200, 2);
    w.prune(17 * MINUTE_MS); // trade 1 is now older than 15 minutes
    expect(w.volume(17 * MINUTE_MS, 15 * MINUTE_MS)).toBe(200);
  });

  it("adds up trades from the same second, even out of order", () => {
    const w = new RollingWindow(0);
    w.addTrade(5_100, 10, 1);
    w.addTrade(7_000, 30, 2);
    w.addTrade(5_900, 20, 3); // arrives late, but belongs to second 5
    w.addTrade(3_000, 40, 4); // arrives late, older than every bucket
    const now = 5 * MINUTE_MS;
    expect(w.volume(now, 5 * MINUTE_MS)).toBe(100);
    // A 5m window ending at 5m+6s starts at 6s, so second 5 is left out...
    expect(w.volume(5 * MINUTE_MS + 6_000, 5 * MINUTE_MS)).toBe(30);
    // ...but a window ending at 5m+4s starts at 4s, so second 5 counts.
    expect(w.volume(5 * MINUTE_MS + 4_000, 5 * MINUTE_MS)).toBe(60);
  });

  it("remembers trade ids for one minute only", () => {
    const w = new RollingWindow(0);
    w.addTrade(10 * MINUTE_MS, 100, 1);
    w.prune(10 * MINUTE_MS + 30_000);
    // Still remembered: the duplicate is ignored.
    expect(w.addTrade(10 * MINUTE_MS, 100, 1)).toBe(false);
    w.prune(12 * MINUTE_MS);
    // Older than one minute: can't be checked any more, so it is ignored too.
    expect(w.addTrade(10 * MINUTE_MS, 100, 1)).toBe(false);
    expect(w.addTrade(10 * MINUTE_MS + 30_000, 100, 9)).toBe(false);
    // Recent trades are still counted.
    expect(w.addTrade(12 * MINUTE_MS - 1_000, 50, 2)).toBe(true);
    expect(w.volume(12 * MINUTE_MS, 5 * MINUTE_MS)).toBe(150);
  });
});

describe("RollingWindow.sparkline", () => {
  it("has one point right after startup", () => {
    const w = new RollingWindow(0);
    w.addPrice(0, 100);
    expect(w.sparkline(0)).toEqual([100]);
  });

  it("returns 30 points, one every 30s, over the last 15 minutes", () => {
    const w = new RollingWindow(0);
    // One price per second for 20 minutes: price = seconds since start.
    for (let t = 0; t <= 20 * MINUTE_MS; t += 1_000) w.addPrice(t, t / 1_000);
    const now = 20 * MINUTE_MS;
    w.prune(now);
    const points = w.sparkline(now);
    expect(points).toHaveLength(SPARKLINE_POINTS);
    expect(points[0]).toBe(330); // 5m30s after start = 15m before now + 30s
    expect(points[1]).toBe(360);
    expect(points.at(-1)).toBe(1200); // the latest price
  });

  it("skips the steps before we started watching", () => {
    const w = new RollingWindow(0);
    w.addPrice(0, 10);
    w.addPrice(MINUTE_MS, 20);
    // 1 minute of history: only the steps at 0s, 30s and 60s have a price.
    expect(w.sparkline(MINUTE_MS)).toEqual([10, 10, 20]);
  });

  it("uses the latest price even if it was not stored as a sample", () => {
    const w = new RollingWindow(0);
    w.addPrice(0, 100);
    w.addPrice(500, 105); // less than 1s later: not stored, but it is the latest
    expect(w.sparkline(500)).toEqual([105]);
  });
});

describe("RollingWindow.addHistory (backfill)", () => {
  const M = MINUTE_MS;

  // Started watching live at minute 16. Candles cover minutes 0-15, each
  // opening at 100 + k and closing at 101 + k, with $600 traded.
  function backfilledWindow(): RollingWindow {
    const w = new RollingWindow(16 * M);
    w.addPrice(16 * M, 120); // the live price at startup
    const candles = [];
    for (let k = 0; k <= 15; k++) {
      candles.push({
        start: k * M,
        open: 100 + k,
        close: 101 + k,
        notional: 600,
      });
    }
    // The minute that was still going when we fetched: overlaps live data.
    candles.push({ start: 16 * M, open: 116, close: 999, notional: 999 });
    w.addHistory(candles, 0, 16 * M + 10_000);
    return w;
  }

  it("fills 1m, 5m and 15m changes right away", () => {
    const w = backfilledWindow();
    const now = 16 * M;
    expect(w.changePct(now, M)).toBeCloseTo(((120 - 115) / 115) * 100);
    expect(w.changePct(now, 5 * M)).toBeCloseTo(((120 - 111) / 111) * 100);
    expect(w.changePct(now, 15 * M)).toBeCloseTo(((120 - 101) / 101) * 100);
  });

  it("fills 5m and 15m volume right away, ignoring the overlapping minute", () => {
    const w = backfilledWindow();
    const now = 16 * M;
    // Each minute is spread over 60 one-second buckets of $10. The first
    // bucket of the window starts exactly at the cutoff, so it is left out.
    expect(w.volume(now, 5 * M)).toBeCloseTo(5 * 600 - 10);
    expect(w.volume(now, 15 * M)).toBeCloseTo(15 * 600 - 10);
  });

  it("without history, volume waits for the whole window", () => {
    const w = new RollingWindow(16 * M);
    expect(w.volume(16 * M, 5 * M)).toBeNull();
  });

  it("fills the sparkline right away", () => {
    expect(backfilledWindow().sparkline(16 * M)).toHaveLength(SPARKLINE_POINTS);
  });

  it("uses only the part of the current minute before live data started", () => {
    // Live from 10m30s. The candle for minute 10 was fetched at 10m40s with
    // $300 traded so far: $7.50 per second, of which 30 seconds came before
    // live data started.
    const w = new RollingWindow(10 * M + 30_000);
    w.addHistory(
      [{ start: 10 * M, open: 1, close: 1, notional: 300 }],
      0,
      10 * M + 40_000,
    );
    expect(w.volume(10 * M + 30_000, 5 * M)).toBeCloseTo(225);
  });

  it("adds history and live trades from the same second together", () => {
    const w = new RollingWindow(10 * M + 500);
    w.addTrade(10 * M + 700, 5, 1);
    // $60 over the whole minute = $0.001 per ms; 500 ms are before live.
    w.addHistory(
      [{ start: 10 * M, open: 1, close: 1, notional: 60 }],
      0,
      11 * M,
    );
    expect(w.volume(10 * M + 900, 1_000)).toBeCloseTo(5.5);
  });

  it("ignores live trades from before we started watching", () => {
    const w = new RollingWindow(10 * M);
    // History covers that time instead (e.g. Hyperliquid re-sends old trades).
    expect(w.addTrade(10 * M - 1, 100, 1)).toBe(false);
    expect(w.addTrade(10 * M, 100, 2)).toBe(true);
  });
});
