import { isTradingDay } from "../../market/sessions";
import { search } from "../../market/symbols";
import type { Candle, MarketDataProvider } from "../provider";

/** Deterministic value in [0, 1). */
const noise = (n: number) => (((Math.sin(n) * 10000) % 1) + 1) % 1;
const price = (d: number) => 1000 + 120 * Math.sin(d / 40) + 30 * noise(d);

export const mockProvider: MarketDataProvider = {
  name: "mock",
  async searchSymbols(q) {
    return search(q);
  },
  async getCandles({ exchange, timeframe, from, to }) {
    if (timeframe !== "1D") throw new Error(`Mock provider has no ${timeframe} data yet`);
    const out: Candle[] = [];
    for (let d = Math.ceil(from / 86400); d * 86400 <= to; d++) {
      const time = d * 86400;
      if (!isTradingDay(new Date(time * 1000).toISOString().slice(0, 10), exchange)) continue;
      const open = price(d - 1), close = price(d);
      out.push({ time, open, close, high: Math.max(open, close) + 5, low: Math.min(open, close) - 5,
        volume: Math.round(1e6 * (0.5 + noise(d + 1))) });
    }
    return out;
  },
};
