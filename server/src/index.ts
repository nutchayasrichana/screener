import type { Server } from "node:http";
import { serve } from "@hono/node-server";
import type { ExchangeId } from "@screener/shared";
import { createApp } from "./app.ts";
import { ADAPTERS } from "./exchanges/index.ts";
import { startLiveServer } from "./live.ts";
import { type ExchangeRuntime, startExchange } from "./runtime.ts";

const port = Number(process.env.PORT ?? 3000);

// 1. Start every exchange in the background: each one loads its markets over
//    REST, then keeps them updated from its live WebSocket feed.
const exchanges = new Map<ExchangeId, ExchangeRuntime>();
for (const adapter of ADAPTERS) {
  exchanges.set(adapter.id, startExchange(adapter));
}

// 2. Serve HTTP routes (GET /markets) and our own WebSocket (/ws) on the same port.
//    This starts right away; requests for an exchange that is still loading
//    get a 503 (HTTP) or wait for the snapshot (WebSocket).
const server = serve({ fetch: createApp(exchanges).fetch, port }, (info) => {
  console.log(`Server listening on http://localhost:${info.port}`);
});
startLiveServer(server as Server, exchanges);
