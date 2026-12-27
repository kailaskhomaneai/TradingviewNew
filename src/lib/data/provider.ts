import type { Exchange } from "../market/sessions";

export type Timeframe = "1D" | "1W" | "1M";
/** time: unix seconds UTC. Daily bars use UTC midnight of the trading date. */
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number; bench?: number };
export type SymbolInfo = { ticker: string; name: string; exchange: Exchange; isIndex: boolean };
export interface MarketDataProvider {
  name: string;
  searchSymbols(query: string): Promise<SymbolInfo[]>;
  getCandles(p: { symbol: string; exchange: Exchange; timeframe: Timeframe; from: number; to: number }): Promise<Candle[]>;
}
