# CLAUDE.md — TradingviewNew (Charting)

A personal, single-user, TradingView-style **charting** web app for **Indian equities (NSE/BSE)**. This spec covers charting only: chart types, drawing tools, indicators, layouts, and the minimum data plumbing to feed them.

**Decisions already made:** delayed market data is acceptable; the **MVP is daily-only** (1D/1W/1M, no intraday); login is **Google** via Supabase Auth; no extra indicators or drawing tools beyond the lists in sections 5.3 and 6. Intraday support comes in Phase 3.

Build in phases (section 11). Finish and verify each phase before starting the next.

## 1. Scope

**In scope:** chart rendering, timeframes, indicators, drawing tools, saved chart layouts, symbol search, delayed NSE/BSE data, correct IST/session handling.

**Out of scope (do not build unless asked):** watchlists, alerts, screeners, backtesting, order placement, social features, scripting language, real-time/broker feeds, option chains. Keep the data layer swappable so a real-time provider can be added later without touching the chart code.

## 2. Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js (App Router) + TypeScript, `strict: true` |
| Styling | Tailwind CSS, dark theme default, light theme supported |
| Charts | `lightweight-charts` v5 (use v5 panes for oscillators; drawings via custom primitives) |
| State | Zustand (chart/UI state), TanStack Query (server data) |
| Backend | Next.js Route Handlers; all data-provider calls server-side only |
| Persistence | Supabase (Postgres + Auth + RLS) for layouts, indicators, drawings |
| Hosting | Vercel |
| Tests | Vitest (indicators, resampling, adjustment, sessions); a few Playwright smoke tests |

Check current `lightweight-charts` docs before coding. v5 differs from v4 (series are created with `chart.addSeries(CandlestickSeries, opts)`, panes are first-class). Do not write v4-style code from memory.

## 3. Repo layout

```
src/
  app/
    (app)/chart/[symbol]/page.tsx
    api/candles/route.ts            # GET OHLCV
    api/symbols/search/route.ts     # GET symbol search
  components/chart/                 # ChartContainer, TopBar, Legend, DrawingToolbar, IndicatorDialog, StyleToolbar
  lib/
    data/
      provider.ts                   # MarketDataProvider interface
      providers/mock.ts, yahoo.ts
      cache.ts
      adjust.ts                     # split/bonus adjustment
      resample.ts                   # session-aware timeframe resampling
    indicators/                     # one pure function per indicator + index.ts registry
    drawings/                       # one primitive per drawing tool
    market/sessions.ts, symbols.ts, format.ts
    supabase/
  store/
supabase/migrations/
```

Indicator math, resampling, adjustment and session logic are **pure functions with unit tests**: no React, no network.

## 4. Data (delayed, swappable)

### 4.1 Provider interface
```ts
interface MarketDataProvider {
  name: string;
  searchSymbols(query: string): Promise<SymbolInfo[]>;
  getCandles(p: { symbol: string; exchange: 'NSE' | 'BSE'; timeframe: Timeframe; from: number; to: number }): Promise<Candle[]>;
}
type Candle = { time: number /* unix seconds, UTC */; open: number; high: number; low: number; close: number; volume: number };
```
- Implement two providers now: **mock** (deterministic synthetic candles, for tests and offline dev) and **yahoo** (unofficial, delayed; NSE = `.NS`, BSE = `.BO`, indices like `^NSEI`, `^BSESN`, `^NSEBANK`). Select with `MARKET_DATA_PROVIDER=mock|yahoo`.
- Yahoo is unofficial: it can rate-limit, change format, or limit intraday history depth. Wrap it defensively, validate responses with Zod, and show clear UI errors. Do not assume it will stay stable.
- Server-side cache: closed-day candles are immutable (cache long); the current day's candle uses a short TTL. Dedupe concurrent identical requests.
- Always show a freshness label on the chart: "Delayed" plus "As of <IST time>". Never let stale data look live.
- Refresh the latest daily bar by polling `/api/candles` every few minutes during market hours (pause when the tab is hidden or the market is closed). Update the last bar in place. Once intraday arrives (Phase 3), tighten this to ~30–60s.

### 4.2 Symbols
- Format in the app: `EXCHANGE:TICKER` (`NSE:RELIANCE`, `BSE:500325`, `NSE:NIFTY 50`). URL is the source of truth: `/chart/NSE:RELIANCE?tf=1D`.
- Start with a static JSON symbol list (NSE EQ stocks + main indices + BSE equivalents) generated from the exchanges' public instrument files, with a mapping to the provider ticker. Fields: ticker, name, ISIN, exchange, tick size, is_index.
- Search: debounced, fuzzy on ticker and company name, exchange badge, `/` focuses the box.
- Indices have no volume: hide the volume pane gracefully.

