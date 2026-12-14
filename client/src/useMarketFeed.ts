import type { ExchangeId } from "@screener/shared";
import { useEffect, useState } from "react";
import {
  applyMessage,
  type MarketMap,
  parseServerMessage,
} from "./marketState.ts";

// A React "hook" that keeps a live connection to our server's /ws endpoint.
// Any component that calls useMarketFeed() gets the latest markets and the
// connection status, and re-renders whenever they change.

export type FeedStatus = "connecting" | "live" | "reconnecting";

/** Wait at most 10s between reconnect attempts. */
const MAX_RETRY_DELAY_MS = 10_000;

/** ws://localhost:5173/ws?exchange=... in dev; Vite's proxy forwards it to the server. */
function feedUrl(exchange: ExchangeId): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws?exchange=${exchange}`;
}

export function useMarketFeed(exchange: ExchangeId): {
  markets: MarketMap;
  status: FeedStatus;
} {
  const [markets, setMarkets] = useState<MarketMap>(new Map());
  const [status, setStatus] = useState<FeedStatus>("connecting");

  // Runs on first render and again whenever the exchange changes.
  useEffect(() => {
    // A new exchange: clear the old one's markets while the new snapshot loads.
    setMarkets(new Map());
    setStatus("connecting");

    let socket: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let failedAttempts = 0;
    // Set when the component goes away or the exchange changes,
    // so this connection stops reconnecting.
    let closedByUs = false;

    function connect(): void {
      socket = new WebSocket(feedUrl(exchange));

      socket.onopen = () => {
        failedAttempts = 0;
        setStatus("live");
        // The server sends a "snapshot" right after we connect.
      };

      socket.onmessage = (event: MessageEvent) => {
        // Ignore late messages from a connection we already closed.
        if (closedByUs || typeof event.data !== "string") return;
        const message = parseServerMessage(event.data);
        if (message) setMarkets((current) => applyMessage(current, message));
      };

      // Called when the connection fails or drops (e.g. the server restarted).
      // Try again after 1s, 2s, 4s, 8s, then every 10s.
      socket.onclose = () => {
        if (closedByUs) return;
        setStatus("reconnecting");
        const delay = Math.min(1_000 * 2 ** failedAttempts, MAX_RETRY_DELAY_MS);
        failedAttempts++;
        retryTimer = setTimeout(connect, delay);
      };
    }

    connect();

    // Cleanup: runs when the component is removed from the page, or before
    // this effect runs again for a different exchange.
    return () => {
      closedByUs = true;
      clearTimeout(retryTimer);
      socket?.close();
    };
  }, [exchange]);

  return { markets, status };
}
