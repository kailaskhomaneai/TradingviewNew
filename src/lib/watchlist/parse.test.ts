import { expect, it } from "vitest";
import { parseSymbols } from "./parse";

it("reads a TradingView export, keeping sections, mapping index names and dropping duplicates", () => {
  expect(parseSymbols("###Indices,NSE:NIFTY,NSE:RELIANCE,BSE:SENSEX,NSE:RELIANCE,NASDAQ:AAPL")).toEqual([
    { exchange: "#", ticker: "Indices" }, { exchange: "NSE", ticker: "NIFTY 50" }, { exchange: "NSE", ticker: "RELIANCE" }, { exchange: "BSE", ticker: "SENSEX" }]);
});
it("reads an Excel column pasted or saved as CSV, skipping the header", () => {
  expect(parseSymbols("Symbol\r\nTCS\r\ninfy\r\nM&M\r\n")).toEqual([
    { exchange: "NSE", ticker: "TCS" }, { exchange: "NSE", ticker: "INFY" }, { exchange: "NSE", ticker: "M&M" }]);
});
