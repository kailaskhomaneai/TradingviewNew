import type { NextRequest } from "next/server";
import { z } from "zod";
import { mockProvider } from "@/lib/data/providers/mock";
import { yahooProvider } from "@/lib/data/providers/yahoo";
import { resample } from "@/lib/data/resample";
import type { Candle } from "@/lib/data/provider";

const query = z.object({ symbol: z.string().regex(/^((NSE|BSE):[A-Z0-9 &_-]+|GLOBAL:[A-Z0-9 &.^=_-]+)$/), tf: z.enum(["1D", "1W", "1M"]),
  from: z.coerce.number().int(), to: z.coerce.number().int() });
const cache = new Map<string, { at: number; data: Promise<Candle[]> }>();

export async function GET(req: NextRequest) {
  const p = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!p.success) return Response.json({ error: "Invalid symbol, timeframe or range" }, { status: 400 });
  const provider = process.env.MARKET_DATA_PROVIDER === "yahoo" ? yahooProvider : mockProvider;
  const { symbol, tf, from, to } = p.data;
  const [exchange, ticker] = symbol.split(":") as ["NSE" | "BSE" | "GLOBAL", string];
  const key = `${provider.name}|${symbol}|${from}|${to}`;
  let hit = cache.get(key);
  if (!hit || Date.now() - hit.at > 60_000) {
    if (cache.size > 200) cache.clear();
    hit = { at: Date.now(), data: provider.getCandles({ symbol: ticker, exchange, timeframe: "1D", from, to }) };
    cache.set(key, hit);
  }
  try {
    return Response.json({ candles: resample(await hit.data, tf), asOf: hit.at, provider: provider.name });
  } catch (e) {
    cache.delete(key);
    const error = e instanceof z.ZodError ? "The data provider changed its response format" : (e as Error).message;
    return Response.json({ error }, { status: 502 });
  }
}
