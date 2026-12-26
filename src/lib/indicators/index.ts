import type { Candle } from "../data/provider";
import { atr, bollinger, cci, donchian, ema, macd, obv, roc, rsi, sma, stochastic, williamsR, wma, type Num } from "./calc";

export type ParamDef = { key: string; label: string; default: number; min: number; max: number; step: number };
export type IndicatorDef = {
  id: string;
  name: string;
  placement: "overlay" | "pane";
  params: ParamDef[];
  outputs: { name: string; style: "line" | "histogram"; color: string }[];
  levels?: number[];
  compute: (c: Candle[], p: Record<string, number>) => Num[];
};

const period = (d = 14): ParamDef => ({ key: "period", label: "Period", default: d, min: 2, max: 500, step: 1 });
const closes = (c: Candle[]) => c.map((x) => x.close);
const line = (name: string, color: string) => ({ name, style: "line" as const, color });

const defs: IndicatorDef[] = [
  { id: "sma", name: "SMA", placement: "overlay", params: [period(20)], outputs: [line("SMA", "#f7c948")], compute: (c, p) => [sma(closes(c), p.period)] },
  { id: "ema", name: "EMA", placement: "overlay", params: [period(20)], outputs: [line("EMA", "#2962ff")], compute: (c, p) => [ema(closes(c), p.period)] },
  { id: "bb", name: "Bollinger Bands", placement: "overlay", params: [period(20), { key: "mult", label: "StdDev", default: 2, min: 0.1, max: 10, step: 0.1 }],
    outputs: [line("Basis", "#ff6d00"), line("Upper", "#26a69a"), line("Lower", "#26a69a")], compute: (c, p) => bollinger(closes(c), p.period, p.mult) },
  { id: "rsi", name: "RSI", placement: "pane", params: [period(14)], outputs: [line("RSI", "#a78bfa")], levels: [30, 70], compute: (c, p) => [rsi(closes(c), p.period)] },
  { id: "macd", name: "MACD", placement: "pane",
    params: [{ ...period(12), key: "fast", label: "Fast" }, { ...period(26), key: "slow", label: "Slow" }, { ...period(9), key: "signal", label: "Signal" }],
    outputs: [line("MACD", "#2962ff"), line("Signal", "#ff6d00"), { name: "Histogram", style: "histogram", color: "#26a69a" }],
    compute: (c, p) => macd(closes(c), p.fast, p.slow, p.signal) },
  { id: "wma", name: "WMA", placement: "overlay", params: [period(20)], outputs: [line("WMA", "#e91e63")], compute: (c, p) => [wma(closes(c), p.period)] },
  { id: "donchian", name: "Donchian Channels", placement: "overlay", params: [period(20)],
    outputs: [line("Upper", "#2962ff"), line("Lower", "#2962ff"), line("Middle", "#ff6d00")], compute: (c, p) => donchian(c, p.period) },
  { id: "atr", name: "ATR", placement: "pane", params: [period(14)], outputs: [line("ATR", "#ef5350")], compute: (c, p) => [atr(c, p.period)] },
  { id: "stoch", name: "Stochastic", placement: "pane", params: [{ ...period(14), key: "k", label: "%K" }, { ...period(3), key: "d", label: "%D" }],
    outputs: [line("%K", "#2962ff"), line("%D", "#ff6d00")], levels: [20, 80], compute: (c, p) => stochastic(c, p.k, p.d) },
  { id: "cci", name: "CCI", placement: "pane", params: [period(20)], outputs: [line("CCI", "#26a69a")], levels: [-100, 100], compute: (c, p) => [cci(c, p.period)] },
  { id: "roc", name: "ROC", placement: "pane", params: [{ ...period(12), min: 1 }], outputs: [line("ROC", "#f7c948")], levels: [0], compute: (c, p) => [roc(closes(c), p.period)] },
  { id: "willr", name: "Williams %R", placement: "pane", params: [period(14)], outputs: [line("%R", "#a78bfa")], levels: [-20, -80], compute: (c, p) => [williamsR(c, p.period)] },
  { id: "obv", name: "OBV", placement: "pane", params: [], outputs: [line("OBV", "#26a69a")], compute: (c) => [obv(c)] },
];

export const REGISTRY: Record<string, IndicatorDef> = Object.fromEntries(defs.map((d) => [d.id, d]));
