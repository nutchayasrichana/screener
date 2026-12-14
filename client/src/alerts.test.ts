import type { MarketRow } from "@screener/shared";
import { describe, expect, it } from "vitest";
import {
  ALERT_COOLDOWN_MS,
  alertingSymbols,
  DEFAULT_ALERT_SETTINGS,
  isAlerting,
  newAlerts,
  parseAlertSettings,
} from "./alerts.ts";

function row(symbol: string, change5m: number | null): MarketRow {
  return {
    symbol,
    price: 1,
    change1m: null,
    change5m,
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

describe("isAlerting", () => {
  it("alerts on big moves in either direction", () => {
    expect(isAlerting(row("A", 2.5), 2)).toBe(true);
    expect(isAlerting(row("A", -3), 2)).toBe(true);
    expect(isAlerting(row("A", 2), 2)).toBe(true); // exactly the threshold counts
  });

  it("does not alert on small moves, unknown values, or when turned off", () => {
    expect(isAlerting(row("A", 1.9), 2)).toBe(false);
    expect(isAlerting(row("A", null), 2)).toBe(false);
    expect(isAlerting(row("A", 50), 0)).toBe(false);
  });
});

describe("alertingSymbols", () => {
  it("returns the symbols of alerting coins", () => {
    const rows = [row("BTC", 0.5), row("ETH", -4), row("SOL", 3)];
    expect(alertingSymbols(rows, 2)).toEqual(new Set(["ETH", "SOL"]));
  });
});

describe("newAlerts", () => {
  const none = new Map<string, number>();

  it("returns coins that just started alerting", () => {
    const previous = new Set(["ETH"]);
    const current = new Set(["ETH", "SOL"]);
    expect(newAlerts(previous, current, none, 0)).toEqual(["SOL"]);
  });

  it("stays quiet during the cooldown, then alerts again", () => {
    const lastBeepAt = new Map([["SOL", 1_000]]);
    const current = new Set(["SOL"]);
    expect(newAlerts(new Set(), current, lastBeepAt, 1_000 + 60_000)).toEqual(
      [],
    );
    expect(
      newAlerts(new Set(), current, lastBeepAt, 1_000 + ALERT_COOLDOWN_MS),
    ).toEqual(["SOL"]);
  });
});

describe("parseAlertSettings", () => {
  it("reads saved settings", () => {
    expect(parseAlertSettings('{"threshold":5,"sound":true}')).toEqual({
      threshold: 5,
      sound: true,
    });
  });

  it("falls back to defaults for missing or broken values", () => {
    expect(parseAlertSettings(null)).toEqual(DEFAULT_ALERT_SETTINGS);
    expect(parseAlertSettings("oops")).toEqual(DEFAULT_ALERT_SETTINGS);
    expect(parseAlertSettings('{"threshold":-1,"sound":"yes"}')).toEqual(
      DEFAULT_ALERT_SETTINGS,
    );
    expect(parseAlertSettings('{"sound":true}')).toEqual({
      threshold: DEFAULT_ALERT_SETTINGS.threshold,
      sound: true,
    });
  });
});
