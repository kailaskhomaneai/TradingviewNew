import type { Candle } from "../provider";

const day = (s: number) => new Date(s * 1000).toISOString().slice(0, 10);

export function parseUpstox(json: unknown): Candle[] {
  const rows = (json as { data?: { candles?: [string, number, number, number, number, number][] } }).data?.candles ?? [];
  return rows
    .map(([t, open, high, low, close, volume]) => ({ time: Date.parse(`${t.slice(0, 10)}T00:00:00Z`) / 1000, open, high, low, close, volume }))
    .sort((a, b) => a.time - b.time);
}

/** Daily index history from Upstox's public endpoint. Tries each spelling of the instrument name until one has data. */
export async function upstoxHistory(names: string[], from: number, to: number): Promise<Candle[]> {
  const start = Math.max(from, to - 3600 * 24 * 3600); // the service allows under ten years per request
  for (const name of names) {
    const url = `https://api.upstox.com/v3/historical-candle/${encodeURIComponent(`NSE_INDEX|${name}`)}/days/1/${day(to)}/${day(start)}`;
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
      const candles = res.ok ? parseUpstox(await res.json()) : [];
      if (candles.length) return candles;
      console.warn(`Upstox returned no data for "${name}" (status ${res.status})`);
    } catch (e) {
      console.warn(`Upstox request failed for "${name}": ${(e as Error).message}`);
    }
  }
  return [];
}
