"use client";
import type { IChartApi, ISeriesApi, SeriesType, UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef, useState, type RefObject } from "react";

export const embedded = () => window.self !== window.top;
type Api = RefObject<{ chart: IChartApi; price: ISeriesApi<SeriesType>; prim: { bars: { time: number; close: number }[] } } | null>;
export type PaneState = { tf?: string; type?: string; scale?: number; insts?: { uid: number; id: string; params: Record<string, number> }[] };
const tell = (m: object) => window.parent.postMessage(m, location.origin);

/** Lets a chart shown inside the multi-chart screen report its state and follow the other panes. */
export function useEmbed(api: Api, symbol: string, state: Required<PaneState>, apply: (s: PaneState) => void) {
  const ready = useRef(false);
  const applyRef = useRef(apply);
  useEffect(() => { applyRef.current = apply; });
  const json = JSON.stringify(state);
  useEffect(() => { if (embedded() && ready.current) tell({ k: "state", symbol, state: JSON.parse(json) }); }, [symbol, json]);
  useEffect(() => {
    const a = api.current;
    if (!embedded() || !a) return;
    let over = false;
    const enter = () => { over = true; }, leave = () => { over = false; tell({ k: "cross" }); };
    document.documentElement.addEventListener("pointerenter", enter);
    document.documentElement.addEventListener("pointerleave", leave);
    const cross = (p: { time?: unknown; sourceEvent?: unknown }) => { if (p.sourceEvent) tell({ k: "cross", time: p.time }); };
    const range = (r: unknown) => { if (over && r) tell({ k: "range", range: r }); };
    a.chart.subscribeCrosshairMove(cross);
    a.chart.timeScale().subscribeVisibleTimeRangeChange(range);
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== window.parent) return;
      const m = e.data;
      if (m.k === "set") { ready.current = true; applyRef.current(m.state); }
      if (m.k === "cross") {
        const bar = m.time && a.prim.bars.findLast((b) => b.time <= m.time);
        if (bar) a.chart.setCrosshairPosition(bar.close, bar.time as UTCTimestamp, a.price); else a.chart.clearCrosshairPosition();
      }
      if (m.k === "range") try { a.chart.timeScale().setVisibleRange(m.range); } catch {} // pane may have no data yet
    };
    addEventListener("message", on);
    tell({ k: "ready", symbol });
    return () => {
      removeEventListener("message", on);
      document.documentElement.removeEventListener("pointerenter", enter);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [api, symbol]);
}

export function IndicatorTemplates({ insts, onApply }: { insts: NonNullable<PaneState["insts"]>; onApply: (i: NonNullable<PaneState["insts"]>) => void }) {
  const [all, setAll] = useState<Record<string, NonNullable<PaneState["insts"]>>>(() => { try { return JSON.parse(localStorage.getItem("ind-templates") ?? "{}"); } catch { return {}; } });
  const save = () => {
    const name = prompt("Template name")?.trim();
    if (!name) return;
    const next = { ...all, [name]: insts };
    setAll(next); localStorage.setItem("ind-templates", JSON.stringify(next));
  };
  return (
    <div className="flex items-center gap-2">
      <select aria-label="Apply indicator template" value="" onChange={(e) => all[e.target.value] && onApply(all[e.target.value])} className="rounded border border-[var(--line)] bg-[var(--bg)] px-1 py-1">
        <option value="">Apply template</option>{Object.keys(all).map((n) => <option key={n}>{n}</option>)}
      </select>
      <button onClick={save} className="rounded px-2 py-1 hover:bg-[var(--hover)]">Save as template</button>
    </div>
  );
}
