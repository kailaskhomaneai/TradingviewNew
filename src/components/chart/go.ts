import type { MouseEvent } from "react";

/** Switches symbol by changing only the address, so the chart and watchlist stay on screen. */
export const openChart = (exchange: string, ticker: string, tf: string) => window.history.pushState(null, "", `/chart/${exchange}:${encodeURIComponent(ticker)}?tf=${tf}`);
export const onOpenChart = (e: MouseEvent, exchange: string, ticker: string, tf: string) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  openChart(exchange, ticker, tf);
};
