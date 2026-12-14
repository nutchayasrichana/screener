import { useEffect, useMemo, useRef, useState } from "react";
import {
  type AlertSettings,
  alertingSymbols,
  newAlerts,
  parseAlertSettings,
} from "./alerts.ts";
import type { MarketMap } from "./marketState.ts";
import { playBeep, unlockSound } from "./sound.ts";

const STORAGE_KEY = "screener.alerts";

/**
 * Works out which coins are alerting, beeps when a new one starts
 * (if sound is on), and saves the alert settings in localStorage.
 */
export function useAlerts(markets: MarketMap): {
  settings: AlertSettings;
  setSettings: (settings: AlertSettings) => void;
  alerting: ReadonlySet<string>;
} {
  const [settings, setSettings] = useState<AlertSettings>(() =>
    parseAlertSettings(window.localStorage.getItem(STORAGE_KEY)),
  );

  // Save whenever the settings change.
  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  // If sound was left on last time, browsers still need one click on the
  // page before they allow sound. Unlock it on the first click anywhere.
  useEffect(() => {
    if (!settings.sound) return;
    document.addEventListener("pointerdown", unlockSound, { once: true });
    return () => document.removeEventListener("pointerdown", unlockSound);
  }, [settings.sound]);

  const alerting = useMemo(
    () => alertingSymbols(markets.values(), settings.threshold),
    [markets, settings.threshold],
  );

  // Remembered between renders: the alerting set from last time, and when we
  // last beeped for each coin (for the cooldown).
  const previous = useRef<ReadonlySet<string> | null>(null);
  const lastBeepAt = useRef(new Map<string, number>());

  useEffect(() => {
    if (markets.size === 0) {
      // No data yet, or we just switched exchange: start fresh, so coins that
      // are already moving on the new exchange don't all beep at once.
      previous.current = null;
      return;
    }
    const before = previous.current;
    previous.current = alerting;
    // First data after opening the page: don't beep for coins that were
    // already moving before we arrived.
    if (before === null) return;

    const now = Date.now();
    const fresh = newAlerts(before, alerting, lastBeepAt.current, now);
    if (fresh.length === 0) return;
    for (const symbol of fresh) lastBeepAt.current.set(symbol, now);
    if (settings.sound) playBeep(); // one beep, even if several coins start at once
  }, [alerting, markets.size, settings.sound]);

  return { settings, setSettings, alerting };
}
