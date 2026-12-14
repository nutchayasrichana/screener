import type { MarketRow, ServerMessage } from "@screener/shared";

// Pure helpers for live market data. No React and no network here,
// so they are easy to unit test.

/** All markets we know about, looked up by symbol ("BTC" -> row). */
export type MarketMap = ReadonlyMap<string, MarketRow>;

/**
 * Reads one WebSocket message from our server.
 * Returns null if it is not valid JSON or not a message type we know.
 */
export function parseServerMessage(text: string): ServerMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { type, rows } = data as { type?: unknown; rows?: unknown };
  if ((type !== "snapshot" && type !== "update") || !Array.isArray(rows)) {
    return null;
  }
  // The rows come from our own server, which builds them from the shared
  // MarketRow type, so we trust their shape here.
  return { type, rows: rows as MarketRow[] };
}

/**
 * Returns the new market map after a message:
 * - "snapshot" replaces everything (sent when we connect or reconnect)
 * - "update" replaces only the rows it contains
 * It always returns a new Map, so React notices the change.
 */
export function applyMessage(
  current: MarketMap,
  message: ServerMessage,
): MarketMap {
  const next =
    message.type === "snapshot"
      ? new Map<string, MarketRow>()
      : new Map(current);
  for (const row of message.rows) next.set(row.symbol, row);
  return next;
}

export type FlashDirection = "up" | "down";

/** Which way a price moved, or null if it didn't move. */
export function flashDirection(
  previous: number,
  next: number,
): FlashDirection | null {
  if (next > previous) return "up";
  if (next < previous) return "down";
  return null;
}
