import { expect, it } from "vitest";
import { parseYahoo } from "./providers/yahoo";
import { resample } from "./resample";

const bar = (day: number, close: number) => ({ time: Date.UTC(2026, 0, day) / 1000, open: close, high: close + 1, low: close - 1, close, volume: 10 });

it("builds a holiday-shortened week ending on its last trading day", () => {
  expect(resample([bar(19, 5), bar(20, 9), bar(22, 7), bar(27, 3)], "1W")).toEqual([
    { ...bar(22, 7), open: 5, high: 10, low: 4, volume: 30 }, bar(27, 3)]);
});
it("drops null Yahoo rows", () => {
  const n = [1, null];
  expect(parseYahoo({ chart: { result: [{ timestamp: [1767584700, 1767671100], indicators: { quote: [{ open: n, high: n, low: n, close: n, volume: n }] } }] } })).toHaveLength(1);
});
