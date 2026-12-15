# Perp Screener

A real-time screener for crypto perpetual futures on [Hyperliquid](https://hyperliquid.xyz) and [Binance](https://www.binance.com/en/futures).
It shows every listed coin on one screen, so you can spot momentum, volume spikes and crowded trades as they happen.

This is my first coding project, built to learn how a full-stack TypeScript app works from end to end.

![Screenshot of the screener table](docs/screenshot.png)

## Features

- **Two exchanges:** switch between Hyperliquid (~180 coins) and Binance USDT-M futures (~520 coins) from the dropdown in the header. Your choice is saved in your browser.
- **Live data:** prices and metrics update in place every second, with no page refresh
- **Price flashes:** a price cell briefly turns green when the price goes up and red when it goes down
- **Rolling metrics:** % change over 1m, 5m, 15m and 24h, plus volume over 5m, 15m and 24h, open interest and funding rate
- **Sorting:** click any column header to sort, and click again to flip the order
- **Search:** filter by ticker symbol
- **Pinned favorites:** star a coin to keep it at the top. Pins are kept separately for each exchange and saved in your browser.
- **Connection badge:** shows Live or Reconnecting, and reconnects automatically if the server restarts
- **Price-move alerts:** highlights coins that moved at least X% in 5 minutes (you choose X; default 2%, 0 turns it off). An optional beep plays when a coin starts alerting. Settings are saved in your browser.
- **Sparklines:** a mini chart of each coin's price over the last 15 minutes, green if it is up and red if it is down

### Comparing the two exchanges

The screener shows both exchanges in the same units, so you can compare them directly:

- **Symbols:** Binance's `BTCUSDT` is shown as `BTC`, and `1000PEPEUSDT` as `1000PEPE`.
- **Price:** the mark price on both exchanges.
- **Funding:** shown as a rate **per hour**. Hyperliquid charges funding every hour, but Binance charges every 1, 4 or 8 hours depending on the coin, so Binance rates are divided by their interval. For example, Binance's usual 0.01% every 8 hours is shown as 0.0013% per hour, the same as Hyperliquid's usual rate.
- **Volume and open interest:** in US dollars (USDT on Binance).

## Getting started

You need **Node.js 22** or newer. No API keys or database are needed: all data comes from the exchanges' public APIs.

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
| server | http://localhost:3000 | Gets data from both exchanges and computes the metrics |
| client | http://localhost:5173 | The web page you open in the browser |

Some values take a moment to appear after the server starts. Until then the table shows `–`:

- 1m, 5m and 15m changes, 5m and 15m volume and the sparkline need the last 15 minutes of history. On startup the server downloads it as 1-minute candles, one coin at a time, busiest coins first: about 1 minute for all of Binance, and about 4 minutes for all of Hyperliquid (which allows fewer requests).
- Binance open interest fills in over about 1 minute, because Binance only gives it one coin at a time.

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
Hyperliquid                         Binance
(REST + WebSocket)                  (REST + WebSocket)
        │                                  │
        ▼                                  ▼
server/  (Node + Hono + ws)
  • One "adapter" per exchange turns its data into the same shape
  • On startup: loads every market once over REST, then the last
    16 minutes of 1-minute candles per coin ("backfill")
  • Then: streams prices and trades from each exchange's WebSocket
    (Binance open interest is polled one coin at a time)
  • Keeps a rolling window per coin for the 1m / 5m / 15m metrics
    and the 15m sparkline
  • Serves GET /markets and the /ws WebSocket
        │
        ▼
client/  (React + Vite + Tailwind)
  • Connects to /ws?exchange=... and updates rows in place
  • Sorting, search, pinning and alerts happen in the browser
```

Both exchanges run all the time on the server, so switching in the browser is instant.

### Server API

Pick the exchange with `?exchange=hyperliquid` (the default) or `?exchange=binance`. An unknown exchange is an error.

- `GET /markets?exchange=...` returns every market as a JSON array of `MarketRow`.
- `GET /health` returns `{ "ok": true }`.
- The `/ws?exchange=...` WebSocket sends:
  - `{ "type": "snapshot", "rows": [...] }` once, right after you connect, with every market
  - `{ "type": "update", "rows": [...] }` about once per second, with only the markets that changed

`MarketRow` and the message types are defined in [`shared/src/index.ts`](shared/src/index.ts).

### Adding another exchange

Each exchange is an `ExchangeAdapter` (see [`server/src/exchanges/types.ts`](server/src/exchanges/types.ts)) with three jobs: load a snapshot of every market, stream live changes and trades, and fetch one coin's recent 1-minute candles (for backfill). The rolling metrics, the API and the client work the same for every adapter. To add an exchange, write an adapter, add it to `ADAPTERS` in `server/src/exchanges/index.ts`, and add its id to `ExchangeId` in `shared/` and to `EXCHANGES` in `client/src/exchanges.ts`.

## Project structure

This is an npm workspaces monorepo with three packages:

```
server/   Node backend
  src/exchanges/types.ts        The ExchangeAdapter interface
  src/exchanges/index.ts        List of adapters, ?exchange= parsing
  src/exchanges/hyperliquid/    REST, WebSocket and data conversion for Hyperliquid
  src/exchanges/binance/        The same for Binance, plus the open interest poller
  src/runtime.ts                Starts an adapter and feeds its data into a store
  src/backfill.ts               Loads recent candles on startup, one coin at a time
  src/rolling.ts                Rolling window: 1m/5m/15m change, 5m/15m volume, sparkline
  src/store.ts                  In-memory state for every market of one exchange
  src/app.ts                    GET /markets and /health
  src/live.ts                   Our /ws endpoint for the browser
client/   React frontend
  src/useMarketFeed.ts   Connects to /ws for the chosen exchange (with reconnect)
  src/ExchangePicker.tsx The exchange dropdown
  src/arrange.ts         Sorting, search and pinned-first ordering
  src/MarketTable.tsx    The table
  src/format.ts          Number formatting ($1.24M, +3.42%, ...)
  src/alerts.ts          Alert rules and cooldown
  src/useAlerts.ts       Alert highlighting, beep and saved settings
  src/sound.ts           The alert beep (Web Audio API)
  src/Sparkline.tsx      The mini 15m chart (SVG)
shared/   TypeScript types used by both (MarketRow, ServerMessage, ExchangeId)
```

## Limitations

- All data is kept in memory. After a server restart, the rolling metrics start empty again.
- Coins listed after the server starts appear only after a restart.
- Binance open interest is refreshed about every 4–5 minutes per coin, slower than the other columns, to stay well within Binance's rate limits.
