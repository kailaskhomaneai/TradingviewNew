import { describe, expect, it } from "vitest";
import { mockProvider } from "./data/providers/mock";
import { marketStatus } from "./market/sessions";

describe("marketStatus", () => {
  it.each([
    ["2026-12-11T03:35:00Z", "Pre-open"],
    ["2026-12-11T03:45:00Z", "Open"],
    ["2026-12-11T10:00:00Z", "Closed"],
    ["2026-12-12T05:00:00Z", "Closed"],
  ])("%s is %s", (t, s) => expect(marketStatus(new Date(t), "NSE")).toBe(s));
});

describe("mock provider", () => {
  const q = { symbol: "RELIANCE", exchange: "NSE", timeframe: "1D",
    from: Date.UTC(2026, 11, 7) / 1000, to: Date.UTC(2026, 11, 13) / 1000 } as const;
  it("is deterministic and skips weekends", async () => {
    const a = await mockProvider.getCandles(q);
    expect(a).toHaveLength(5);
    expect(await mockProvider.getCandles(q)).toEqual(a);
  });
});
