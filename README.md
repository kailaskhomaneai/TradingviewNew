# TradingviewNew

Personal-use charting workspace for Indian NSE/BSE equities.

## Current status

- Phase 0 scaffold is being built on `feat/phase-0-scaffold`.
- Next.js App Router + strict TypeScript + Tailwind CSS.
- Supabase browser/server client helpers (credentials are not committed).
- Deterministic mock market-data provider and Vitest tests.
- Daily-only MVP is the target for Phase 1: `1D`, `1W`, `1M`.
- The chart route is a placeholder until the chart engine and API are implemented.

## Requirements

- Node.js 20.9 or newer
- npm

## Local setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

The app runs at http://localhost:3000. Supabase environment values can be left blank while working on the mock-only scaffold.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start local development |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Vitest suite |
| `npm run format` | Format files |
| `npm run format:check` | Check formatting |

## Environment

See `.env.example`. Never commit real `.env.local` values or expose the Supabase service-role key to the browser.

## Project decisions

- NSE/BSE symbols; timestamps stored as UTC Unix seconds and displayed in Asia/Kolkata.
- Delayed data only; no broker or real-time feed.
- Google OAuth via Supabase Auth.
- Charting only in this project scope. Do not add watchlists, alerts, screeners, trading, or social features unless explicitly requested.
- Existing Supabase tables are preserved; schema changes must be delivered as additive migrations with RLS.

See [CLAUDE.md](./CLAUDE.md) for the complete product and engineering specification.
