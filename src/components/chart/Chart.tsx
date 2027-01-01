"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AreaSeries, BarSeries, BaselineSeries, CandlestickSeries, createChart, HistogramSeries, LineSeries, type IChartApi, type ISeriesApi, type SeriesType, type UTCTimestamp } from "lightweight-charts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DrawingsPrimitive, POINTS, TOOLS, type Drawing, type Pt, type Tool } from "@/lib/drawings/primitive";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import Watchlist from "./Watchlist";
import FavoriteTools from "./FavoriteTools";
import IndicatorLegend, { type Inst } from "./IndicatorSettings";
import { onOpenChart } from "./go";
import { embedded, IndicatorTemplates, useEmbed } from "./embed";
import { useChartTools } from "./tools";
import { GROUPS, ICONS, ToolButton } from "./ToolIcons";
import { heikinAshi } from "@/lib/indicators/calc";
import { REGISTRY } from "@/lib/indicators";
import type { Candle, SymbolInfo, Timeframe } from "@/lib/data/provider";
import { marketStatus, type Exchange } from "@/lib/market/sessions";

const RANGES: Record<string, number> = { "1D": 1, "5D": 7, "1M": 31, "3M": 92, "6M": 183, YTD: 0, "1Y": 365, "5Y": 1826, All: 10950 };
const START: Record<Timeframe, number> = { "1D": 2, "1W": 10, "1M": 30 };
const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TYPES = ["Candles", "Hollow", "Heikin Ashi", "Bars", "Line", "Area", "Baseline"] as const;
const EMOJIS = ["*", "⛔", "🚫", ...("😀😃😄😁😆😅😂🤣😊😇🙂😉😍🥰😘😎🤩🥳😏😒😞😔😟😕😣😖😫😩🥺😢😭😤😠😡🤬🤯😳🥵🥶😱😨😰😥😓🤗🤔🤭🤫😶😐😑😬🙄😯😮😲🥱😴🤤😵🤐🥴🤢🤮😷👍👎👏🙌🙏💪👀🧠✅❌⚠️🔥🚀💰📈📉⭐💎🎯".match(/\p{Extended_Pictographic}\uFE0F?/gu) ?? [])];
const compact = new Intl.NumberFormat("en-IN", { notation: "compact" });

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error);
  return body;
}

function makeSeries(chart: IChartApi, type: string, base: number): ISeriesApi<SeriesType> {
  const hollow = { upColor: "transparent", borderUpColor: "#26a69a", wickUpColor: "#26a69a", downColor: "#ef5350", borderDownColor: "#ef5350", wickDownColor: "#ef5350" };
  const s = type === "Bars" ? chart.addSeries(BarSeries, {}) : type === "Line" ? chart.addSeries(LineSeries, { color: "#2962ff" })
    : type === "Area" ? chart.addSeries(AreaSeries, { lineColor: "#2962ff" }) : type === "Baseline" ? chart.addSeries(BaselineSeries, { baseValue: { type: "price", price: base } })
    : type === "Hollow" ? chart.addSeries(CandlestickSeries, hollow) : chart.addSeries(CandlestickSeries, {});
  return s as ISeriesApi<SeriesType>;
}

const isPhone = () => window.matchMedia("(max-width: 768px), (max-height: 500px) and (pointer: coarse)").matches;

