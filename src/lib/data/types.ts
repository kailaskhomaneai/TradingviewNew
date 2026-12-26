export type Exchange = "NSE" | "BSE";
export type Timeframe = "1D" | "1W" | "1M";

export interface SymbolInfo {
  ticker: string;
  name: string;
  exchange: Exchange;
  providerSymbol: string;
  isIndex: boolean;
}

export interface Candle {
  /** Unix timestamp in UTC seconds. */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface CandleRequest {
  symbol: string;
  exchange: Exchange;
  timeframe: Timeframe;
  from: number;
  to: number;
}

export interface MarketDataProvider {
  readonly name: string;
  searchSymbols(query: string): Promise<SymbolInfo[]>;
  getCandles(params: CandleRequest): Promise<Candle[]>;
}