### 4.3 Time and sessions (India)
- Store and transfer **UTC unix seconds**; display in **Asia/Kolkata (IST)** regardless of browser timezone.
- Regular session **09:15–15:30 IST, Mon–Fri**. Keep the hours as constants in `sessions.ts`; verify against current exchange notices.
- Holidays: a small editable JSON/table (date, exchange, description), seeded from the exchange's published list; never hardcode dates in logic. Used for the market-status badge and for weekly/monthly bucketing.
- (Phase 3, intraday) Intraday charts must not show overnight/weekend gaps; rely on the index-based time scale and draw a subtle session-break separator.
- Market status badge: Open / Pre-open / Closed, with next open time.

### 4.4 Prices and formatting
- ₹ with 2 decimals; per-symbol tick size drives price-scale precision.
- Number format setting: Indian grouping and lakh/crore (`1,00,000`, `1.2 Cr`) or K/M/B. Default Indian.
- **Adjust for splits/bonus** toggle (default on). Use adjusted data from the provider when it has it; otherwise apply `adjust.ts` using a small `corporate_actions` list (ex-date, type, ratio). Unit-test with a real split and a real bonus.

### 4.5 Timeframes
**MVP (Phases 1–2): `1D, 1W, 1M` only.** Hide intraday timeframes in the UI until Phase 3. **Phase 3 adds:** `1m, 5m, 15m, 30m, 1h`; available intraday depth depends on the provider. Resample higher timeframes from finer data with **session-aware** buckets (an NSE 1h bar starts 09:15; weekly bars end on the last trading day). Unit-test the resampler, including holiday weeks. If a timeframe or range isn't available, say so in the UI rather than showing an empty chart.

## 5. Chart features

### 5.1 Core
- Chart types: Candlestick, Hollow candles, Bars (OHLC), Line, Area, Baseline, **Heikin Ashi**. (Renko/Kagi/P&F are phase 4.)
- Configurable up/down colours; default green/red; colour-blind-friendly preset.
- Crosshair + legend showing OHLC, change, change %, volume, following the cursor and resting on the latest bar.
- Price scale modes: Normal, Log, Percentage, Indexed-to-100; auto-scale toggle; last-price label.
- Volume histogram pane, coloured by bar direction, toggleable.
- Timeframe selector and range shortcuts (1D, 5D, 1M, 3M, 6M, YTD, 1Y, 5Y, All).
- Lazy-load older history when scrolling left (`subscribeVisibleLogicalRangeChange`) without a viewport jump.
- Compare/overlay: add extra symbols as lines, optionally on a shared percent scale.
- Export chart as PNG.
- Shortcuts: arrows pan, `+`/`-` zoom, `Esc` cancel tool, `Delete` remove selected drawing, `/` focus search.
- Layout: laptop first, usable on tablet, functional on mobile (collapsible toolbars).

### 5.2 Layouts and persistence
- Per-user saved layouts: chart type, theme, price scale mode, indicator instances and settings, default timeframe. Autosave (debounced) plus "Save layout as…" and "Load layout".
- Drawings persist per user per symbol and reload with the chart.
- Phase 3 adds multi-chart grids (1x2, 2x2) with optional crosshair/time-range sync and per-pane symbol and timeframe.

### 5.3 Drawing tools
Implement as lightweight-charts **custom primitives** attached to the series. Store points as (time, price), not pixels, so drawings survive zoom, pan and timeframe changes.

- Phase 2: Trend line, Ray, Horizontal line, Vertical line, Rectangle, Parallel channel, Fib retracement, Text label, Measure tool (Δ₹, Δ%, bars, time).
- Phase 4: Fib extension, Pitchfork, Ellipse, Arrow, Brush, Long/Short position tool.

Every tool: click-to-place with live preview, select, drag handles to edit, drag body to move, style (colour, width, dash, extend left/right, labels), lock, hide, delete, undo/redo (≥50 steps), magnet mode (snap to OHLC). Left-side toolbar plus a floating style toolbar for the selection.

## 6. Indicators

### 6.1 Architecture
- Each indicator is a **pure function** `(candles, params) => IndicatorResult` in `lib/indicators/<name>.ts`, registered in `index.ts` with: id, name, default params, param schema (type/min/max/step), placement (`overlay` | `pane`), output series (name, style line/histogram/area, default colour), and fixed levels (e.g. RSI 30/70).
- The settings dialog is **generated from the param schema**: adding an indicator needs no new UI code.
- Compute client-side from loaded candles; update only the last value on live updates where practical. Before the warm-up period ends, emit whitespace (`undefined`), never `0`.
- Multiple instances of one indicator with different params (EMA 20 and EMA 50). Per instance: show/hide, edit, remove, reorder, colour/width, live value in the legend.
- Every indicator gets a Vitest test against hand-verified values. Use the standard definitions (Wilder smoothing for RSI/ATR/ADX, not plain EMA).

