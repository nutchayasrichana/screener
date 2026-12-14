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

/** ws://localhost:5173/ws in dev; Vite's proxy forwards it to the server. */
function feedUrl(): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
}

export function useMarketFeed(): { markets: MarketMap; status: FeedStatus } {
  const [markets, setMarkets] = useState<MarketMap>(new Map());
  const [status, setStatus] = useState<FeedStatus>("connecting");

  useEffect(() => {
    let socket: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let failedAttempts = 0;
    // Set when the component goes away, so we stop reconnecting.
    let closedByUs = false;

    function connect(): void {
      socket = new WebSocket(feedUrl());

      socket.onopen = () => {
        failedAttempts = 0;
        setStatus("live");
        // The server sends a "snapshot" right after we connect.
      };

      socket.onmessage = (event: MessageEvent) => {
        if (typeof event.data !== "string") return;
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

    // Cleanup: runs when the component is removed from the page.
    return () => {
      closedByUs = true;
      clearTimeout(retryTimer);
      socket?.close();
    };
  }, []);

  return { markets, status };
}
