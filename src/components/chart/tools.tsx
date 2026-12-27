"use client";
import { LineSeries, type IChartApi, type ISeriesApi, type SeriesType, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useState, type Dispatch, type RefObject, type SetStateAction } from "react";

type Candle = { time: number; close: number };
type Api = RefObject<{ chart: IChartApi; price: ISeriesApi<SeriesType>; volume: ISeriesApi<"Histogram"> } | null>;
type Props = { symbol: string; tf: string; type: string; theme: string; candles: Candle[]; total: number; scale: number; setScale: (n: number) => void; replay: number | null; setReplay: Dispatch<SetStateAction<number | null>> };
const COLORS = ["#ff9800", "#2962ff", "#e040fb"];
const DEFAULTS = { up: "#089981", down: "#f23645", grid: true, volume: true };
const btn = "rounded px-2 py-1 hover:bg-[var(--hover)]";
const box = "rounded border border-[var(--line)] bg-[var(--bg)] px-1 py-1";

/** Compare, bar replay, chart settings and fullscreen. A hook so its effects run after the chart's own. */
export function useChartTools(api: Api, p: Props) {
  const { symbol, tf, type, theme, candles, total, scale, setScale, replay, setReplay } = p;
  const [others, setOthers] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ ticker: string; exchange: string }[]>([]);
  const [cfg, setCfg] = useState(() => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem("chart-settings") ?? "{}") } as typeof DEFAULTS; } catch { return DEFAULTS; } });
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1000);

  const first = candles[0]?.time, last = candles.at(-1)?.time;

  useEffect(() => {
    const a = api.current;
    if (!a || !first || !last) return;
    let stale = false;
    const made: ISeriesApi<"Line">[] = [];
    others.forEach((s, k) => {
      const line = a.chart.addSeries(LineSeries, { color: COLORS[k], lineWidth: 2, title: s.split(":")[1], priceLineVisible: false });
      made.push(line);
      void fetch(`/api/candles?symbol=${encodeURIComponent(s)}&tf=${tf}&from=${first}&to=${last + 86400}`)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d: { candles: Candle[] }) => { if (!stale) line.setData(d.candles.filter((c) => c.time <= last).map((c) => ({ time: c.time as UTCTimestamp, value: c.close }))); })
        .catch(() => {});
    });
    return () => { stale = true; if (api.current === a) made.forEach((m) => { try { a.chart.removeSeries(m); } catch {} }); };
  }, [api, others, tf, first, last]);

  useEffect(() => {
    if (!q.trim()) return;
    const t = setTimeout(() => void fetch(`/api/symbols/search?q=${encodeURIComponent(q)}`).then((r) => (r.ok ? r.json() : [])).then(setFound).catch(() => {}), 200);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const a = api.current;
    if (!a) return;
    a.price.applyOptions({ upColor: type === "Hollow" ? "transparent" : cfg.up, downColor: cfg.down, borderUpColor: cfg.up, borderDownColor: cfg.down, wickUpColor: cfg.up, wickDownColor: cfg.down } as never);
    a.volume.applyOptions({ visible: cfg.volume });
    a.chart.applyOptions({ grid: { vertLines: { visible: cfg.grid }, horzLines: { visible: cfg.grid } } });
  }, [api, cfg, type, theme, last]);

  useEffect(() => {
    if (!playing || replay === null || replay >= total) return;
    const t = setTimeout(() => setReplay(replay + 1), speed);
    return () => clearTimeout(t);
  }, [playing, replay, total, speed, setReplay]);

  const change = (patch: Partial<typeof DEFAULTS>) => { const next = { ...cfg, ...patch }; setCfg(next); localStorage.setItem("chart-settings", JSON.stringify(next)); };
  const add = (s: string) => { if (s !== symbol && !others.includes(s) && others.length < 3) { setOthers([...others, s]); setScale(2); } setQ(""); };
  const drop = (s: string) => { const next = others.filter((x) => x !== s); setOthers(next); if (!next.length && scale === 2) setScale(0); };
  const start = () => {
    const r = api.current?.chart.timeScale().getVisibleLogicalRange();
    if (!r) return;
    setPlaying(false); setReplay(Math.max(20, Math.min(total - 1, Math.round(r.from + (r.to - r.from) / 2))));
  };

  return (
    <>
      <div className="relative">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="+ Compare" aria-label="Compare symbol" className={`${box} w-28`} />
        {q.trim() && (
          <ul className="absolute z-30 w-56 rounded border border-[var(--line)] bg-[var(--panel)]">
            {found.map((r) => <li key={r.exchange + r.ticker}><button className={`${btn} w-full text-left`} onClick={() => add(`${r.exchange}:${r.ticker}`)}>{r.ticker} <span className="opacity-60">{r.exchange}</span></button></li>)}
          </ul>
        )}
      </div>
      {others.map((s, k) => <button key={s} className={btn} style={{ color: COLORS[k] }} title="Remove comparison" onClick={() => drop(s)}>{s.split(":")[1]} ×</button>)}
      {replay === null ? <button className={btn} onClick={start}>⏮ Replay</button> : (
        <span className="flex items-center gap-1 rounded border border-[var(--accent)] px-1">
          <button className={btn} onClick={() => setPlaying(!playing)}>{playing ? "⏸ Pause" : "▶ Play"}</button>
          <button className={btn} aria-label="Back one bar" onClick={() => setReplay(Math.max(20, replay - 1))}>⏪</button>
          <button className={btn} aria-label="Forward one bar" onClick={() => setReplay(Math.min(total, replay + 1))}>⏩</button>
          <select aria-label="Replay speed" className={box} value={speed} onChange={(e) => setSpeed(Number(e.target.value))}><option value={2000}>Slow</option><option value={1000}>Normal</option><option value={250}>Fast</option></select>
          <button className={btn} onClick={() => { setPlaying(false); setReplay(null); }}>Exit replay</button>
        </span>
      )}
      <div className="relative">
        <button className={btn} aria-expanded={open} onClick={() => setOpen(!open)}>⚙ Settings</button>
        {open && (
          <div className="absolute z-30 grid w-44 gap-2 rounded border border-[var(--line)] bg-[var(--panel)] p-2">
            <label className="flex justify-between">Up colour <input type="color" value={cfg.up} onChange={(e) => change({ up: e.target.value })} /></label>
            <label className="flex justify-between">Down colour <input type="color" value={cfg.down} onChange={(e) => change({ down: e.target.value })} /></label>
            <label className="flex justify-between">Grid lines <input type="checkbox" checked={cfg.grid} onChange={(e) => change({ grid: e.target.checked })} /></label>
            <label className="flex justify-between">Volume <input type="checkbox" checked={cfg.volume} onChange={(e) => change({ volume: e.target.checked })} /></label>
            <button className={btn} onClick={() => change(DEFAULTS)}>Reset</button>
          </div>
        )}
      </div>
      <button className={btn} onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}>⛶ Fullscreen</button>
    </>
  );
}
