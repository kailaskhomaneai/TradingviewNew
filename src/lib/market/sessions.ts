import holidays from "./holidays.json";

/** Minutes after IST midnight. Verify against current exchange notices. */
export const PRE_OPEN = 9 * 60, OPEN = 9 * 60 + 15, CLOSE = 15 * 60 + 30;
export type Exchange = "NSE" | "BSE" | "GLOBAL";
export type MarketStatus = "Open" | "Pre-open" | "Closed";

const list: { date: string; exchange: string; description: string }[] = holidays;

export function isTradingDay(date: string, exchange: Exchange): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day !== 0 && day !== 6 && !list.some((h) => h.date === date && h.exchange === exchange);
}

export function marketStatus(now: Date, exchange: Exchange): MarketStatus {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  if (!isTradingDay(ist.toISOString().slice(0, 10), exchange)) return "Closed";
  if (mins >= OPEN && mins < CLOSE) return "Open";
  return mins >= PRE_OPEN && mins < OPEN ? "Pre-open" : "Closed";
}
