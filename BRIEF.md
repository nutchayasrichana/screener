 Project Brief: Hyperliquid Market Screener

  What You're Building

  A real-time crypto perpetual futures screener for Hyperliquid, modeled after Orion Terminal https://screener.orionterminal.com/?exchange=hl.

  Traders use a screener to scan every listed coin on one screen and spot momentum, volume spikes, and crowded trades in real time.

  What the App Shows (Table Columns)

  Each row is one perpetual market (e.g. BTC, ETH, SOL, HYPE):

  • Symbol — ticker name + pin/favorite star
  • Price — live price, briefly flashing green/red on upticks and downticks
  • % Change (1m, 5m, 15m, 24h) — rolling price movement, color-coded green/red
  • Volume (5m, 24h) — USD volume to spot sudden activity
  • Open Interest (OI) — total open positions in USD
  • Funding Rate — current funding rate, color-coded positive/negative

  What the User Can Do

  • Scan live data without refreshing the page (prices and metrics update in place)
  • Sort by any column (e.g. top 5m gainers, highest 24h volume, most extreme funding)
  • Search by ticker symbol
  • Pin favorites to keep specific coins at the top (saved in localStorage)
  • See feed health via a live/reconnecting status badge in the header

  How Data Flows

    Hyperliquid (Public REST + WebSocket)
            │
            ▼
    Node Backend (server/)
      • Fetches market metadata, OI, funding, 24h stats
      • Streams live prices/trades over WebSocket
      • Computes rolling 1m / 5m / 15m stats in memory
      • Exposes GET /markets + WebSocket /ws
            │
            ▼
    React Frontend (client/)
      • Loads initial snapshot from GET /markets
      • Subscribes to /ws for live updates
      • Handles sorting, filtering, pinning, and tick flashes
  ──────
  Stack

  Single TypeScript monorepo with three workspaces (server/, client/, shared/):

  • Backend (server/): Node.js + TypeScript (tsx) + Hono (or Express) + ws
  • Frontend (client/): Vite + React + TypeScript + Tailwind CSS
  • Shared (shared/): Shared TypeScript interfaces (MarketRow, WebSocket message types)
  • Data: Hyperliquid public APIs (no API keys, in-memory state, no database)
  • Quality: Biome (lint + format), Vitest (unit tests), tsc --noEmit (typecheck)
  ──────
  GitHub Setup (Before PR 1)

  1. Enable branch protection on main:
      • Require a Pull Request before merging
      • Require 1 approval
      • Require the CI check to pass
  2. Add a short CLAUDE.md / AGENTS.md at the repo root listing the stack, scripts (typecheck, lint, test), and repo rules ("one task per PR", "no any").
  ──────
  PR Plan (Backend-First)

  PR 1 — Project Scaffold + CI

  • Initialize server/, client/, and shared/ workspaces with TypeScript, Biome, and Vitest.
  • Add .github/workflows/ci.yml to run typecheck, lint, and test on every PR.
  • Done when: main is protected, both apps start locally, and CI passes on the PR.

  PR 2 — Hyperliquid REST Snapshot (GET /markets)

  • Define MarketRow in shared/ (symbol, price, 24h change, 24h volume, OI, funding).
  • Fetch live market data from Hyperliquid's public REST API, normalize it, and serve GET /markets.
  • Add Vitest unit tests for the normalization/parsing logic.
  • Done when: curl localhost:3000/markets returns clean, typed JSON for all Hyperliquid perps and tests pass.

  PR 3 — Live WebSocket + Rolling Metrics (/ws)

  • Connect Node to Hyperliquid's public WebSocket (with reconnect handling).
  • Maintain an in-memory rolling window per coin to calculate 1m, 5m, and 15m % price change and 5m volume.
  • Broadcast updates to connected clients over /ws (throttled, e.g. every 500ms–1s, so clients aren't flooded).
  • Add Vitest unit tests for the rolling-window calculations.
  • Done when: Connecting with wscat shows live normalized updates with rolling metrics.

  PR 4 — Initial Screener Table UI

  • Build the dark-themed React screener table consuming GET /markets and the shared MarketRow type.
  • Format numbers cleanly ($1.24M, 0.0042%, +3.42%) with green/red color coding.
  • Done when: Opening the app shows all live Hyperliquid markets in a readable, aligned table.

  PR 5 — Live Streaming UI

  • Subscribe to /ws in React and update rows in place.
  • Add brief green/red cell flashes on price ticks and a live/reconnecting indicator in the header.
  • Done when: Prices and rolling metrics update smoothly in real time and recover automatically if the backend restarts.

  PR 6 — Sorting, Search & Pinning

  • Click any column header to sort ascending/descending.
  • Add a ticker search bar in the header.
  • Add a star/pin toggle per row that keeps pinned coins at the top and persists in localStorage.
  • Done when: Sorting, searching, and pinning all work together while live WebSocket updates are streaming.

  Optional Stretch PRs (After PR 6)

  • PR 7 — Alerts: Highlight or play a sound when any coin moves >X% in 5m.
  • PR 8 — Row Detail / Sparklines: Mini 15m sparkline column or click-to-open chart panel.
  • PR 9 — Second Exchange: Add a Binance or Bybit adapter behind the same MarketRow contract + exchange switcher dropdown.
  ──────
  Ground Rules (Prompting & Git Habits)

  1. Plan before coding: Ask the AI for a short plan before letting it write code.
  2. Keep PRs small: One branch and one PR per milestone — no unrelated changes.
  3. Own the diff: Write the PR description yourself (what changed + how you verified it) and be ready to explain any line during review.
  4. Green locally first: Run typecheck, lint, and test before pushing for review.