### 6.2 Phase 2 set
**Overlays:** SMA, EMA, WMA, VWAP (session-anchored, resets daily on intraday), Bollinger Bands, Supertrend, Parabolic SAR, Ichimoku Cloud, Donchian Channels, Keltner Channels, Pivot Points (classic/Fibonacci).
**Panes:** RSI, MACD, Stochastic, Stochastic RSI, ADX (+DI/−DI), ATR, CCI, Williams %R, ROC, MFI, OBV, Volume SMA, Aroon.

### 6.3 Later
Volume Profile (visible range), Anchored VWAP, relative strength vs NIFTY 50, MA ribbons, simple user-defined formula indicators.

## 7. Supabase schema (charting only)

Numbered SQL migrations. **RLS on every table**, policies `auth.uid() = user_id`.

```sql
profiles(user_id pk, display_name, settings jsonb)          -- theme, number format, default timeframe, adjust toggle
chart_layouts(id, user_id, name, is_default, config jsonb)  -- chart type, scales, indicator instances, grid
drawings(id, user_id, exchange, ticker, layout_id nullable, type, points jsonb, style jsonb, locked, hidden)
```
Index `(user_id, exchange, ticker)` on `drawings`. Auth: **Supabase Auth with Google OAuth** (configure the Google provider in the Supabase dashboard; add the Vercel production URL and `http://localhost:3000` to the allowed redirect URLs). Keep RLS on even though it is single-user.

## 8. Environment variables

Document in `.env.example` (never commit real values; never prefix secrets with `NEXT_PUBLIC_`; never log tokens):
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=      # server only
MARKET_DATA_PROVIDER=mock       # mock | yahoo
```

## 9. Engineering conventions

- TypeScript strict; no `any` without a comment. Validate API inputs and provider responses with Zod.
- Server Components by default; the chart is a client component loaded with `dynamic(..., { ssr: false })`.
- Chart lifecycle: create once, update imperatively, clean up on unmount (`chart.remove()`, unsubscribe handlers, disconnect `ResizeObserver`). Never recreate the chart on each state change.
- Performance: first paint under ~2s on broadband; smooth pan/zoom with 5,000+ bars and 5 indicators.
- Every provider failure is shown as a readable message (rate limited, symbol not found, no data for range). No silent blank charts.
- Small, focused conventional commits (`feat:`, `fix:`, `test:`, `chore:`). Do not commit `.env*` other than `.env.example`.
- Before finishing a task run `tsc --noEmit`, lint and unit tests; fix failures, don't skip them.
- Once scaffolded, add the real dev/build/test/lint/migrate commands to this file and keep it current.

## 10. Data and legal note

Exchange data is licensed. This app is for the owner's **personal use only**. Do not expose it publicly with exchange data or redistribute it. Check the terms of any provider before relying on it, and revisit licensing if the app is ever shared.

## 11. Build phases

**Phase 0: Scaffold.** Next.js + TS + Tailwind, ESLint/Prettier, Vitest, Supabase client, `.env.example`, mock provider, deploy hello-world to Vercel. Fill in the commands in section 9.

**Phase 1: Chart MVP (daily-only).** Provider interface, mock + Yahoo, `/api/candles`, symbol search, candlestick + volume, 1D/1W/1M and range buttons, crosshair legend, IST display, lazy history, market-status badge, freshness label, Google login via Supabase.

**Phase 2: Indicators, drawings, layouts.** Indicator registry with the 6.2 set and tests, indicator dialog and legend, phase-2 drawing tools with persistence and undo/redo, saved layouts, chart types incl. Heikin Ashi, log/percent scales, compare symbol, split/bonus adjustment, PNG export.

**Phase 3: Depth.** Intraday timeframes (1m–1h) with session-aware resampling and session-break separators, multi-chart grids with sync, theme and colour presets, polish and performance work. (A real-time broker provider can be added here later behind the same interface, if wanted.)

**Phase 4: Stretch.** Renko and other chart types, remaining drawing tools, volume profile, relative strength vs NIFTY, formula indicators, mobile polish.

## 12. Decisions log

1. Intraday history: not needed for the MVP. Daily-only first; intraday in Phase 3.
2. Login: Google (Supabase Auth).
3. Indicators and drawing tools: the lists in sections 5.3 and 6 are final for now.
4. Data: delayed is fine; real-time is out of scope.

Nothing is blocking. If something genuinely ambiguous comes up during a build, ask before guessing; otherwise proceed phase by phase and tick off each phase's acceptance criteria before moving on.

## Commands
`npm run dev`, `npm run build`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run format`. Migrate: `npx supabase db push` (no migrations yet).

@AGENTS.md
