import { describe, expect, it } from "vitest";
import { mockMarketDataProvider } from "./mock";

describe("mock market data provider", () => {
  it("returns deterministic, ordered weekday candles", async () => {
    const params = {
      symbol: "RELIANCE",
      exchange: "NSE" as const,
      timeframe: "1D" as const,
      from: Date.UTC(2025, 0, 1) / 1000,
      to: Date.UTC(2025, 0, 15) / 1000,
    };
    const first = await mockMarketDataProvider.getCandles(params);
    const second = await mockMarketDataProvider.getCandles(params);

    expect(first).toEqual(second);
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((candle, index) => index === 0 || candle.time > first[index - 1].time)).toBe(true);
    expect(first.every((candle) => candle.high >= candle.open && candle.high >= candle.close)).toBe(true);
  });

  it("searches symbols by ticker and company name", async () => {
    await expect(mockMarketDataProvider.searchSymbols("reliance")).resolves.toHaveLength(1);
    await expect(mockMarketDataProvider.searchSymbols("INFY")).resolves.toHaveLength(1);
  });
});
