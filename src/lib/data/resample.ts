import type { Candle, Timeframe } from "./provider";

/** Daily to weekly/monthly. Each bar carries the date of its last trading day. */
export function resample(daily: Candle[], tf: Timeframe): Candle[] {
  if (tf === "1D") return daily;
  const key = (t: number) => (tf === "1W" ? Math.floor((t / 86400 + 3) / 7) : new Date(t * 1000).toISOString().slice(0, 7));
  const out: Candle[] = [];
  let last: unknown;
  for (const c of daily) {
    const k = key(c.time), b = out[out.length - 1];
    if (b && k === last) {
      Object.assign(b, { time: c.time, close: c.close, high: Math.max(b.high, c.high), low: Math.min(b.low, c.low), volume: b.volume + c.volume });
    } else out.push({ ...c });
    last = k;
  }
  return out;
}
