import { expect, it } from "vitest";
import { parseUpstox } from "./upstox";

it("sorts Upstox candles oldest first and uses the trading date", () => {
  const out = parseUpstox({ data: { candles: [["2026-12-24T00:00:00+05:30", 2, 3, 1, 2, 0], ["2026-12-23T00:00:00+05:30", 1, 2, 1, 2, 0]] } });
  expect(out.map((c) => new Date(c.time * 1000).toISOString().slice(0, 10))).toEqual(["2026-12-23", "2026-12-24"]);
});
