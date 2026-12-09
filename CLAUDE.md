# Hyperliquid Market Screener

Real-time screener for Hyperliquid perpetual futures. See BRIEF.md.

## Stack
- npm workspaces monorepo: server/, client/, shared/
- server: Node 22 + TypeScript (tsx) + Hono + ws
- client: Vite + React + TypeScript + Tailwind CSS v4
- shared: TypeScript types (MarketRow, WebSocket messages)
- Data: Hyperliquid public REST + WebSocket. No API keys, no database.

## Scripts (run from repo root)
- npm run dev        start server + client
- npm run typecheck  tsc --noEmit
- npm run lint       biome check
- npm run test       vitest

## Rules
- One task per PR. Never commit directly to main.
- No `any`. Use proper types or `unknown`.
- Shared types live in shared/ only.
- Run typecheck, lint and test locally before pushing.
- Explain new code in plain language. The author is learning.
