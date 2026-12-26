import type { SymbolInfo } from "../data/provider";

// Starter list; replace with one generated from exchange instrument files.
const stocks = [["RELIANCE", "Reliance Industries"], ["TCS", "Tata Consultancy Services"], ["HDFCBANK", "HDFC Bank"],
  ["INFY", "Infosys"], ["ICICIBANK", "ICICI Bank"], ["SBIN", "State Bank of India"], ["ITC", "ITC"]];
const indices = [["NSE", "NIFTY 50", "^NSEI"], ["NSE", "NIFTY BANK", "^NSEBANK"], ["BSE", "SENSEX", "^BSESN"]] as const;

export const symbols: (SymbolInfo & { yahoo: string })[] = [
  ...stocks.map(([ticker, name]) => ({ ticker, name, exchange: "NSE" as const, isIndex: false, yahoo: `${ticker}.NS` })),
  ...indices.map(([exchange, ticker, yahoo]) => ({ ticker, name: ticker, exchange, isIndex: true, yahoo })),
];
export const search = (q: string) =>
  symbols.filter((s) => `${s.ticker} ${s.name}`.toLowerCase().includes(q.toLowerCase()));
