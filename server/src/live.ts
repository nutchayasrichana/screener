// Our own WebSocket endpoint (/ws) that the React client connects to.
//
// - When a client connects, it gets a "snapshot" with every market.
// - Every second, all clients get an "update" with only the markets that changed.
//   Sending in batches (throttling) means clients get ~1 message per second
//   instead of hundreds.

import type { Server } from "node:http";
import type { ServerMessage } from "@screener/shared";
import { WebSocket, WebSocketServer } from "ws";
import type { MarketStore } from "./store.ts";

const BROADCAST_INTERVAL_MS = 1_000;

function encode(message: ServerMessage): string {
  return JSON.stringify(message);
}

export function startLiveServer(server: Server, store: MarketStore): void {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (client) => {
    client.send(encode({ type: "snapshot", rows: store.getRows() }));
  });

  setInterval(() => {
    const rows = store.takeChangedRows();
    if (rows.length === 0 || wss.clients.size === 0) return;
    const message = encode({ type: "update", rows });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(message);
    }
  }, BROADCAST_INTERVAL_MS);
}
