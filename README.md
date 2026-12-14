# Hyperliquid Market Screener

A real-time screener for [Hyperliquid](https://hyperliquid.xyz) perpetual futures.
It shows every listed coin on one screen, so you can spot momentum, volume spikes and crowded trades as they happen.

This is my first coding project, built to learn how a full-stack TypeScript app works from end to end.

![Screenshot of the screener table](docs/screenshot.png)

## Features

- **Live data:** prices and metrics update in place every second, with no page refresh
- **Price flashes:** a price cell briefly turns green when the price goes up and red when it goes down
- **Rolling metrics:** % change over 1m, 5m, 15m and 24h, plus volume over 5m and 24h, open interest and funding rate
- **Sorting:** click any column header to sort, and click again to flip the order
- **Search:** filter by ticker symbol
- **Pinned favorites:** star a coin to keep it at the top. Pins are saved in your browser.
- **Connection badge:** shows Live or Reconnecting, and reconnects automatically if the server restarts
- **Price-move alerts:** highlights coins that moved at least X% in 5 minutes (you choose X; default 2%, 0 turns it off). An optional beep plays when a coin starts alerting. Settings are saved in your browser.
- **Sparklines:** a mini chart of each coin's price over the last 15 minutes, green if it is up and red if it is down

## Getting started

You need **Node.js 22** or newer. No API keys or database are needed: all data comes from Hyperliquid's public API.

```bash
git clone https://github.com/nutchayasrichana/screener.git
cd screener
npm install
npm run dev
```

Then open **http://localhost:5173**.

`npm run dev` starts two programs together:

| Program | Address | What it does |
|---|---|---|
| server | http://localhost:3000 | Gets data from Hyperliquid and computes the metrics |
| client | http://localhost:5173 | The web page you open in the browser |

Rolling metrics need some history first. 1m values appear after 1 minute, and 5m and 15m values after 5 and 15 minutes. Until then the table shows `–`. The sparkline fills up over the first 15 minutes.

Browsers only allow sound after you click the page, so the alert beep starts working once you click 🔕 to turn it on (or click anywhere, if it was already on).

## Scripts

Run these from the repo root:

| Command | What it does |
|---|---|
| `npm run dev` | Start the server and the client |
| `npm run typecheck` | Check TypeScript types (`tsc --noEmit`) |
| `npm run lint` | Check code style and common mistakes (Biome) |
| `npm run format` | Auto-fix formatting (Biome) |
| `npm test` | Run unit tests (Vitest) |

CI runs `typecheck`, `lint` and `test` on every pull request.

## How it works

```
Hyperliquid (public REST + WebSocket)
        │
        ▼
server/  (Node + Hono + ws)
  • On startup: loads every market once over REST
  • Then: streams prices and trades from Hyperliquid's WebSocket
  • Keeps a rolling window per coin for the 1m / 5m / 15m metrics
    and the 15m sparkline
  • Serves GET /markets and the /ws WebSocket
        │
        ▼
client/  (React + Vite + Tailwind)
  • Connects to /ws and updates rows in place
  • Sorting, search, pinning and alerts happen in the browser
```

### Server API

- `GET /markets` returns every market as a JSON array of `MarketRow`.
- `GET /health` returns `{ "ok": true }`.
- The `/ws` WebSocket sends:
  - `{ "type": "snapshot", "rows": [...] }` once, right after you connect, with every market
  - `{ "type": "update", "rows": [...] }` about once per second, with only the markets that changed

`MarketRow` and the message types are defined in [`shared/src/index.ts`](shared/src/index.ts).

## Project structure

This is an npm workspaces monorepo with three packages:

```
server/   Node backend
  src/hyperliquid.ts   REST request to Hyperliquid
  src/hlSocket.ts      Hyperliquid WebSocket connection (with reconnect)
  src/normalize.ts     Converts raw Hyperliquid data to clean numbers
  src/rolling.ts       Rolling window: 1m/5m/15m change, 5m volume, sparkline
  src/store.ts         In-memory state for every market
  src/live.ts          Our /ws endpoint for the browser
client/   React frontend
  src/useMarketFeed.ts Connects to /ws (with reconnect)
  src/arrange.ts       Sorting, search and pinned-first ordering
  src/MarketTable.tsx  The table
  src/format.ts        Number formatting ($1.24M, +3.42%, ...)
  src/alerts.ts        Alert rules and cooldown
  src/useAlerts.ts     Alert highlighting, beep and saved settings
  src/sound.ts         The alert beep (Web Audio API)
  src/Sparkline.tsx    The mini 15m chart (SVG)
shared/   TypeScript types used by both (MarketRow, ServerMessage)
```

## Limitations

- All data is kept in memory. After a server restart, the rolling metrics start empty again.
- Coins listed on Hyperliquid after the server starts appear only after a restart.
