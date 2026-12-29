import type { SymbolInfo } from "../data/provider";

// Starter list; replace with one generated from exchange instrument files.
const stocks = [["RELIANCE", "Reliance Industries"], ["TCS", "Tata Consultancy Services"], ["HDFCBANK", "HDFC Bank"],
  ["INFY", "Infosys"], ["ICICIBANK", "ICICI Bank"], ["SBIN", "State Bank of India"], ["ITC", "ITC"]];
// [exchange, ticker, Yahoo code, other names people search for]
const indices = [
  ["NSE", "NIFTY 50", "^NSEI", "CNX NIFTY"], ["NSE", "NIFTY BANK", "^NSEBANK", "BANKNIFTY"], ["BSE", "SENSEX", "^BSESN", ""],
  ["NSE", "NIFTY 500", "^CRSLDX", "CNX500"], ["NSE", "NIFTY 100", "^CNX100", "CNX100"],
  ["NSE", "NIFTY MIDCAP 100", "NIFTY_MIDCAP_100.NS", "CNXMIDCAP"], ["NSE", "NIFTY SMALLCAP 100", "^CNXSC", "CNXSMALLCAP"],
  ["NSE", "NIFTY IT", "^CNXIT", "CNXIT"], ["NSE", "NIFTY AUTO", "^CNXAUTO", "CNXAUTO"], ["NSE", "NIFTY PHARMA", "^CNXPHARMA", "CNXPHARMA"],
  ["NSE", "NIFTY FMCG", "^CNXFMCG", "CNXFMCG"], ["NSE", "NIFTY METAL", "^CNXMETAL", "CNXMETAL"], ["NSE", "NIFTY ENERGY", "^CNXENERGY", "CNXENERGY"],
  ["NSE", "NIFTY REALTY", "^CNXREALTY", "CNXREALTY"], ["NSE", "NIFTY PSU BANK", "^CNXPSUBANK", "CNXPSUBANK"], ["NSE", "NIFTY INFRA", "^CNXINFRA", "CNXINFRA"],
] as const;
const world = [["^GSPC", "S&P 500 SPX", true], ["^IXIC", "Nasdaq Composite", true], ["^DJI", "Dow Jones", true], ["^N225", "Nikkei 225", true],
  ["^HSI", "Hang Seng", true], ["^FTSE", "FTSE 100", true], ["^GDAXI", "DAX", true], ["GC=F", "Gold futures XAUUSD", false], ["SI=F", "Silver futures XAGUSD", false],
  ["CL=F", "Crude oil WTI", false], ["INR=X", "US dollar to rupee USDINR", false], ["BTC-USD", "Bitcoin", false]] as const;

// Indices for which Yahoo has almost no history: names to try on Upstox.
const history: Record<string, string[]> = {
  "NIFTY MIDCAP 100": ["NIFTY MIDCAP 100", "Nifty Midcap 100"],
  "NIFTY SMALLCAP 100": ["NIFTY SMLCAP 100", "Nifty Smlcap 100", "NIFTY SMALLCAP 100"],
};

export const symbols: (SymbolInfo & { yahoo: string; upstox?: string[] })[] = [
  ...stocks.map(([ticker, name]) => ({ ticker, name, exchange: "NSE" as const, isIndex: false, yahoo: `${ticker}.NS` })),
  ...indices.map(([exchange, ticker, yahoo, also]) => ({ ticker, name: `${ticker} ${also}`.trim(), exchange, isIndex: true, yahoo, upstox: history[ticker] })),
  ...world.map(([ticker, name, isIndex]) => ({ ticker, name, exchange: "GLOBAL" as const, isIndex, yahoo: ticker })),
];
export const search = (q: string) =>
  symbols.filter((s) => `${s.ticker} ${s.name}`.toLowerCase().includes(q.toLowerCase()));
