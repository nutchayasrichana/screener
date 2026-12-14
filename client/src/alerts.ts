import type { MarketRow } from "@screener/shared";

// Price-move alerts: a coin "alerts" when it has moved at least X% (up or down)
// over the last 5 minutes. Pure functions, so they are easy to test.

export interface AlertSettings {
  /** Minimum 5m move in percent, e.g. 2 means ±2%. 0 turns alerts off. */
  threshold: number;
  /** Play a beep when a coin starts alerting. */
  sound: boolean;
}

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  threshold: 2,
  sound: false,
};

/** After beeping for a coin, stay quiet about that coin for 5 minutes. */
export const ALERT_COOLDOWN_MS = 5 * 60_000;

export function isAlerting(row: MarketRow, threshold: number): boolean {
  return (
    threshold > 0 &&
    row.change5m !== null &&
    Math.abs(row.change5m) >= threshold
  );
}

/** Symbols of every coin that is currently alerting. */
export function alertingSymbols(
  rows: Iterable<MarketRow>,
  threshold: number,
): Set<string> {
  const result = new Set<string>();
  for (const row of rows) {
    if (isAlerting(row, threshold)) result.add(row.symbol);
  }
  return result;
}

/**
 * Coins that should trigger a beep now: they are alerting, they were not
 * alerting last time we checked, and we haven't beeped for them recently.
 */
export function newAlerts(
  previous: ReadonlySet<string>,
  current: ReadonlySet<string>,
  lastBeepAt: ReadonlyMap<string, number>,
  now: number,
): string[] {
  return [...current].filter((symbol) => {
    if (previous.has(symbol)) return false;
    const last = lastBeepAt.get(symbol);
    return last === undefined || now - last >= ALERT_COOLDOWN_MS;
  });
}

/**
 * Reads saved settings from localStorage text. Anything missing or broken
 * falls back to the defaults.
 */
export function parseAlertSettings(text: string | null): AlertSettings {
  if (text === null) return DEFAULT_ALERT_SETTINGS;
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null) {
      return DEFAULT_ALERT_SETTINGS;
    }
    const { threshold, sound } = data as {
      threshold?: unknown;
      sound?: unknown;
    };
    return {
      threshold:
        typeof threshold === "number" &&
        Number.isFinite(threshold) &&
        threshold >= 0
          ? threshold
          : DEFAULT_ALERT_SETTINGS.threshold,
      sound: typeof sound === "boolean" ? sound : DEFAULT_ALERT_SETTINGS.sound,
    };
  } catch {
    return DEFAULT_ALERT_SETTINGS;
  }
}
