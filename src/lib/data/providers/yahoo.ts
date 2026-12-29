import { z } from "zod";
import { search, symbols } from "../../market/symbols";
import type { Candle, MarketDataProvider } from "../provider";
import { upstoxHistory } from "./upstox";

const nums = z.array(z.number().nullable());
const schema = z.object({ chart: z.object({ result: z.array(z.object({
  timestamp: z.array(z.number()).default([]),
  meta: z.object({ gmtoffset: z.number().optional() }).optional(),
  indicators: z.object({ quote: z.array(z.object({
    open: nums.optional(), high: nums.optional(), low: nums.optional(), close: nums.optional(), volume: nums.optional(),
  })) }),
})).min(1) }) });

export function parseYahoo(json: unknown, global = false) {
  const r = schema.parse(json).chart.result[0], q = r.indicators.quote[0];
  const rows = r.timestamp.flatMap((t, i) => {
    const open = q.open?.[i], high = q.high?.[i], low = q.low?.[i], close = q.close?.[i];
    if (open == null || high == null || low == null || close == null) return [];
    // Normalise to UTC midnight of the exchange's trading date (IST for NSE and BSE).
    const offset = global ? r.meta?.gmtoffset ?? 0 : 19800;
    return [{ time: Math.floor((t + offset) / 86400) * 86400, open, high, low, close, volume: q.volume?.[i] ?? 0 }];
  });
  // Yahoo can repeat the current day; keep the latest row per date.
  return [...new Map(rows.map((c) => [c.time, c])).values()];
}

const found = z.object({ quotes: z.array(z.object({ symbol: z.string(), shortname: z.string().optional(), longname: z.string().optional(), quoteType: z.string().optional() })) });

/** Live symbol search across all NSE (.NS) and BSE (.BO) listings. Falls back to the starter list if Yahoo is unavailable. */
async function searchYahoo(q: string) {
  const local = search(q);
  try {
    const res = await fetch(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=20&newsCount=0&listsCount=0`,
      { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!res.ok) return local;
    const remote = found.parse(await res.json()).quotes.flatMap((x) => {
      if (x.quoteType === "OPTION") return [];
      const m = /^(.+)\.(NS|BO)$/.exec(x.symbol), name = x.longname ?? x.shortname;
      const exchange = m ? (m[2] === "NS" ? ("NSE" as const) : ("BSE" as const)) : ("GLOBAL" as const);
      const ticker = m ? m[1] : x.symbol;
      return [{ ticker, name: name ?? ticker, exchange, isIndex: x.quoteType === "INDEX" }];
    });
    const seen = new Set(local.map((s) => s.exchange + s.ticker));
    return [...local, ...remote.filter((s) => !seen.has(s.exchange + s.ticker))].slice(0, 20);
  } catch {
    return local;
  }
}

export const yahooProvider: MarketDataProvider = {
  name: "yahoo",
  searchSymbols: searchYahoo,
  async getCandles({ symbol, exchange, from, to }) {
    const known = symbols.find((s) => s.ticker === symbol && s.exchange === exchange);
    const id = known?.yahoo ?? (exchange === "GLOBAL" ? symbol : `${symbol}.${exchange === "NSE" ? "NS" : "BO"}`);
    const fromYahoo = async (): Promise<Candle[]> => {
      const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(id)}?interval=1d&period1=${from}&period2=${to}`,
        { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (res.status === 429) throw new Error("Yahoo is rate limiting requests. Try again in a few minutes.");
      if (res.status === 404) throw new Error(`Symbol not found: ${exchange}:${symbol}`);
      if (!res.ok) throw new Error(`Yahoo request failed (${res.status})`);
      return parseYahoo(await res.json(), exchange === "GLOBAL");
    };
    if (!known?.upstox) return fromYahoo();
    // Older days come from Upstox; Yahoo supplies the latest day.
    const [history, latest] = await Promise.all([upstoxHistory(known.upstox, from, to), fromYahoo().catch(() => [])]);
    const all = [...new Map([...history, ...latest].map((c) => [c.time, c])).values()].sort((x, y) => x.time - y.time);
    if (!all.length) throw new Error(`No data for ${exchange}:${symbol} right now`);
    return all;
  },
};
