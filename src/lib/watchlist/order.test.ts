import { expect, it } from "vitest";
import { reorder } from "./order";

const r = (id: string, position: number, exchange = "NSE") => ({ id, exchange, position });
const list = [r("S1", 1, "#"), r("A", 2), r("B", 3), r("S2", 4, "#"), r("C", 5), r("D", 6)];

it("moves a symbol before another symbol", () => {
  expect(reorder(list, "C", "A")).toEqual([{ id: "C", position: 1.5 }]);
});
it("moves a whole section, with its symbols, ahead of another section", () => {
  expect(reorder(list, "S2", "A")).toEqual([{ id: "S2", position: 0.25 }, { id: "C", position: 0.5 }, { id: "D", position: 0.75 }]);
});
it("moves a symbol to the end, and ignores a drop onto itself", () => {
  expect(reorder(list, "A", "end")).toEqual([{ id: "A", position: 6.5 }]);
  expect(reorder(list, "A", "A")).toBeNull();
});
it("puts a symbol dropped on a section header at the top of that section", () => {
  expect(reorder(list, "A", "S2")).toEqual([{ id: "A", position: 4.5 }]);
});
