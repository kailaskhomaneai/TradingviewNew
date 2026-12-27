import type { Candle } from "../data/provider";
import { atr, type Num } from "./calc";

const range = (c: Candle[], i: number) => Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close));

/** Wilder's directional movement: returns ADX, +DI and -DI. */
export function adx(c: Candle[], n: number): Num[] {
  const out: Num[] = [[], [], []].map(() => new Array(c.length).fill(undefined));
  let tr = 0, up = 0, down = 0, avg = 0;
  for (let i = 1; i < c.length; i++) {
    const h = c[i].high - c[i - 1].high, l = c[i - 1].low - c[i].low;
    const keep = i <= n ? 1 : 1 - 1 / n;
    tr = tr * keep + range(c, i);
    up = up * keep + (h > l && h > 0 ? h : 0);
    down = down * keep + (l > h && l > 0 ? l : 0);
    if (i < n) continue;
    const plus = tr ? (100 * up) / tr : 0, minus = tr ? (100 * down) / tr : 0;
    const dx = plus + minus ? (100 * Math.abs(plus - minus)) / (plus + minus) : 0;
    out[1][i] = plus; out[2][i] = minus;
    if (i < 2 * n - 1) avg += dx / n;
    else { avg = i === 2 * n - 1 ? avg + dx / n : (avg * (n - 1) + dx) / n; out[0][i] = avg; }
  }
  return out;
}

export function psar(c: Candle[], step: number, max: number): Num {
  const out: Num = new Array(c.length).fill(undefined);
  if (c.length < 2) return out;
  let long = c[1].close >= c[0].close, sar = long ? c[0].low : c[0].high, ep = long ? c[0].high : c[0].low, af = step;
  for (let i = 1; i < c.length; i++) {
    sar += af * (ep - sar);
    const prior = c.slice(Math.max(0, i - 2), i);
    sar = long ? Math.min(sar, ...prior.map((x) => x.low)) : Math.max(sar, ...prior.map((x) => x.high));
    if (long ? c[i].low < sar : c[i].high > sar) { long = !long; sar = ep; ep = long ? c[i].high : c[i].low; af = step; }
    else if (long ? c[i].high > ep : c[i].low < ep) { ep = long ? c[i].high : c[i].low; af = Math.min(max, af + step); }
    out[i] = sar;
  }
  return out;
}

/** ATR trailing stop on closing prices that flips side when the close crosses it. */
export function volatilityStop(c: Candle[], n: number, mult: number): Num {
  const a = atr(c, n), out: Num = new Array(c.length).fill(undefined);
  let up = true, hi = c[0]?.close, lo = c[0]?.close, stop = c[0]?.close;
  c.forEach(({ close }, i) => {
    const v = a[i];
    if (v === undefined) return;
    const d = v * mult;
    hi = Math.max(hi, close); lo = Math.min(lo, close);
    stop = up ? Math.max(stop, hi - d) : Math.min(stop, lo + d);
    if (close - stop >= 0 !== up) { up = !up; hi = lo = close; stop = up ? close - d : close + d; }
    out[i] = stop;
  });
  return out;
}

/** Performance of the stock against the benchmark over n bars; above 0 means it did better. */
export const relativeStrength = (c: Candle[], n: number): Num =>
  c.map((x, i) => {
    const p = c[i - n];
    return p && x.bench && p.bench ? x.close / p.close / (x.bench / p.bench) - 1 : undefined;
  });
