"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { PaneState } from "@/components/chart/embed";

type Sync = { symbol: boolean; interval: boolean; cross: boolean; time: boolean };
type Layout = { n: number; sync: Sync; panes: (PaneState & { symbol: string })[] };
const url = (s: string) => `/chart/${encodeURIComponent(s)}`;
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") as T; } catch { return d; } };

function Multi() {
  const [layout, setLayout] = useState<Layout>(() => {
    const s = new URLSearchParams(location.search).get("s") ?? "NSE:RELIANCE";
    return read("layout-auto", { n: 2, sync: { symbol: false, interval: false, cross: true, time: false }, panes: [0, 1, 2, 3].map(() => ({ symbol: s })) });
  });
  const [saved, setSaved] = useState<Record<string, Layout>>(() => read("layouts", {}));
  const [version, setVersion] = useState(0);
  const frames = useRef<(HTMLIFrameElement | null)[]>([]);
  const ref = useRef(layout);
  useEffect(() => { ref.current = layout; localStorage.setItem("layout-auto", JSON.stringify(layout)); }, [layout]);

  useEffect(() => {
    const on = (e: MessageEvent) => {
      const i = frames.current.findIndex((f) => f?.contentWindow === e.source);
      if (i < 0 || e.origin !== location.origin) return;
      const m = e.data, l = ref.current;
      const send = (j: number, msg: object) => frames.current[j]?.contentWindow?.postMessage(msg, location.origin);
      const others = () => frames.current.map((f, j) => (f && j !== i ? j : -1)).filter((j) => j >= 0);
      if (m.k === "ready") send(i, { k: "set", state: l.panes[i] });
      if ((m.k === "cross" && l.sync.cross) || (m.k === "range" && l.sync.time)) others().forEach((j) => send(j, m));
      if (m.k !== "state" && m.k !== "ready") return;
      const panes = l.panes.map((p) => ({ ...p }));
      const symbolChanged = panes[i].symbol !== m.symbol;
      const tfChanged = m.state && panes[i].tf !== m.state.tf;
      panes[i] = { ...panes[i], ...m.state, symbol: m.symbol };
      if (symbolChanged && l.sync.symbol) others().forEach((j) => { panes[j].symbol = m.symbol; frames.current[j]!.contentWindow?.location.replace(url(m.symbol)); });
      if (tfChanged && l.sync.interval) others().forEach((j) => { panes[j].tf = m.state.tf; send(j, { k: "set", state: panes[j] }); });
      ref.current = { ...l, panes };
      setLayout(ref.current);
    };
    addEventListener("message", on);
    return () => removeEventListener("message", on);
  }, []);

  const store = (next: Record<string, Layout>) => { setSaved(next); localStorage.setItem("layouts", JSON.stringify(next)); };
  const btn = "rounded px-2 py-1 hover:bg-[var(--hover)]";
  return (
    <main className="flex h-dvh flex-col gap-1 bg-[var(--gap)] text-[13px]">
      <header className="flex flex-wrap items-center gap-2 bg-[var(--bg)] px-2 py-1">
        <a href={url(layout.panes[0].symbol)} className={btn}>← Single chart</a>
        {[1, 2, 3, 4].map((n) => <button key={n} aria-pressed={layout.n === n} onClick={() => setLayout({ ...layout, n })} className={`${btn} ${layout.n === n ? "bg-[var(--hover)] text-[var(--accent)]" : ""}`}>{n}</button>)}
        <span className="text-[var(--muted)]">Sync:</span>
        {(Object.keys(layout.sync) as (keyof Sync)[]).map((k) => (
          <label key={k}><input type="checkbox" checked={layout.sync[k]} onChange={(e) => setLayout({ ...layout, sync: { ...layout.sync, [k]: e.target.checked } })} /> {k === "cross" ? "crosshair" : k}</label>
        ))}
        <select aria-label="Open layout" value="" onChange={(e) => { const l = saved[e.target.value]; if (l) { ref.current = l; setLayout(l); setVersion(version + 1); } }} className="ml-auto rounded border border-[var(--line)] bg-[var(--bg)] px-1 py-1">
          <option value="">Open layout</option>{Object.keys(saved).map((n) => <option key={n}>{n}</option>)}
        </select>
        <button className={btn} onClick={() => { const name = prompt("Layout name")?.trim(); if (name) store({ ...saved, [name]: layout }); }}>Save layout</button>
        <button className={btn} onClick={() => { const name = prompt("Name of the layout to delete")?.trim(); if (name && saved[name]) store(Object.fromEntries(Object.entries(saved).filter(([k]) => k !== name))); }}>Delete layout</button>
      </header>
      <div className={`grid min-h-0 flex-1 gap-1 ${layout.n === 1 ? "" : "md:grid-cols-2"} ${layout.n > 2 ? "grid-rows-2" : ""}`}>
        {layout.panes.slice(0, layout.n).map((p, i) => (
          <Pane key={`${version}-${i}`} symbol={p.symbol} span={layout.n === 3 && i === 0} attach={(el) => { frames.current[i] = el; }} />
        ))}
      </div>
    </main>
  );
}

/** The address is fixed when the pane opens; later symbol changes happen inside the frame. */
function Pane({ symbol, span, attach }: { symbol: string; span: boolean; attach: (el: HTMLIFrameElement | null) => void }) {
  const [src] = useState(() => url(symbol));
  return <iframe ref={attach} src={src} title={`Chart ${symbol}`} className={`h-full w-full border-0 bg-[var(--bg)] ${span ? "row-span-2" : ""}`} />;
}

const Screen = dynamic(() => Promise.resolve(Multi), { ssr: false });
export default function Page() { return <Screen />; }
