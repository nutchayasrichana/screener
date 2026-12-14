import type { ExchangeId } from "@screener/shared";
import { useEffect, useState } from "react";
import { parseExchangeId } from "./exchanges.ts";

// Pinned (favorite) symbols, kept separately for each exchange (some coins
// exist on only one of them), and saved in the browser's localStorage so
// they survive a page refresh or closing the browser.

const STORAGE_KEY = "screener.pinned";

export type PinsByExchange = Partial<Record<ExchangeId, ReadonlySet<string>>>;

const NO_PINS: ReadonlySet<string> = new Set();

function stringsIn(list: unknown[]): Set<string> {
  return new Set(
    list.filter((item): item is string => typeof item === "string"),
  );
}

/**
 * Reads the saved value: { "hyperliquid": ["BTC"], "binance": ["SOL"] }.
 * Older versions saved one plain list (["BTC"]) before there was a second
 * exchange; those pins belong to Hyperliquid.
 * Anything missing or broken becomes "no pins".
 */
export function parsePinned(text: string | null): PinsByExchange {
  if (text === null) return {};
  try {
    const data: unknown = JSON.parse(text);
    if (Array.isArray(data)) return { hyperliquid: stringsIn(data) };
    if (typeof data !== "object" || data === null) return {};

    const result: PinsByExchange = {};
    for (const [key, value] of Object.entries(data)) {
      const id = parseExchangeId(key);
      if (id && Array.isArray(value)) result[id] = stringsIn(value);
    }
    return result;
  } catch {
    return {};
  }
}

/** Turns the pins into JSON text (Sets can't be saved directly, so use arrays). */
export function serializePinned(pins: PinsByExchange): string {
  const plain: Record<string, string[]> = {};
  for (const [id, symbols] of Object.entries(pins)) {
    if (symbols) plain[id] = [...symbols];
  }
  return JSON.stringify(plain);
}

export function usePinned(exchange: ExchangeId): {
  pinned: ReadonlySet<string>;
  togglePin: (symbol: string) => void;
} {
  // The function form runs only once, on the first render.
  const [pins, setPins] = useState<PinsByExchange>(() =>
    parsePinned(window.localStorage.getItem(STORAGE_KEY)),
  );

  // Save whenever any pins change.
  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, serializePinned(pins));
  }, [pins]);

  function togglePin(symbol: string): void {
    setPins((current) => {
      const next = new Set(current[exchange]);
      if (next.has(symbol)) next.delete(symbol);
      else next.add(symbol);
      return { ...current, [exchange]: next };
    });
  }

  return { pinned: pins[exchange] ?? NO_PINS, togglePin };
}
