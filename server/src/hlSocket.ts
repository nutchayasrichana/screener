// Live connection to Hyperliquid's public WebSocket.
//
// For every coin we subscribe to two feeds:
//   - "activeAssetCtx": price, funding, OI and 24h volume, about once per second
//   - "trades": every trade, used for 5m volume
//
// If the connection drops, we reconnect automatically and wait longer each time
// (1s, 2s, 4s, ... up to 30s) so we don't hammer Hyperliquid while it is down.

import WebSocket from "ws";
import {
  isRecord,
  type MarketBase,
  toMarketBase,
  toNumber,
} from "./normalize.ts";

const WS_URL = "wss://api.hyperliquid.xyz/ws";
/** Hyperliquid closes connections that are quiet for 60s, so we ping every 30s. */
const PING_INTERVAL_MS = 30_000;
/** If nothing arrives for this long, assume the connection is dead and reconnect. */
const STALE_AFTER_MS = 60_000;
const MAX_RECONNECT_DELAY_MS = 30_000;

export interface HlTrade {
  coin: string;
  px: number;
  sz: number;
  time: number;
  tid: number;
}

/** A Hyperliquid message we care about, already checked and converted. */
export type HlEvent =
  | { type: "assetCtx"; base: MarketBase }
  | { type: "trades"; trades: HlTrade[] };

function parseTrade(raw: unknown): HlTrade | null {
  if (!isRecord(raw)) return null;
  const px = toNumber(raw.px);
  const sz = toNumber(raw.sz);
  if (
    typeof raw.coin !== "string" ||
    typeof raw.time !== "number" ||
    typeof raw.tid !== "number" ||
    px === null ||
    sz === null
  ) {
    return null;
  }
  return { coin: raw.coin, px, sz, time: raw.time, tid: raw.tid };
}

/**
 * Turns one parsed JSON message from Hyperliquid into an HlEvent.
 * Returns null for messages we don't use (subscription confirmations, pong, ...)
 * or that have a broken shape.
 */
export function parseHlMessage(raw: unknown): HlEvent | null {
  if (!isRecord(raw)) return null;

  if (raw.channel === "activeAssetCtx") {
    const data = raw.data;
    if (!isRecord(data) || typeof data.coin !== "string") return null;
    const base = toMarketBase(data.coin, data.ctx);
    return base ? { type: "assetCtx", base } : null;
  }

  if (raw.channel === "trades" && Array.isArray(raw.data)) {
    const items: unknown[] = raw.data;
    const trades = items
      .map(parseTrade)
      .filter((t): t is HlTrade => t !== null);
    return trades.length > 0 ? { type: "trades", trades } : null;
  }

  return null;
}

/**
 * Connects to Hyperliquid and calls `onEvent` for every useful message.
 * Keeps reconnecting until `stop()` is called.
 */
export function startHyperliquidFeed(
  coins: string[],
  onEvent: (event: HlEvent) => void,
): { stop: () => void } {
  let socket: WebSocket | null = null;
  let failedAttempts = 0;
  let stopped = false;
  let lastMessageAt = 0;
  let pingTimer: NodeJS.Timeout | undefined;
  let reconnectTimer: NodeJS.Timeout | undefined;

  function send(message: object): void {
    socket?.send(JSON.stringify(message));
  }

  function connect(): void {
    socket = new WebSocket(WS_URL);

    socket.on("open", () => {
      console.log(
        `Hyperliquid WS connected, subscribing to ${coins.length} coins`,
      );
      failedAttempts = 0;
      lastMessageAt = Date.now();
      for (const coin of coins) {
        send({
          method: "subscribe",
          subscription: { type: "activeAssetCtx", coin },
        });
        send({ method: "subscribe", subscription: { type: "trades", coin } });
      }
      pingTimer = setInterval(() => {
        if (Date.now() - lastMessageAt > STALE_AFTER_MS) {
          console.warn("Hyperliquid WS went quiet, reconnecting");
          socket?.terminate(); // triggers "close", which schedules a reconnect
          return;
        }
        send({ method: "ping" });
      }, PING_INTERVAL_MS);
    });

    socket.on("message", (data) => {
      lastMessageAt = Date.now();
      let json: unknown;
      try {
        json = JSON.parse(String(data));
      } catch {
        return; // not JSON: ignore
      }
      const event = parseHlMessage(json);
      if (event) onEvent(event);
    });

    // An "error" is always followed by "close", so reconnecting happens there.
    socket.on("error", (err) => {
      console.error("Hyperliquid WS error:", err.message);
    });

    socket.on("close", () => {
      clearInterval(pingTimer);
      if (stopped) return;
      const delay = Math.min(
        1_000 * 2 ** failedAttempts,
        MAX_RECONNECT_DELAY_MS,
      );
      failedAttempts++;
      console.warn(`Hyperliquid WS closed, reconnecting in ${delay / 1000}s`);
      reconnectTimer = setTimeout(connect, delay);
    });
  }

  connect();

  return {
    stop() {
      stopped = true;
      clearInterval(pingTimer);
      clearTimeout(reconnectTimer);
      socket?.close();
    },
  };
}
