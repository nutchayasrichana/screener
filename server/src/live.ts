// Our own WebSocket endpoint (/ws) that the React client connects to.
//
// - The client picks an exchange with /ws?exchange=... (default: hyperliquid).
// - When a client connects, it gets a "snapshot" with every market of that
//   exchange (as soon as the exchange has finished loading).
// - Every second, clients get an "update" with only the markets that changed
//   on their exchange. Sending in batches (throttling) means clients get
//   ~1 message per second instead of hundreds.

import type { Server } from "node:http";
import type { ExchangeId, ServerMessage } from "@screener/shared";
import { WebSocket, WebSocketServer } from "ws";
import { parseExchange } from "./exchanges/index.ts";
import type { ExchangeRuntime } from "./runtime.ts";

const BROADCAST_INTERVAL_MS = 1_000;
/** WebSocket close code for "policy violation", used for a bad ?exchange=. */
const CLOSE_BAD_REQUEST = 1008;

function encode(message: ServerMessage): string {
  return JSON.stringify(message);
}

export function startLiveServer(
  server: Server,
  exchanges: ReadonlyMap<ExchangeId, ExchangeRuntime>,
): void {
  const wss = new WebSocketServer({ server, path: "/ws" });
  /** Which exchange each connected client is watching. */
  const clientExchange = new Map<WebSocket, ExchangeId>();

  wss.on("connection", (client, request) => {
    const query = new URL(request.url ?? "", "http://localhost").searchParams;
    const id = parseExchange(query.get("exchange"));
    const runtime = id ? exchanges.get(id) : undefined;
    if (!id || !runtime) {
      client.close(CLOSE_BAD_REQUEST, "Unknown exchange");
      return;
    }

    clientExchange.set(client, id);
    client.on("close", () => clientExchange.delete(client));

    // Wait until the exchange has loaded, then send everything once.
    void runtime.ready.then(() => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(
          encode({ type: "snapshot", rows: runtime.store.getRows() }),
        );
      }
    });
  });

  setInterval(() => {
    for (const [id, runtime] of exchanges) {
      const rows = runtime.store.takeChangedRows();
      if (rows.length === 0) continue;
      const message = encode({ type: "update", rows });
      for (const [client, clientId] of clientExchange) {
        if (clientId === id && client.readyState === WebSocket.OPEN) {
          client.send(message);
        }
      }
    }
  }, BROADCAST_INTERVAL_MS);
}