export default function Chart({ symbol }: { symbol: string }) {
  // Browser-only preferences are loaded after hydration to keep SSR deterministic.
  const [tf, setTf] = useState<Timeframe>("1D");
  const [years, setYears] = useState(() => START[tf]);
  const [hover, setHover] = useState<number>();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [scale, setScale] = useState(0); // 0 normal, 1 log, 2 percent, 3 indexed to 100
  const [type, setType] = useState<(typeof TYPES)[number]>("Candles");
  const [insts, setInsts] = useState<Inst[]>([]);
  const [panel, setPanel] = useState(false);
  const [replay, setReplay] = useState<number | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const [watch, setWatch] = useState(true); // open by default, remembered after hydration
  const [hide, setHide] = useState(false);
  const [theme, setTheme] = useState("dark");
  const [emojis, setEmojis] = useState(false);
  const emojiRef = useRef("🙂");
  const [note, setNote] = useState("");
  const toolRef = useRef<Tool | null>(null);
  const pend = useRef<Pt[]>([]);
  const nextUid = useRef(1);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const api = useRef<{ chart: IChartApi; price: ISeriesApi<SeriesType>; volume: ISeriesApi<"Histogram">; kind: string; prim: DrawingsPrimitive }>(null);
  const loadMore = useRef(() => {});
  const pending = useRef<string>(null);
  const shown = useRef("");
  const [sel, setSel] = useState<Drawing | null>(null);
  const [magnet, setMagnet] = useState(false);
  const [keep, setKeep] = useState(false);
  const [locked, setLocked] = useState(false);
  const opts = useRef({ magnet, keep, locked });
  useEffect(() => { opts.current = { magnet, keep, locked }; }, [magnet, keep, locked]);
  const saved = useRef<Drawing[]>([]);
  const past = useRef<Drawing[][]>([]);
  const future = useRef<Drawing[][]>([]);
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  const finish = useRef(() => {});
  const [list, setList] = useState<Drawing[] | null>(null);
  const [tpls, setTpls] = useState<(Partial<Drawing> & { name: string })[]>([]);
  const symbolRef = useRef(symbol);
  const exchange = symbol.split(":")[0] as Exchange;
  const [seen, setSeen] = useState(symbol);
  const [more, setMore] = useState(false);
  const [draw, setDraw] = useState(false);
  if (seen !== symbol) { setSeen(symbol); setReplay(null); if (isPhone()) setWatch(false); }
  const status = marketStatus(new Date(), exchange);

  const { data, error, isFetching, isPlaceholderData } = useQuery({
    queryKey: ["candles", symbol, tf, years],
    queryFn: () => {
      const to = (Math.floor(Date.now() / 86400000) + 1) * 86400;
      return get<{ candles: Candle[]; asOf: number; provider: string }>(
        `/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${tf}&from=${to - years * 365 * 86400}&to=${to}`);
    },
    placeholderData: keepPreviousData,
    refetchInterval: status === "Open" ? 180_000 : false,
    retry: 1,
  });
  const results = useQuery({ queryKey: ["search", term], queryFn: () => get<SymbolInfo[]>(`/api/symbols/search?q=${encodeURIComponent(term)}`), enabled: !!term });
  const candles = useMemo(() => { const all = data?.candles ?? []; return replay === null ? all : all.slice(0, replay); }, [data, replay]);
  const needBench = insts.some((n) => n.id === "rs");
  const bench = useQuery({
    queryKey: ["bench", tf, years], enabled: needBench,
    queryFn: () => {
      const to = (Math.floor(Date.now() / 86400000) + 1) * 86400;
      return get<{ candles: Candle[] }>(`/api/candles?symbol=${encodeURIComponent("NSE:NIFTY 50")}&tf=${tf}&from=${to - years * 365 * 86400}&to=${to}`);
    },
  });
  const values = useMemo(() => {
    const at = new Map(bench.data?.candles.map((c) => [c.time, c.close]));
    const input = needBench ? candles.map((c) => ({ ...c, bench: at.get(c.time) })) : candles;
    return insts.map((n) => REGISTRY[n.id].compute(input, n.params));
  }, [candles, insts, needBench, bench.data]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTf = params.get("tf");
    if (requestedTf === "1W" || requestedTf === "1M") setTf(requestedTf);
    setWatch(!isPhone() && localStorage.getItem("watch") !== "0");
    setTheme(localStorage.getItem("theme") ?? "dark");
  }, []);

  useEffect(() => { const t = setTimeout(() => setTerm(q), 200); return () => clearTimeout(t); }, [q]);

  // Writes only what differs between two states, one request at a time so they cannot overtake each other.
  const sync = useCallback((from: Drawing[], to: Drawing[]) => {
    const [exchange, ticker] = symbolRef.current.split(":");
    const old = new Map(from.map((d) => [d.id, JSON.stringify(d)]));
    const gone = from.filter((d) => !to.some((x) => x.id === d.id)).map((d) => d.id);
    const rows = to.filter((d) => d.type !== "measure" && old.get(d.id) !== JSON.stringify(d))
      .map((d) => ({ id: d.id, exchange, ticker, type: d.type, points: d.points, style: { text: d.text, color: d.color, width: d.width, dash: d.dash, off: d.off } }));
    writes.current = writes.current.then(async () => {
      const db = createClient().from("drawings");
      if (gone.length && (await db.delete().in("id", gone)).error) setNote("Could not delete the drawing");
      if (rows.length && (await createClient().from("drawings").upsert(rows)).error) setNote("Could not save the drawing");
    }).catch(() => setNote("Could not save the drawing"));
  }, []);
  const commit = useCallback(() => {
    const prim = api.current?.prim;
    if (!prim) return;
    const next = structuredClone(prim.drawings);
    past.current = [...past.current.slice(-49), saved.current]; future.current = [];
    sync(saved.current, next); saved.current = next;
    setList((l) => l && [...next]);
  }, [sync]);

  useEffect(() => {
    const chart = createChart(box.current!, { autoSize: true, crosshair: { mode: 0 }, timeScale: { rightOffset: 6 },
      rightPriceScale: { scaleMargins: { top: 0.08, bottom: 0.22 } },
      layout: { background: { color: "#131722" }, textColor: "#d1d4dc" },
      grid: { vertLines: { color: "#1f2430" }, horzLines: { color: "#1f2430" } } });
    const price = chart.addSeries(CandlestickSeries, {});
    const volume = chart.addSeries(HistogramSeries, { priceScaleId: "", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    const prim = new DrawingsPrimitive();
    price.attachPrimitive(prim);
    const at = (p: { time?: unknown; point?: { x: number; y: number } }): Pt | undefined => {
      const y = p.point && api.current ? api.current.price.coordinateToPrice(p.point.y) : null;
      return p.time !== undefined && y !== null ? { time: p.time as number, price: y } : undefined;
    };
    chart.subscribeCrosshairMove((p) => {
      setHover(p.time as number | undefined);
      const t = toolRef.current, pt = at(p);
      if (t && pt && pend.current.length) prim.preview = { id: "preview", type: t, points: [...pend.current, pt] };
      else prim.preview = undefined;
      prim.update();
    });
    const place = (t: Tool, points: Pt[]) => {
      pend.current = []; prim.preview = undefined;
      if (!opts.current.keep) { toolRef.current = null; setTool(null); }
      let text: string | undefined;
      if (t === "text" || t === "note" || t === "callout") { text = prompt("Text")?.trim(); if (!text) { prim.update(); return; } }
      if (t === "emoji") text = emojiRef.current;
      prim.drawings.push({ id: crypto.randomUUID(), type: t, points, text }); prim.update();
      commit();
    };
    finish.current = () => {
      if (toolRef.current !== "path") return;
      const pts = pend.current.filter((p, k, a) => !k || p.time !== a[k - 1].time || p.price !== a[k - 1].price);
      if (pts.length > 1) place("path", pts);
    };
    chart.subscribeClick((p) => {
      const t = toolRef.current, pt = at(p);
      if (!t || !pt || t === "brush") return;
      pend.current.push(opts.current.magnet ? prim.magnet(pt) : pt);
      if (pend.current.length < POINTS[t]) return;
      place(t, pend.current);
    });
    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (r && r.from < 10) loadMore.current(); });
    const el = box.current!;
    let drag: { d: Drawing; handle: number; x: number; y: number; from: { x: number | null; y: number | null }[]; moved: boolean } | undefined;
    const pos = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    let stroke: Pt[] | undefined;
    const dbl = () => finish.current();
    el.addEventListener("dblclick", dbl);
    const down = (e: PointerEvent) => {
      if (toolRef.current === "brush" && e.button === 0) {
        stroke = [];
        chart.applyOptions({ handleScroll: false, handleScale: false });
        return;
      }
      if (toolRef.current || e.button !== 0) return;
      const { x, y } = pos(e), h = prim.hit(x, y);
      prim.selected = h?.d.id; prim.update(); setSel(h ? { ...h.d } : null);
      if (!h || opts.current.locked) return;
      drag = { ...h, x, y, from: h.d.points.map((p) => prim.xy(p)), moved: false };
      chart.applyOptions({ handleScroll: false, handleScale: false });
    };
    const move = (e: PointerEvent) => {
      if (stroke) {
        const { x, y } = pos(e), time = chart.timeScale().coordinateToTime(x), price = api.current?.price.coordinateToPrice(y);
        if (time !== null && price != null) { stroke.push({ time: time as number, price }); prim.preview = { id: "preview", type: "brush", points: stroke }; prim.update(); }
        return;
      }
      if (!drag || !api.current) return;
      const { x, y } = pos(e), { d, handle, from } = drag;
      d.points = d.points.map((p, k) => {
        if (handle >= 0 && handle !== k) return p;
        const o = from[k];
        const nx = handle >= 0 ? x : o.x === null ? null : o.x + x - drag!.x;
        const ny = handle >= 0 ? y : o.y === null ? null : o.y + y - drag!.y;
        const time = nx === null ? null : chart.timeScale().coordinateToTime(nx);
        const price = ny === null ? null : api.current!.price.coordinateToPrice(ny);
        const q = { time: (time as number | null) ?? p.time, price: price ?? p.price };
        return opts.current.magnet && handle >= 0 ? prim.magnet(q) : q;
      });
      drag.moved = true; prim.update();
    };
    const up = () => {
      if (stroke) {
        if (stroke.length > 1) place("brush", stroke);
        stroke = undefined; prim.preview = undefined;
        chart.applyOptions({ handleScroll: true, handleScale: true });
      }
      if (!drag) return;
      if (drag.moved) commit();
      drag = undefined;
      chart.applyOptions({ handleScroll: true, handleScale: true });
    };
    el.addEventListener("pointerdown", down, true);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    api.current = { chart, price: price as ISeriesApi<SeriesType>, volume, kind: "Candles", prim };
    const onKey = (e: KeyboardEvent) => { if (e.key === "/") { e.preventDefault(); input.current?.focus(); } };
    addEventListener("keydown", onKey);
    return () => { el.removeEventListener("dblclick", dbl); el.removeEventListener("pointerdown", down, true); removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("keydown", onKey); chart.remove(); api.current = null; };
  }, [commit]);

  useEffect(() => { loadMore.current = () => { if (replay === null && !isFetching && !error && years < 30) setYears(Math.min(30, years + 3)); }; }, [isFetching, error, years, replay]);

  const applyRange = useCallback((label: string, list: Candle[]) => {
    const last = list.at(-1);
    if (!last) return;
    const cutoff = label === "YTD" ? Date.UTC(new Date(last.time * 1000).getUTCFullYear(), 0, 1) / 1000 : last.time - (RANGES[label] - 1) * 86400;
    const i = list.findIndex((c) => c.time >= cutoff);
    api.current?.chart.timeScale().setVisibleLogicalRange({ from: i - 0.5, to: list.length - 0.5 });
  }, []);

  useEffect(() => {
    if (!api.current || !data) return;
    const a = api.current;
    const { chart, volume } = a;
    const list = candles;
    if (a.kind !== type) {
      chart.removeSeries(a.price);
      a.price = makeSeries(chart, type, list[0]?.close ?? 0);
      a.kind = type;
      a.price.attachPrimitive(a.prim);
    }
    a.prim.times = list.map((c) => c.time);
    a.prim.bars = list;
    a.prim.update();
    const src = type === "Heikin Ashi" ? heikinAshi(list) : list;
    const rows = ["Line", "Area", "Baseline"].includes(type) ? src.map((c) => ({ time: c.time as UTCTimestamp, value: c.close })) : src.map((c) => ({ ...c, time: c.time as UTCTimestamp }));
    a.price.setData(rows as never); // row shape depends on the series type chosen above
    volume.setData(list.map((c) => ({ time: c.time as UTCTimestamp, value: c.volume, color: c.close >= c.open ? "#26a69a66" : "#ef535066" })));
    if (isPlaceholderData) return;
    if (shown.current !== `${symbol}|${tf}`) {
      shown.current = `${symbol}|${tf}`;
      chart.priceScale("right").applyOptions({ autoScale: true });
      chart.timeScale().setVisibleLogicalRange({ from: list.length - 150, to: list.length });
    }
    if (pending.current) { applyRange(pending.current, list); pending.current = null; }
  }, [data, candles, symbol, isPlaceholderData, tf, applyRange, type]);

  useEffect(() => {
    const a = api.current;
    if (!a) return;
    const made: ISeriesApi<SeriesType>[] = [];
    let pane = 0;
    insts.forEach((n, k) => {
      const def = REGISTRY[n.id];
      if (def.placement === "pane") pane++;
      const at = def.placement === "pane" ? pane : 0; // price overlays always share the candle panel
      def.outputs.forEach((o, j) => {
        const base = { color: n.colors?.[j] ?? o.color, visible: !n.off, lastValueVisible: false, priceLineVisible: false };
        const s = (o.style === "histogram" ? a.chart.addSeries(HistogramSeries, base, at) : a.chart.addSeries(LineSeries, { ...base, lineWidth: (n.width ?? 1) as 1 | 2 | 3 | 4, ...(o.style === "dots" && { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1 + (n.width ?? 1) }) }, at)) as ISeriesApi<SeriesType>;
        s.setData(candles.map((c, i) => { const v = values[k][j][i]; return v === undefined ? { time: c.time as UTCTimestamp } : { time: c.time as UTCTimestamp, value: v }; }) as never);
        if (j === 0) def.levels?.forEach((price) => s.createPriceLine({ price, color: "#555", lineStyle: 2, axisLabelVisible: false }));
        made.push(s);
      });
    });
    if (pane > 0) a.chart.panes()[0]?.setStretchFactor(3);
    return () => made.forEach((s) => { try { a.chart.removeSeries(s); } catch { /* chart already disposed */ } });
  }, [candles, insts, values]);

  useEffect(() => {
    symbolRef.current = symbol;
    let stale = false;
    if (api.current) { api.current.prim.set([]); api.current.prim.select(); api.current.prim.update(); }
    saved.current = []; past.current = []; future.current = [];
    const [exchange, ticker] = symbol.split(":");
    createClient().from("drawings").select("id,type,points,style").eq("exchange", exchange).eq("ticker", ticker).order("created_at").then(({ data }) => {
      if (stale || !api.current) return;
      api.current.prim.drawings = ((data ?? []) as (Drawing & { style?: { text?: string; color?: string; width?: number; dash?: boolean } })[]).map((d) => ({ id: d.id, type: d.type, points: d.points, ...d.style }));
      saved.current = structuredClone(api.current.prim.drawings); past.current = []; future.current = [];
      setList((l) => l && [...saved.current]);
      api.current.prim.update();
    });
    return () => { stale = true; };
  }, [symbol]);

  useEffect(() => { if (api.current) { api.current.prim.hidden = hide; api.current.prim.update(); } }, [hide]);

  const pickTool = (t: Tool | null) => { toolRef.current = t; pend.current = []; if (api.current) api.current.prim.preview = undefined; setTool(t); };
  const step = useCallback((back: boolean) => {
    const prim = api.current?.prim, state = (back ? past : future).current.pop();
    if (!prim || !state) return;
    (back ? future : past).current.push(saved.current);
    sync(saved.current, state); saved.current = state;
    prim.set(structuredClone(state)); prim.select(); setSel(null); prim.update();
    setList((l) => l && [...state]);
  }, [sync]);
  const undo = useCallback(() => step(true), [step]);
  const redo = useCallback(() => step(false), [step]);
  const remove = useCallback((id?: string) => {
    const prim = api.current?.prim;
    if (!prim || opts.current.locked) return;
    const target = id ?? prim.selected ?? prim.drawings.at(-1)?.id;
    prim.set(prim.drawings.filter((d) => d.id !== target));
    prim.select(); setSel(null); prim.update(); commit();
  }, [commit]);
  useEffect(() => { api.current?.prim.select(); }, [symbol]);
  const restyle = (patch: Partial<Drawing>, id = api.current?.prim.selected) => {
    const d = api.current?.prim.drawings.find((x) => x.id === id);
    if (!d) return;
    Object.assign(d, patch); api.current!.prim.update();
    if (sel?.id === d.id) setSel({ ...d });
    commit();
  };
  const pick = (d: Drawing) => { api.current?.prim.select(d.id); api.current?.prim.update(); setSel({ ...d }); };
  const addTemplate = () => {
    const name = prompt("Template name")?.trim();
    if (!name || !sel) return;
    const next = [...tpls.filter((t) => t.name !== name), { name, color: sel.color, width: sel.width, dash: sel.dash }];
    setTpls(next); localStorage.setItem("draw-templates", JSON.stringify(next));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === "Escape") pickTool(null);
      if (e.key === "Delete" || e.key === "Backspace") remove();
      if (e.key === "Enter") finish.current();
      if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); undo(); }
      if ((e.ctrlKey || e.metaKey) && e.key === "y") { e.preventDefault(); redo(); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [undo, redo, remove]);

  const shot = () => {
    api.current?.chart.takeScreenshot().toBlob((b) => {
      if (!b) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(b);
      link.download = `${symbol.replace(":", "-")}.png`;
      link.click();
    });
  };

  useEffect(() => { api.current?.chart.priceScale("right").applyOptions({ mode: scale, autoScale: true }); }, [scale]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
    const light = theme === "light", grid = light ? "#e0e3eb" : "#1f2430";
    api.current?.chart.applyOptions({ layout: { background: { color: light ? "#ffffff" : "#131722" }, textColor: light ? "#131722" : "#d1d4dc" }, grid: { vertLines: { color: grid }, horzLines: { color: grid } } });
  }, [theme]);

  const pickTf = (t: Timeframe) => { setReplay(null); setTf(t); setYears(START[t]); history.replaceState(null, "", `?tf=${t}`); };
  const pickRange = (label: string) => {
    const need = label === "All" ? 30 : label === "5Y" ? 6 : 2;
    if (need > years) { pending.current = label; setYears(need); } else applyRange(label, candles);
  };

  useEmbed(api, symbol, { tf, type, scale, insts }, (p) => {
    if (p.tf && p.tf !== tf) pickTf(p.tf as Timeframe);
    if (p.type) setType(p.type as (typeof TYPES)[number]);
    if (p.scale !== undefined) setScale(p.scale);
    if (p.insts) { setInsts(p.insts); nextUid.current = Math.max(0, ...p.insts.map((n) => n.uid)) + 1; }
  });

  const tools = useChartTools(api, { symbol, tf, type, theme, candles, total: data?.candles.length ?? 0, scale, setScale, replay, setReplay });

  let i = candles.findIndex((c) => c.time === hover);
  if (i < 0) i = candles.length - 1;
  const bar = candles[i];
  const change = bar && i > 0 ? bar.close - candles[i - 1].close : 0;
  const btn = "rounded px-2 py-1 hover:bg-[var(--hover)]";

  return (
    <main data-more={more || undefined} data-draw={draw || undefined} className="flex h-dvh flex-col gap-1 bg-[var(--gap)] text-[13px]">
      <header className="app-header flex flex-wrap items-center gap-2 bg-[var(--bg)] px-2 py-1">
        <div className="relative">
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search symbol ( / )" aria-label="Search symbol" className="rounded border border-[var(--line)] bg-transparent px-2 py-1" />
          {q && (
            <ul className="absolute z-10 w-72 rounded border border-[var(--line)] bg-[var(--panel)]">
              {results.data?.map((s) => (
                <li key={s.exchange + s.ticker}><Link onClick={(e) => { onOpenChart(e, s.exchange, s.ticker, tf); setQ(""); }} className="block px-2 py-1 hover:bg-[var(--hover)]" href={`/chart/${s.exchange}:${encodeURIComponent(s.ticker)}?tf=${tf}`}>{s.ticker} <span className="opacity-60">{s.name} · {s.exchange}</span></Link></li>
              ))}
              {results.data?.length === 0 && <li className="px-2 py-1">No matching symbol</li>}
            </ul>
          )}
        </div>
        <strong>{symbol}</strong>
        {(["1D", "1W", "1M"] as const).map((t) => <button key={t} aria-pressed={t === tf} onClick={() => pickTf(t)} className={`${btn} ${t === tf ? "bg-[var(--hover)] text-[var(--accent)]" : ""}`}>{t}</button>)}
        <select aria-label="Chart type" value={type} onChange={(e) => setType(e.target.value as (typeof TYPES)[number])} className="rounded border border-[var(--line)] bg-[var(--bg)] px-1 py-1">
          {TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <button aria-pressed={panel} onClick={() => setPanel(!panel)} className={`${btn} ${panel ? "bg-[var(--hover)] text-[var(--accent)]" : ""}`}>Indicators</button>
        <button title="Switch light / dark theme" aria-label="Switch light or dark theme" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className={btn}>{theme === "dark" ? "☀" : "☾"}</button>
        <button onClick={shot} className={btn}>PNG</button>
        <button aria-pressed={watch} onClick={() => { localStorage.setItem("watch", watch ? "0" : "1"); setWatch(!watch); }} className={`${btn} ${watch ? "bg-[var(--hover)] text-[var(--accent)]" : ""}`}>Watchlist</button>
        {!embedded() && tools}
        {!embedded() && <a href={`/multi?s=${encodeURIComponent(symbol)}`} className={btn}>Layouts</a>}
        <span className="ml-auto">{exchange === "GLOBAL" ? "Global market" : `${exchange} ${status}`}</span>
        {data && <span className="opacity-70">{data.provider === "mock" ? "Mock data" : "Delayed"}, as of {new Date(data.asOf).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</span>}
      </header>
      {(tool || note) && <p>{tool && <span className="opacity-70">{TOOLS[tool].name}: click {POINTS[tool]} point{POINTS[tool] > 1 ? "s" : ""} on the chart (Esc cancels)</span>}{note && <span role="alert" className="text-red-400"> {note}</span>}</p>}
      {panel && (
        <section aria-label="Indicators" className="fixed left-14 top-24 z-30 flex max-h-[75vh] w-72 flex-col gap-1 overflow-y-auto rounded border border-[var(--line)] bg-[var(--panel)] p-2 shadow-lg">
          <div className="flex justify-between"><strong>Indicators</strong><button aria-label="Close indicators" onClick={() => setPanel(false)}>✕</button></div>
          <IndicatorTemplates insts={insts} onApply={(t) => { setInsts(t); nextUid.current = Math.max(0, ...t.map((n) => n.uid)) + 1; }} />
          <p className="text-xs text-[var(--muted)]">Click an indicator’s name on the chart to change its settings.</p>
          <div className="flex shrink-0 flex-col">
            {Object.values(REGISTRY).map((d) => (
              <button key={d.id} className={`${btn} text-left`} onClick={() => setInsts([...insts, { uid: nextUid.current++, id: d.id, params: Object.fromEntries(d.params.map((p) => [p.key, p.default])) }])}>+ {d.name}</button>
            ))}
          </div>
        </section>
      )}
      {error && <p role="alert" className="text-red-400">{error.message}</p>}
      {data && !candles.length && <p>No data for this range.</p>}
      {bar && (
        <p>O {inr.format(bar.open)} H {inr.format(bar.high)} L {inr.format(bar.low)} C {inr.format(bar.close)}{" "}
          <span className={change < 0 ? "text-red-400" : "text-teal-400"}>{inr.format(change)} ({(i > 0 ? (change / candles[i - 1].close) * 100 : 0).toFixed(2)}%)</span>
          {bar.volume > 0 && ` Vol ${compact.format(bar.volume)}`}</p>
      )}
      <div className="flex min-h-0 flex-1 gap-1">
        <nav aria-label="Drawing tools" className="app-tools flex w-12 shrink-0 flex-col items-center gap-0.5 overflow-y-auto bg-[var(--bg)] py-1">
          <ToolButton label="Cursor" icon={ICONS.cursor} on={!tool} onClick={() => pickTool(null)} />
          {GROUPS.map((g) => (
            <div key={g[0]} className="flex w-full flex-col items-center gap-0.5">
              <hr className="my-1 w-8 border-[var(--line)]" />
              {g.map((t) => <ToolButton key={t} label={TOOLS[t].name} icon={ICONS[t]} on={tool === t} onClick={() => (t === "emoji" ? setEmojis(!emojis) : pickTool(tool === t ? null : t))} />)}
            </div>
          ))}
          <hr className="my-1 w-8 border-[var(--line)]" />
          <ToolButton label={hide ? "Show drawings" : "Hide drawings"} icon={hide ? ICONS.eyeoff : ICONS.eye} on={hide} onClick={() => setHide(!hide)} />
          <ToolButton label="Delete selected or last drawing (Del)" icon={ICONS.trash} on={false} onClick={() => remove()} />
          <ToolButton label="Undo (Ctrl+Z)" icon={<span className="text-lg">↶</span>} on={false} onClick={undo} />
          <ToolButton label="Object list" icon={<span className="text-lg">☰</span>} on={!!list} onClick={() => { try { setTpls(JSON.parse(localStorage.getItem("draw-templates") ?? "[]")); } catch {} setList(list ? null : [...saved.current]); }} />
          <ToolButton label="Redo (Ctrl+Y)" icon={<span className="text-lg">↷</span>} on={false} onClick={redo} />
          <ToolButton label="Magnet" icon={<span className="text-lg">🧲</span>} on={magnet} onClick={() => setMagnet(!magnet)} />
          <ToolButton label="Stay in drawing mode" icon={<span className="text-lg">✎</span>} on={keep} onClick={() => setKeep(!keep)} />
          <ToolButton label="Lock all drawings" icon={<span className="text-lg">{locked ? "🔒" : "🔓"}</span>} on={locked} onClick={() => setLocked(!locked)} />
        </nav>
        {sel && (
          <div role="toolbar" aria-label="Drawing style" className="fixed left-16 top-28 z-30 flex items-center gap-2 rounded border border-[var(--line)] bg-[var(--panel)] px-2 py-1">
            <span>{TOOLS[sel.type].name}</span>
            <input type="color" aria-label="Colour" value={sel.color ?? "#2962ff"} onChange={(e) => restyle({ color: e.target.value })} className="h-6 w-8 bg-transparent" />
            <select aria-label="Line width" value={sel.width ?? 1.5} onChange={(e) => restyle({ width: Number(e.target.value) })} className="bg-[var(--panel)]">{[1, 1.5, 2, 3, 4].map((n) => <option key={n} value={n}>{n}px</option>)}</select>
            <label><input type="checkbox" checked={!!sel.dash} onChange={(e) => restyle({ dash: e.target.checked })} /> Dashed</label>
            <select aria-label="Apply template" value="" onFocus={() => { try { setTpls(JSON.parse(localStorage.getItem("draw-templates") ?? "[]")); } catch {} }} onChange={(e) => { const t = tpls.find((x) => x.name === e.target.value); if (t) restyle({ color: t.color, width: t.width, dash: t.dash }); }} className="bg-[var(--panel)]"><option value="">Template</option>{tpls.map((t) => <option key={t.name}>{t.name}</option>)}</select>
            <button onClick={addTemplate} className="px-1">Save template</button>
            <button onClick={() => remove()} className="px-1">Delete</button>
          </div>
        )}
        {list && (
          <div role="dialog" aria-label="Object list" className="fixed left-16 top-40 z-30 max-h-72 w-60 overflow-auto rounded border border-[var(--line)] bg-[var(--panel)] p-1">
            {!list.length && <p className="p-2">No drawings yet</p>}
            {list.map((d) => (
              <div key={d.id} className="flex items-center gap-1">
                <button onClick={() => pick(d)} className="flex-1 truncate px-2 py-1 text-left hover:bg-[var(--hover)]">{TOOLS[d.type].name} {d.text}</button>
                <button aria-label={d.off ? "Show" : "Hide"} onClick={() => restyle({ off: !d.off }, d.id)}>{d.off ? "🚫" : "👁"}</button>
                <button aria-label="Delete" onClick={() => remove(d.id)} className="px-1">×</button>
              </div>
            ))}
          </div>
        )}
        {emojis && (
          <div role="dialog" aria-label="Pick an emoji" className="fixed left-16 top-40 z-30 grid w-80 grid-cols-8 gap-1 rounded border border-[var(--line)] bg-[var(--panel)] p-2 text-xl">
            {EMOJIS.map((e) => <button key={e} onClick={() => { emojiRef.current = e; setEmojis(false); pickTool("emoji"); }} className="rounded hover:bg-[var(--hover)]">{e}</button>)}
          </div>
        )}
        <div className="relative min-h-0 min-w-0 flex-1 bg-[var(--bg)]">
          <div ref={box} className="h-full w-full" />
          {!embedded() && <FavoriteTools tool={tool} onPick={pickTool} />}
          <IndicatorLegend insts={insts} onChange={setInsts} values={insts.map((_, k) => values[k].map((r) => (r[i] === undefined ? "–" : inr.format(r[i] as number))))} />
        </div>
        {watch && !embedded() && <Watchlist symbol={symbol} tf={tf} />}
      </div>
      <footer className="app-range flex flex-wrap gap-1 bg-[var(--bg)] px-2 py-0.5">{Object.keys(RANGES).map((r) => <button key={r} onClick={() => pickRange(r)} className={btn}>{r}</button>)}
        <button onClick={() => api.current?.chart.priceScale("right").applyOptions({ autoScale: true })} className={`${btn} ml-auto`}>Auto fit</button>
        <select aria-label="Price scale" value={scale} onChange={(e) => setScale(Number(e.target.value))} className="rounded border border-[var(--line)] bg-[var(--bg)] px-1 py-1"><option value={0}>Normal</option><option value={1}>Log</option><option value={2}>Percent</option><option value={3}>Indexed to 100</option></select>
      </footer>
      {!embedded() && (
        <nav aria-label="Sections" className="app-bar">
          <button aria-pressed={watch} onClick={() => setWatch(!watch)}>☰<br />Watchlist</button>
          <button onClick={() => { setWatch(false); setPanel(false); setDraw(false); setMore(false); }}>📈<br />Chart</button>
          <button aria-pressed={draw} onClick={() => { setWatch(false); setDraw(!draw); }}>✎<br />Draw</button>
          <button aria-pressed={panel} onClick={() => { setWatch(false); setPanel(!panel); }}>ƒx<br />Indicators</button>
          <button aria-pressed={more} onClick={() => { setWatch(false); setMore(!more); }}>⋯<br />More</button>
        </nav>
      )}
    </main>
  );
}
