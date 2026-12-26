# CLAUDE.md — TradingviewNew

## Build status and commands

The project uses Next.js App Router, strict TypeScript, Tailwind CSS, Lightweight Charts v5, Zustand, TanStack Query, Supabase, and Vitest.

Commands:
- `npm run dev` — local development
- `npm run build` — production build
- `npm run start` — production server
- `npm run lint` — ESLint
- `npm run typecheck` — TypeScript
- `npm test` — Vitest
- `npm run format` / `npm run format:check` — Prettier

Phase 0 scaffold files are on branch `feat/phase-0-scaffold`. The app currently has a home page, a placeholder chart route, Supabase client helpers, and a deterministic mock provider. The chart UI and market-data API are not implemented yet.

## Safety and integration rules

- Do not commit secrets. Only `.env.example` may be committed among env files.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` to client code.
- Preserve existing Supabase tables and data, including existing drawings and watchlist-related tables. Do not drop or rename tables.
- Add schema changes only through numbered SQL migrations with RLS and explicit ownership policies.
- Treat market data as delayed and unofficial where sourced from Yahoo. Display freshness clearly.
- Do not deploy to production until build, typecheck, lint, and tests pass and the project is correctly linked to this repository.
- Make focused changes on feature branches and use pull requests for review.

## Product specification

A personal, single-user, TradingView-style charting web app for Indian equities (NSE/BSE). Scope is charting only: chart rendering, timeframes, indicators, drawings, saved chart layouts, symbol search, delayed market data, and IST/session handling.

### Decisions
- MVP is daily-only: `1D`, `1W`, `1M`. Intraday comes in Phase 3.
- Google OAuth through Supabase Auth.
- Delayed market data is acceptable.
- Do not add features outside the explicitly listed indicator and drawing sets without asking.
- Out of scope unless requested: watchlists, alerts, screeners, backtesting, order placement, social features, scripting, real-time/broker feeds, and option chains.

### Stack and architecture
- Next.js App Router + TypeScript strict mode.
- Tailwind CSS, dark theme default, light theme supported.
- Lightweight Charts v5; verify v5 APIs before implementation.
- Zustand for chart/UI state; TanStack Query for server data.
- Next.js Route Handlers; provider calls server-side only.
- Supabase Postgres/Auth/RLS for chart layouts, indicators and drawings.
- Vercel hosting.
- Vitest for pure logic; Playwright smoke tests.

### Data model
```ts
interface MarketDataProvider {
  name: string;
  searchSymbols(query: string): Promise<SymbolInfo[]>;
  getCandles(p: {
    symbol: string;
    exchange: 'NSE' | 'BSE';
    timeframe: Timeframe;
    from: number;
    to: number;
  }): Promise<Candle[]>;
}
type Candle = {
  time: number; // UTC Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};
```

Implement deterministic mock data and a defensive, delayed Yahoo provider. Yahoo symbols use `.NS` for NSE and `.BO` for BSE; indices include `^NSEI` and `^BSESN`. Validate provider responses and show clear errors. Use server-side caching and deduplicate identical concurrent requests.

### Symbols, sessions and formatting
- App symbols: `NSE:RELIANCE`, `BSE:500325`, `NSE:NIFTY 50`; URL is source of truth.
- Start with a static symbol list; fuzzy search ticker and company name.
- Store UTC Unix seconds; display Asia/Kolkata regardless of browser timezone.
- Regular NSE/BSE session constants: 09:15–15:30 IST, weekdays; keep holidays in editable data, not hardcoded logic.
- Market status: Open / Pre-open / Closed with next open.
- ₹ with two decimals; Indian number grouping by default.
- Split/bonus adjustment toggle default on.

### Phase 1 chart MVP
- Candlestick + volume, crosshair legend, OHLC/change/change%, last-price label.
- Timeframes 1D/1W/1M and range shortcuts.
- IST labels, delayed/as-of freshness, market-status badge.
- Symbol search and lazy-load older candles.
- Google login via Supabase.
- Hide volume for indices.

### Phase 2
Chart types: Candlestick, Hollow candles, OHLC Bars, Line, Area, Baseline, Heikin Ashi.

Indicators:
- Overlays: SMA, EMA, WMA, VWAP, Bollinger Bands, Supertrend, Parabolic SAR, Ichimoku Cloud, Donchian Channels, Keltner Channels, Pivot Points (classic/Fibonacci).
- Panes: RSI, MACD, Stochastic, Stochastic RSI, ADX (+DI/-DI), ATR, CCI, Williams %R, ROC, MFI, OBV, Volume SMA, Aroon.
- Pure functions, generated settings UI, multiple instances, warm-up values as whitespace, Wilder smoothing for RSI/ATR/ADX, unit tests for each.

Drawings: Trend line, Ray, Horizontal line, Vertical line, Rectangle, Parallel channel, Fib retracement, Text label, Measure tool. Use Lightweight Charts custom primitives; store (time, price), never pixels. Support editing, handles, styles, lock/hide/delete, undo/redo (50+ steps), and magnet snap.

Layouts: per-user saved chart settings and indicators; debounced autosave; drawings per user and symbol.

### Phase 3 and 4
Phase 3: intraday 1m/5m/15m/30m/1h, session-aware resampling and breaks, multi-chart grids and sync, theme/colour presets, performance polish.
Phase 4: Renko/Kagi/P&F, remaining drawing tools, volume profile, relative strength vs NIFTY, formula indicators, mobile polish.

### Supabase
Required charting schema: profiles, chart_layouts, drawings. RLS on every table; policies enforce `auth.uid() = user_id`; index drawings by (user_id, exchange, ticker). Use numbered migrations. Existing database tables are valuable user data: inspect before altering, preserve them, and use additive migrations only.

### Engineering
- Zod validation for API input/provider responses.
- Server Components by default; chart is client-only and dynamically imported with SSR disabled.
- Create chart once; update imperatively; clean up subscriptions, observers and chart instance.
- No silent blank charts; readable provider errors.
- Before finishing, run typecheck, lint, unit tests and production build; fix failures.
- Small conventional commits. Personal-use data only; do not redistribute exchange data.
