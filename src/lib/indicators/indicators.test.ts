import { expect, it } from "vitest";
import { atr, bollinger, cci, donchian, ema, heikinAshi, macd, obv, roc, rsi, sma, stochastic, williamsR, wma } from "./calc";

const U = undefined;
const c = (open: number, high: number, low: number, close: number) => ({ time: 0, open, high, low, close, volume: 0 });

it("SMA and EMA match hand values, with warm-up as undefined", () => {
  expect(sma([1, 2, 3, 4, 5], 3)).toEqual([U, U, 2, 3, 4]);
  expect(ema([1, 2, 3, 4, 5], 3)).toEqual([U, U, 2, 3, 4]);
});
it("RSI uses Wilder smoothing", () => {
  expect(rsi([1, 2, 1, 2], 2)).toEqual([U, U, 50, 75]);
});
it("Bollinger matches the classic example (mean 5, sd 2)", () => {
  expect(bollinger([2, 4, 4, 4, 5, 5, 7, 9], 8, 2).map((x) => x[7])).toEqual([5, 9, 1]);
});
it("MACD of a flat series is zero after warm-up", () => {
  const [line, signal, hist] = macd(Array(40).fill(10), 12, 26, 9);
  expect([line[24], line[25], signal[32], signal[33], hist[33]]).toEqual([U, 0, U, 0, 0]);
});
it("Heikin Ashi follows the standard formulas", () => {
  const [a, b] = heikinAshi([c(10, 12, 9, 11), c(11, 13, 10, 12)]);
  expect(a).toMatchObject({ open: 10.5, close: 10.5, high: 12, low: 9 });
  expect(b).toMatchObject({ open: 10.5, close: 11.5, high: 13, low: 10 });
});

const k = (high: number, low: number, close: number, volume = 0) => ({ time: 0, open: close, high, low, close, volume });
const ohlc = [k(10, 8, 9), k(12, 9, 11), k(13, 10, 12)];

it("WMA weights recent bars more", () => {
  const w = wma([1, 2, 3, 4], 3);
  expect(w[2]).toBeCloseTo(14 / 6);
  expect(w[3]).toBeCloseTo(20 / 6);
});
it("ATR uses Wilder smoothing of true range", () => {
  expect(atr(ohlc.slice(0, 3), 2)).toEqual([U, 2.5, 2.75]);
});
it("ROC is the percentage change over n bars", () => {
  expect(roc([10, 11, 12.1], 1)[2]).toBeCloseTo(10);
});
it("Williams %R and Stochastic match hand values", () => {
  expect(williamsR(ohlc.slice(0, 2), 2)).toEqual([U, -25]);
  expect(stochastic(ohlc, 2, 2)).toEqual([[U, 75, 75], [U, U, 75]]);
});
it("CCI matches a hand value", () => {
  expect(cci(ohlc.slice(0, 2), 2)[1]).toBeCloseTo(66.667, 2);
});
it("OBV adds volume on up closes and subtracts on down closes", () => {
  expect(obv([k(1, 1, 10, 5), k(1, 1, 11, 3), k(1, 1, 10.5, 2), k(1, 1, 10.5, 4)])).toEqual([0, 3, 1, 1]);
});
it("Donchian tracks the highest high and lowest low", () => {
  const [up, low] = donchian([k(10, 8, 9), k(12, 9, 11), k(11, 7, 10)], 2);
  expect([up[1], up[2], low[1], low[2]]).toEqual([12, 12, 8, 7]);
});
