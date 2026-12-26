import type { Candle } from "../data/provider";

/** `undefined` marks the warm-up period; never 0. */
export type Num = (number | undefined)[];

export const sma = (v: number[], n: number): Num =>
  v.map((_, i) => (i < n - 1 ? undefined : v.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n));

export function ema(v: number[], n: number): Num {
  const k = 2 / (n + 1);
  let prev = 0;
  return v.map((x, i) => {
    if (i < n - 1) return undefined;
    prev = i === n - 1 ? v.slice(0, n).reduce((a, b) => a + b, 0) / n : x * k + prev * (1 - k);
    return prev;
  });
}

/** Wilder smoothing, as in the standard RSI definition. */
export function rsi(v: number[], n: number): Num {
  const out: Num = v.map(() => undefined);
  let g = 0, l = 0;
  for (let i = 1; i < v.length; i++) {
    const d = v[i] - v[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) {
      g += up; l += dn;
      if (i < n) continue;
      g /= n; l /= n;
    } else {
      g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n;
    }
    out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return out;
}

export function bollinger(v: number[], n: number, k: number): Num[] {
  const mid = sma(v, n);
  const sd = v.map((_, i) => {
    const m = mid[i];
    return m === undefined ? undefined : Math.sqrt(v.slice(i - n + 1, i + 1).reduce((a, b) => a + (b - m) ** 2, 0) / n);
  });
  return [0, 1, 2].map((j) => mid.map((m, i) => (m === undefined ? undefined : m + (j === 0 ? 0 : j === 1 ? k : -k) * sd[i]!)));
}

export function macd(v: number[], fast: number, slow: number, sig: number): Num[] {
  const ef = ema(v, fast), es = ema(v, slow);
  const line: Num = v.map((_, i) => (ef[i] === undefined || es[i] === undefined ? undefined : ef[i]! - es[i]!));
  const first = line.findIndex((x) => x !== undefined);
  const signal: Num = line.map(() => undefined);
  if (first >= 0) ema(line.slice(first) as number[], sig).forEach((x, i) => (signal[first + i] = x));
  return [line, signal, line.map((x, i) => (x === undefined || signal[i] === undefined ? undefined : x - signal[i]!))];
}

export function heikinAshi(c: Candle[]): Candle[] {
  const out: Candle[] = [];
  c.forEach((x, i) => {
    const close = (x.open + x.high + x.low + x.close) / 4;
    const open = i ? (out[i - 1].open + out[i - 1].close) / 2 : (x.open + x.close) / 2;
    out.push({ ...x, open, close, high: Math.max(x.high, open, close), low: Math.min(x.low, open, close) });
  });
  return out;
}

export const wma = (v: number[], n: number): Num =>
  v.map((_, i) => (i < n - 1 ? undefined : v.slice(i - n + 1, i + 1).reduce((a, x, j) => a + x * (j + 1), 0) / ((n * (n + 1)) / 2)));

/** Wilder smoothing of true range. */
export function atr(c: Candle[], n: number): Num {
  const tr = c.map((x, i) => (i === 0 ? x.high - x.low : Math.max(x.high - x.low, Math.abs(x.high - c[i - 1].close), Math.abs(x.low - c[i - 1].close))));
  let prev = 0;
  return tr.map((t, i) => {
    if (i < n - 1) return undefined;
    prev = i === n - 1 ? tr.slice(0, n).reduce((a, b) => a + b, 0) / n : (prev * (n - 1) + t) / n;
    return prev;
  });
}

export const roc = (v: number[], n: number): Num => v.map((x, i) => (i < n ? undefined : ((x - v[i - n]) / v[i - n]) * 100));

const window = (c: Candle[], i: number, n: number) => {
  const w = c.slice(i - n + 1, i + 1);
  return [Math.max(...w.map((x) => x.high)), Math.min(...w.map((x) => x.low))] as const;
};

export function williamsR(c: Candle[], n: number): Num {
  return c.map((x, i) => {
    if (i < n - 1) return undefined;
    const [hh, ll] = window(c, i, n);
    return hh === ll ? -50 : (-100 * (hh - x.close)) / (hh - ll);
  });
}

export function stochastic(c: Candle[], k: number, d: number): Num[] {
  const raw: Num = c.map((x, i) => {
    if (i < k - 1) return undefined;
    const [hh, ll] = window(c, i, k);
    return hh === ll ? 50 : (100 * (x.close - ll)) / (hh - ll);
  });
  const first = raw.findIndex((x) => x !== undefined);
  const dLine: Num = raw.map(() => undefined);
  if (first >= 0) sma(raw.slice(first) as number[], d).forEach((x, i) => (dLine[first + i] = x));
  return [raw, dLine];
}

export function cci(c: Candle[], n: number): Num {
  const tp = c.map((x) => (x.high + x.low + x.close) / 3), m = sma(tp, n);
  return tp.map((t, i) => {
    if (m[i] === undefined) return undefined;
    const md = tp.slice(i - n + 1, i + 1).reduce((a, x) => a + Math.abs(x - m[i]!), 0) / n;
    return md === 0 ? 0 : (t - m[i]!) / (0.015 * md);
  });
}

export function obv(c: Candle[]): Num {
  let sum = 0;
  return c.map((x, i) => (sum += i === 0 ? 0 : Math.sign(x.close - c[i - 1].close) * x.volume));
}

export function donchian(c: Candle[], n: number): Num[] {
  const hl = c.map((_, i) => (i < n - 1 ? undefined : window(c, i, n)));
  return [0, 1, 2].map((j) => hl.map((w) => (w === undefined ? undefined : j === 0 ? w[0] : j === 1 ? w[1] : (w[0] + w[1]) / 2)));
}
