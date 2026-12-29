/** Index names TradingView uses that differ from this app's. */
const ALIAS: Record<string, string> = { NIFTY: "NIFTY 50", BANKNIFTY: "NIFTY BANK", CNX500: "NIFTY 500", CNXMIDCAP: "NIFTY MIDCAP 100", CNXSMALLCAP: "NIFTY SMALLCAP 100" };
const HEADERS = new Set(["SYMBOL", "TICKER", "NAME", "SCRIPT", "SCRIP", "STOCK"]);

/** Reads a TradingView watchlist export (NSE:TCS,NSE:INFY, with ###Section markers) or an Excel/CSV column of symbols. */
export function parseSymbols(text: string): { exchange: string; ticker: string }[] {
  const seen = new Set<string>();
  const out: { exchange: string; ticker: string }[] = [];
  for (const raw of text.split(/[\n\r\t,;]+/)) {
    const tok = raw.trim().replace(/^"|"$/g, "");
    if (tok.startsWith("###")) { // a TradingView section: kept as exchange "#"
      const name = tok.slice(3).trim();
      if (name && !seen.has("#" + name)) { seen.add("#" + name); out.push({ exchange: "#", ticker: name }); }
      continue;
    }
    if (!tok) continue;
    const m = /^([A-Za-z]+):(.+)$/.exec(tok);
    const exchange = m ? m[1].toUpperCase() : "NSE";
    const base = (m ? m[2] : tok).trim().toUpperCase();
    const ticker = ALIAS[base] ?? base;
    if (!["NSE", "BSE", "GLOBAL"].includes(exchange) || HEADERS.has(ticker)) continue;
    if (!ALIAS[base] && !(exchange === "GLOBAL" ? /^[A-Z0-9&.^=_-]+$/ : /^[A-Z0-9&-]+$/).test(ticker)) continue;
    if (seen.has(exchange + ticker)) continue;
    seen.add(exchange + ticker);
    out.push({ exchange, ticker });
  }
  return out;
}
