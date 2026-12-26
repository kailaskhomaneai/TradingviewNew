import type { Candle, CandleRequest, MarketDataProvider, SymbolInfo } from "../types";

const SYMBOLS: SymbolInfo[] = [
  { ticker: "RELIANCE", name: "Reliance Industries", exchange: "NSE", providerSymbol: "RELIANCE.NS", isIndex: false },
  { ticker: "TCS", name: "Tata Consultancy Services", exchange: "NSE", providerSymbol: "TCS.NS", isIndex: false },
  { ticker: "INFY", name: "Infosys", exchange: "NSE", providerSymbol: "INFY.NS", isIndex: false },
  { ticker: "HDFCBANK", name: "HDFC Bank", exchange: "NSE", providerSymbol: "HDFCBANK.NS", isIndex: false },
  { ticker: "NIFTY 50", name: "NIFTY 50", exchange: "NSE", providerSymbol: "^NSEI", isIndex: true },
  { ticker: "SENSEX", name: "S&P BSE SENSEX", exchange: "BSE", providerSymbol: "^BSESN", isIndex: true },
];

function hash(value: string): number {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

export class MockMarketDataProvider implements MarketDataProvider {
  readonly name = "mock";

  async searchSymbols(query: string): Promise<SymbolInfo[]> {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return SYMBOLS;
    return SYMBOLS.filter((item) =>
      `${item.ticker} ${item.name} ${item.exchange}`.toLowerCase().includes(normalized),
    );
  }

  async getCandles(params: CandleRequest): Promise<Candle[]> {
    const symbol = `${params.exchange}:${params.symbol}`;
    const seed = hash(symbol);
    const start = Math.floor(params.from / 86400);
    const end = Math.floor(params.to / 86400);
    const candles: Candle[] = [];
    let previous = 100 + (seed % 2500) / 10;

    for (let day = start; day <= end; day += 1) {
      const date = new Date(day * 86400 * 1000);
      const weekday = date.getUTCDay();
      if (weekday === 0 || weekday === 6) continue;

      const wave = Math.sin((day + seed % 97) / 13) * 0.012;
      const drift = Math.cos((day + seed % 31) / 41) * 0.004;
      const open = previous * (1 + wave * 0.35);
      const close = Math.max(1, open * (1 + wave + drift));
      const spread = Math.max(close * 0.003, 0.05);
      candles.push({
        time: day * 86400,
        open: Number(open.toFixed(2)),
        high: Number((Math.max(open, close) + spread).toFixed(2)),
        low: Number((Math.min(open, close) - spread).toFixed(2)),
        close: Number(close.toFixed(2)),
        volume: params.symbol.includes("NIFTY") || params.symbol.includes("SENSEX") ? 0 : Math.round(500000 + (seed % 900000) * (1 + Math.abs(wave))),
      });
      previous = close;
    }

    if (params.timeframe === "1W" || params.timeframe === "1M") {
      const buckets = new Map<string, Candle[]>();
      for (const candle of candles) {
        const date = new Date(candle.time * 1000);
        if (params.timeframe === "1M") {
          const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
          buckets.set(key, [...(buckets.get(key) ?? []), candle]);
        } else {
          const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
          const weekday = monday.getUTCDay() || 7;
          monday.setUTCDate(monday.getUTCDate() - weekday + 1);
          const key = monday.toISOString().slice(0, 10);
          buckets.set(key, [...(buckets.get(key) ?? []), candle]);
        }
        buckets.set(key, [...(buckets.get(key) ?? []), candle]);
      }
      return [...buckets.values()].map((items) => ({
        time: items[0].time,
        open: items[0].open,
        high: Math.max(...items.map((item) => item.high)),
        low: Math.min(...items.map((item) => item.low)),
        close: items[items.length - 1].close,
        volume: items.reduce((sum, item) => sum + item.volume, 0),
      }));
    }
    return candles;
  }
}

export const mockMarketDataProvider = new MockMarketDataProvider();
