// Live connection to Binance's futures market-data WebSocket.
//
// One connection carries everything:
//   - "!markPrice@arr@1s": mark price + funding for every coin, every second
//   - "!ticker@arr":       24h % change + volume for changed coins, every second
//   - "<symbol>@aggTrade": every trade for each coin (for 5m volume)
//
// If the connection drops we reconnect with a growing wait (1s, 2s, 4s ...
// up to 30s). Binance sends its own pings; the ws library answers them for us.

import WebSocket from "ws";

const WS_URL = "wss://fstream.binance.com/market/ws";
/** Binance accepts at most 10 messages per second from us, so subscribe in batches. */
const STREAMS_PER_MESSAGE = 200;
const SUBSCRIBE_GAP_MS = 300;
/** If nothing arrives for this long, assume the connection is dead and reconnect. */
const STALE_AFTER_MS = 60_000;
const CHECK_INTERVAL_MS = 30_000;
const MAX_RECONNECT_DELAY_MS = 30_000;

export function startBinanceStream(
  rawSymbols: readonly string[],
  onMessage: (json: unknown) => void,
): { stop: () => void } {
  const streams = [
    "!markPrice@arr@1s",
    "!ticker@arr",
    ...rawSymbols.map((s) => `${s.toLowerCase()}@aggTrade`),
  ];

  let socket: WebSocket | null = null;
  let failedAttempts = 0;
  let stopped = false;
  let lastMessageAt = 0;
  let checkTimer: NodeJS.Timeout | undefined;
  let reconnectTimer: NodeJS.Timeout | undefined;

  async function subscribeAll(current: WebSocket): Promise<void> {
    for (let i = 0; i < streams.length; i += STREAMS_PER_MESSAGE) {
      if (current.readyState !== WebSocket.OPEN) return;
      current.send(
        JSON.stringify({
          method: "SUBSCRIBE",
          params: streams.slice(i, i + STREAMS_PER_MESSAGE),
          id: i,
        }),
      );
      await new Promise((resolve) => setTimeout(resolve, SUBSCRIBE_GAP_MS));
    }
  }

  function connect(): void {
    const current = new WebSocket(WS_URL);
    socket = current;

    current.on("open", () => {
      console.log(
        `Binance WS connected, subscribing to ${streams.length} streams`,
      );
      failedAttempts = 0;
      lastMessageAt = Date.now();
      void subscribeAll(current);
      checkTimer = setInterval(() => {
        if (Date.now() - lastMessageAt > STALE_AFTER_MS) {
          console.warn("Binance WS went quiet, reconnecting");
          current.terminate(); // triggers "close", which schedules a reconnect
        }
      }, CHECK_INTERVAL_MS);
    });

    current.on("message", (data) => {
      lastMessageAt = Date.now();
      let json: unknown;
      try {
        json = JSON.parse(String(data));
      } catch {
        return; // not JSON: ignore
      }
      onMessage(json);
    });

    // An "error" is always followed by "close", so reconnecting happens there.
    current.on("error", (err) => {
      console.error("Binance WS error:", err.message);
    });

    current.on("close", () => {
      clearInterval(checkTimer);
      if (stopped) return;
      const delay = Math.min(
        1_000 * 2 ** failedAttempts,
        MAX_RECONNECT_DELAY_MS,
      );
      failedAttempts++;
      console.warn(`Binance WS closed, reconnecting in ${delay / 1000}s`);
      reconnectTimer = setTimeout(connect, delay);
    });
  }

  connect();

  return {
    stop() {
      stopped = true;
      clearInterval(checkTimer);
      clearTimeout(reconnectTimer);
      socket?.close();
    },
  };
}
