"use client";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { reorder } from "@/lib/watchlist/order";
import { parseSymbols } from "@/lib/watchlist/parse";
import type { Candle, SymbolInfo } from "@/lib/data/provider";
import { createClient } from "@/lib/supabase/client";

type List = { id: string; name: string; favorite: boolean };
type SortCol = "symbol" | "last" | "chg";
type Item = { id: string; exchange: string; ticker: string; flag: string | null; position: number };
const FLAGS = ["#ef5350", "#ff9800", "#f7c948", "#26a69a", "#2962ff", "#a78bfa"];
const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ib = "rounded px-2 py-1 hover:bg-[var(--hover)]";
const mi = "block w-full px-3 py-1.5 text-left hover:bg-[var(--hover)] disabled:opacity-40";
const cols = "grid grid-cols-[minmax(0,1fr)_5rem_4rem_4rem] items-center gap-1 pl-3 pr-2 text-right tabular-nums";
const tone = (n: number) => (n < 0 ? "text-[var(--down)]" : "text-[var(--up)]");

/** Coloured initials in place of a company logo; the same ticker always gets the same colour. */
function Logo({ ticker }: { ticker: string }) {
  const hue = [...ticker].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white" style={{ background: `hsl(${hue} 55% 42%)` }}>{ticker.slice(0, 2)}</span>;
}

export default function Watchlist({ symbol, tf }: { symbol: string; tf: string }) {
  const qc = useQueryClient();
  const [exchange, ticker] = symbol.split(":");
  const [active, setActiveRaw] = useState<string | undefined>(undefined);
  const setActive = (id?: string) => { setActiveRaw(id); if (id) localStorage.setItem("wl-active", id); else localStorage.removeItem("wl-active"); };
  const [imp, setImp] = useState(false);
  const [paste, setPaste] = useState("");
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState<"add" | "more">();
  const [width, setWidth] = useState(320);
  const [flagFor, setFlagFor] = useState<string>();
  const [target, setTarget] = useState<string>(); // section that new symbols are added to
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [sort, setSort] = useState<{ col: SortCol; dir: 1 | -1 } | null>(null);
  const [dragId, setDragId] = useState<string>();
  const [over, setOver] = useState<string>();
  const router = useRouter();
  const [picked, setPicked] = useState<{ list?: string; ids: string[] }>({ ids: [] });
  const [anchor, setAnchor] = useState<string>();
  const [copied, setCopied] = useState("");
  useEffect(() => {
    setActiveRaw(localStorage.getItem("wl-active") ?? undefined);
    setWidth(Number(localStorage.getItem("wl-width")) || 320);
    try {
      const saved = JSON.parse(localStorage.getItem("wl-collapsed") ?? "[]");
      if (Array.isArray(saved)) setCollapsed(new Set(saved.filter((v): v is string => typeof v === "string")));
    } catch {
      setCollapsed(new Set());
    }
  }, []);
  const cycle = (col: SortCol) => setSort(sort?.col !== col ? { col, dir: 1 } : sort.dir === 1 ? { col, dir: -1 } : null);
  const arrow = (c: SortCol) => (sort?.col === c ? (sort.dir === 1 ? " ▲" : " ▼") : "");
  const toggle = (id: string) => { const n = new Set(collapsed); if (!n.delete(id)) n.add(id); setCollapsed(n); localStorage.setItem("wl-collapsed", JSON.stringify([...n])); };

  const lists = useQuery({
    queryKey: ["wl-lists"],
    queryFn: async () => {
      const res = await createClient().from("watchlists").select("id,name,favorite").order("favorite", { ascending: false }).order("created_at");
      if (res.error) throw new Error(res.error.message);
      let data = res.data as List[];
      if (!data.length) { // first run: create the default list and adopt items saved before lists existed
        const made = await createClient().from("watchlists").insert({ name: "Watchlist 1" }).select("id,name,favorite").single();
        if (made.error) throw new Error(made.error.message);
        await createClient().from("watchlist_items").update({ watchlist_id: made.data.id }).is("watchlist_id", null);
        data = [made.data as List];
      }
      return data;
    },
  });
  const current = lists.data?.some((l) => l.id === active) ? active : lists.data?.[0]?.id;
  const itemsQ = useQuery({
    queryKey: ["wl-items", current], enabled: !!current,
    queryFn: async () => {
      const { data, error } = await createClient().from("watchlist_items").select("id,exchange,ticker,flag,position").eq("watchlist_id", current).order("position").order("created_at");
      if (error) throw new Error(error.message);
      return data as Item[];
    },
  });
  const items = itemsQ.data ?? [];
  const symItems = items.filter((w) => w.exchange !== "#");
  const found = useQuery({ queryKey: ["wl-search", q.trim()], enabled: !!q.trim(), queryFn: async () => (await fetch(`/api/symbols/search?q=${encodeURIComponent(q.trim())}`)).json() as Promise<SymbolInfo[]> });
  const quotes = useQueries({
    queries: symItems.map((w) => ({
      queryKey: ["quote", w.exchange, w.ticker], refetchInterval: 180_000,
      queryFn: async () => {
        const to = Math.floor(Date.now() / 1000) + 86400;
        const res = await fetch(`/api/candles?symbol=${encodeURIComponent(`${w.exchange}:${w.ticker}`)}&tf=1D&from=${to - 12 * 86400}&to=${to}`);
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        const c = body.candles as Candle[];
        if (!c.length) throw new Error("No data");
        return { last: c[c.length - 1].close, prev: c.at(-2)?.close, bar: c[c.length - 1] };
      },
    })),
  });

  const qMap = new Map(symItems.map((w, k) => [w.id, quotes[k]]));
  const reload = () => qc.invalidateQueries({ queryKey: ["wl-items", current] });
  /** Position for a new row: at the end, or at the end of the given section. */
  const posFor = (sid?: string) => {
    const last = items.length ? items[items.length - 1].position : 0;
    const i = sid ? items.findIndex((w) => w.id === sid) : -1;
    if (i < 0) return last + 1;
    let j = i + 1;
    while (j < items.length && items[j].exchange !== "#") j++;
    return (items[j - 1].position + (j < items.length ? items[j].position : items[j - 1].position + 2)) / 2;
  };
  const move = async (targetId: string) => {
    const moves = reorder(items, dragId ?? "", targetId);
    setDragId(undefined); setOver(undefined);
    if (!moves) return;
    await Promise.all(moves.map((m) => createClient().from("watchlist_items").update({ position: m.position }).eq("id", m.id)));
    reload();
  };
  const toggleFav = async () => {
    await createClient().from("watchlists").update({ favorite: !favNow }).eq("id", current);
    qc.invalidateQueries({ queryKey: ["wl-lists"] });
  };
  const addSection = async () => {
    const name = prompt("Section name")?.trim();
    if (!name) return;
    await createClient().from("watchlist_items").insert({ watchlist_id: current, exchange: "#", ticker: name, position: posFor() });
    reload();
  };
  const add = async (e: string, t: string) => { await createClient().from("watchlist_items").insert({ watchlist_id: current, exchange: e, ticker: t, position: posFor(target) }); setQ(""); reload(); };
  const setFlag = async (id: string, flag: string | null) => { await createClient().from("watchlist_items").update({ flag }).eq("id", id); setFlagFor(undefined); reload(); };
  const remove = async (id: string) => { await createClient().from("watchlist_items").delete().eq("id", id); reload(); };
  const importText = async (text: string) => {
    const parsed = parseSymbols(text), have = new Set(items.map((w) => w.exchange + w.ticker));
    const fresh = parsed.filter((s) => !have.has(s.exchange + s.ticker));
    if (fresh.length) {
      const { error } = await createClient().from("watchlist_items").insert(fresh.map((s, k) => ({ ...s, watchlist_id: current, position: posFor() + k })));
      if (error) { setMsg(error.message); return; }
    }
    const dup = parsed.length - fresh.length;
    setMsg(parsed.length ? `Imported ${fresh.length} symbol${fresh.length === 1 ? "" : "s"}${dup ? `, ${dup} already in the list` : ""}` : "No NSE/BSE symbols found");
    setPaste(""); reload();
  };
  const exportList = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([items.map((w) => (w.exchange === "#" ? `###${w.ticker}` : `${w.exchange}:${w.ticker}`)).join(",")], { type: "text/plain" }));
    link.download = `${lists.data?.find((l) => l.id === current)?.name ?? "watchlist"}.txt`;
    link.click();
  };
  const newList = async () => {
    const name = prompt("Watchlist name")?.trim();
    if (!name) return;
    const { data } = await createClient().from("watchlists").insert({ name }).select("id").single();
    await qc.invalidateQueries({ queryKey: ["wl-lists"] });
    if (data) setActive(data.id);
  };
  const rename = async () => {
    const name = prompt("Rename watchlist", lists.data?.find((l) => l.id === current)?.name)?.trim();
    if (!name) return;
    await createClient().from("watchlists").update({ name }).eq("id", current);
    qc.invalidateQueries({ queryKey: ["wl-lists"] });
  };
  const del = async () => {
    if (!confirm("Delete this watchlist and its symbols?")) return;
    await createClient().from("watchlists").delete().eq("id", current);
    setActive(undefined);
    qc.invalidateQueries({ queryKey: ["wl-lists"] });
  };
  const val = (w: Item): string | number | undefined => {
    const d = qMap.get(w.id)?.data;
    return sort?.col === "symbol" ? w.ticker : sort?.col === "last" ? d?.last : d?.prev ? ((d.last - d.prev) / d.prev) * 100 : undefined;
  };
  const ordered = (rows: Item[]) => !sort ? rows : [...rows].sort((x, y) => {
    const a = val(x), b = val(y);
    if (a === undefined || b === undefined) return a === b ? 0 : a === undefined ? 1 : -1; // no quote yet: last
    return (typeof a === "string" ? a.localeCompare(b as string) : a - (b as number)) * sort.dir;
  });
  // Sorting works inside each section; sections stay where they are.
  const blocks: Item[][] = [[]];
  for (const w of items) { if (w.exchange === "#") blocks.push([w]); else blocks[blocks.length - 1].push(w); }
  const shown = blocks.flatMap((b) => (b[0]?.exchange === "#" ? [b[0], ...(collapsed.has(b[0].id) ? [] : ordered(b.slice(1)))] : ordered(b)));
  const favNow = lists.data?.find((l) => l.id === current)?.favorite;
  const dnd = (w: Item) => ({
    draggable: !sort,
    onDragStart: (e: React.DragEvent) => { setDragId(w.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", w.id); },
    onDragOver: (e: React.DragEvent) => { if (dragId) { e.preventDefault(); setOver(w.id); } },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); move(w.id); },
    onDragEnd: () => { setDragId(undefined); setOver(undefined); },
  });
  const rows = shown.filter((w) => w.exchange !== "#");
  const chosen = picked.list === current ? rows.filter((w) => picked.ids.includes(w.id)).map((w) => w.id) : [];
  const choose = (ids: string[]) => setPicked({ list: current, ids });
  const click = (e: React.MouseEvent, id: string) => {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); choose(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]); setAnchor(id); }
    else if (e.shiftKey) {
      e.preventDefault();
      const a = Math.max(0, rows.findIndex((w) => w.id === (anchor ?? rows.find((r) => r.exchange === exchange && r.ticker === ticker)?.id))), b = rows.findIndex((w) => w.id === id);
      choose(rows.slice(Math.min(a, b), Math.max(a, b) + 1).map((w) => w.id));
    } else { choose([]); setAnchor(id); }
  };
  const bulk = async (flag: string | null | undefined) => {
    if (flag === undefined && !confirm(`Remove ${chosen.length} symbols from this list?`)) return;
    const table = createClient().from("watchlist_items");
    const { error } = await (flag === undefined ? table.delete() : table.update({ flag })).in("id", chosen);
    if (error) setCopied("Could not update the list"); else choose([]);
    reload();
  };
  const share = async (only: Item[]) => {
    const text = only.map((w) => (w.exchange === "#" ? `###${w.ticker}` : `${w.exchange}:${w.ticker}`)).join(",");
    try { await navigator.clipboard.writeText(text); setCopied("Copied. Paste it in a message to share."); } catch { setCopied("Could not copy. Use Import or export, then Export list."); }
    setTimeout(() => setCopied(""), 4000);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Escape") setPicked({ ids: [] });
      if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || !rows.length || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      const at = rows.findIndex((w) => w.exchange === exchange && w.ticker === ticker), step = e.key === "ArrowDown" ? 1 : -1;
      const next = rows[at < 0 ? 0 : (at + step + rows.length) % rows.length];
      router.push(`/chart/${next.exchange}:${encodeURIComponent(next.ticker)}?tf=${tf}`);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  const has = items.some((w) => w.exchange === exchange && w.ticker === ticker);
  const err = lists.error ?? itemsQ.error;
  const sel = items.find((w) => w.exchange === exchange && w.ticker === ticker);
  const info = sel ? qMap.get(sel.id)?.data : undefined;
  const resize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const w = Math.min(520, Math.max(280, window.innerWidth - e.clientX));
    setWidth(w); localStorage.setItem("wl-width", String(w));
  };
  const item = (label: string, run: () => void) => <button className={mi} onClick={() => { setMenu(undefined); run(); }}>{label}</button>;

  return (
    <aside style={{ width }} className="relative flex max-w-[85vw] shrink-0 flex-col overflow-hidden bg-[var(--bg)] text-[13px]">
      <div aria-hidden onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={resize} className="absolute inset-y-0 left-0 z-20 w-1 cursor-col-resize touch-none hover:bg-[var(--accent)]" />
      <div className="relative flex items-center gap-1 border-b border-[var(--line)] p-2">
        <select aria-label="Watchlist" value={current ?? ""} onChange={(e) => setActive(e.target.value)} className="min-w-0 flex-1 cursor-pointer rounded bg-[var(--bg)] py-1 text-sm font-semibold hover:bg-[var(--hover)]">
          {lists.data?.map((l) => <option key={l.id} value={l.id}>{l.favorite ? "★ " : ""}{l.name}</option>)}
        </select>
        <button title="Add symbol" aria-label="Add symbol" aria-expanded={menu === "add"} onClick={() => setMenu(menu === "add" ? undefined : "add")} className={`${ib} text-lg leading-none`}>＋</button>
        <button title="Watchlist options" aria-label="Watchlist options" aria-expanded={menu === "more"} onClick={() => setMenu(menu === "more" ? undefined : "more")} className={`${ib} text-lg leading-none`}>⋯</button>
        {menu === "more" && (
          <div className="absolute right-2 top-11 z-30 w-52 rounded-md border border-[var(--line)] bg-[var(--panel)] py-1 shadow-lg">
            {item(favNow ? "Remove from favourites" : "Add to favourites", toggleFav)}
            {item("Add section", addSection)}
            {item("Create new list", newList)}
            {item("Rename list", rename)}
            {item("Import or export", () => setImp(!imp))}
            {item("Delete list", del)}
            {item("Copy list to share", () => share(items))}
            {item("Select all symbols", () => choose(rows.map((w) => w.id)))}
          </div>
        )}
      </div>
      {imp && (
        <div className="space-y-1 border-b border-[var(--line)] p-2 text-xs">
          <label className="block opacity-70">Import a TradingView .txt or an Excel .csv file
            <input type="file" accept=".txt,.csv" className="mt-1 block w-full" onChange={async (e) => { const f = e.target.files?.[0]; if (f) await importText(await f.text()); e.target.value = ""; }} />
          </label>
          <textarea value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="…or paste symbols here (copy a column from Excel)" className="h-16 w-full rounded border border-[var(--line)] bg-transparent p-1" />
          <div className="flex gap-1"><button onClick={() => importText(paste)} className={ib}>Import pasted</button><button onClick={exportList} className={ib}>Export list</button></div>
          {msg && <p role="status">{msg}</p>}
        </div>
      )}
      {menu === "add" && (
        <div className="border-b border-[var(--line)] p-2">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { setQ(""); setMenu(undefined); } }} placeholder="Search symbol to add" aria-label="Search symbol to add" className="w-full rounded-md border border-[var(--line)] bg-transparent px-2 py-1.5" />
          {q.trim() && (
            <ul className="mt-1 max-h-56 overflow-auto">
              {found.data?.map((r) => <li key={r.exchange + r.ticker}><button className={mi} onClick={() => add(r.exchange, r.ticker)}>{r.ticker} <span className="opacity-60">{r.name} · {r.exchange}</span></button></li>)}
              {found.data?.length === 0 && <li className="px-3 py-1 opacity-60">No matching symbol</li>}
            </ul>
          )}
          <button disabled={has || !current} onClick={() => add(exchange, ticker)} className={mi}>Add {symbol}</button>
        </div>
      )}
      {copied && <p role="status" className="px-3 py-1 text-xs text-[var(--accent)]">{copied}</p>}
      {chosen.length > 0 && (
        <div role="toolbar" aria-label="Selected symbols" className="flex flex-wrap items-center gap-1 border-b border-[var(--line)] px-3 py-1 text-xs">
          <strong>{chosen.length} selected</strong>
          {FLAGS.map((c) => <button key={c} aria-label={`Flag selected ${c}`} onClick={() => bulk(c)} className="h-4 w-4 rounded-sm" style={{ background: c }} />)}
          <button className={ib} onClick={() => bulk(null)}>Unflag</button>
          <button className={ib} onClick={() => share(rows.filter((w) => chosen.includes(w.id)))}>Copy</button>
          <button className={ib} onClick={() => bulk(undefined)}>Remove</button>
          <button className={ib} aria-label="Clear selection" onClick={() => choose([])}>✕</button>
        </div>
      )}
      {target && <p className="px-3 py-1 text-xs opacity-70">Adding to “{items.find((w) => w.id === target)?.ticker}” <button aria-label="Stop adding to section" onClick={() => setTarget(undefined)}>✕</button></p>}
      <div className={`${cols} border-b border-[var(--line)] py-1 text-xs text-[var(--muted)]`}>
        <button className="text-left" onClick={() => cycle("symbol")}>Symbol{arrow("symbol")}</button>
        <button className="text-right" onClick={() => cycle("last")}>Last{arrow("last")}</button>
        <span>Chg</span>
        <button className="text-right" onClick={() => cycle("chg")}>Chg%{arrow("chg")}</button>
      </div>
      {sort && <p className="px-2 py-1 text-xs opacity-60">Sorted. Click the header again to clear it, then drag rows to reorder.</p>}
      <div className="min-h-0 flex-1 overflow-auto">
        {err && <p role="alert" className="text-red-400">{err.message}</p>}
        {itemsQ.data && !items.length && <p className="py-2 opacity-60">Empty list.</p>}
        {shown.map((w) => {
          if (w.exchange === "#") return (
            <div key={w.id} {...dnd(w)} className={`flex items-center gap-1 px-2 pb-1 pt-3 text-[11px] font-semibold uppercase text-[var(--muted)] ${sort ? "" : "cursor-grab"} ${over === w.id ? "border-t-2 border-t-blue-500" : ""}`}>
              <button aria-label={collapsed.has(w.id) ? "Expand section" : "Collapse section"} onClick={() => toggle(w.id)} className="w-4">{collapsed.has(w.id) ? "▸" : "▾"}</button>
              <span className="flex-1">{w.ticker}</span>
              <button title="Add new symbols to this section" aria-pressed={target === w.id} onClick={() => setTarget(target === w.id ? undefined : w.id)} className={`px-1 ${target === w.id ? "text-blue-400" : ""}`}>+</button>
              <button aria-label={`Delete section ${w.ticker}`} onClick={() => remove(w.id)} className="px-1">×</button>
            </div>
          );
          const q = qMap.get(w.id), qt = q?.data, pct = qt?.prev ? ((qt.last - qt.prev) / qt.prev) * 100 : undefined;
          return (
            <div key={w.id} {...dnd(w)} className={`group relative h-8 border-y border-transparent ${chosen.includes(w.id) ? "bg-[var(--accent)]/25" : w === sel ? "bg-[var(--hover)] shadow-[inset_0_0_0_1px_var(--accent)]" : "hover:bg-[var(--hover)]"} ${over === w.id ? "border-t-[var(--accent)]" : ""}`}>
              <button aria-label={`Flag ${w.ticker}`} title="Flag symbol" onClick={() => setFlagFor(flagFor === w.id ? undefined : w.id)} className="absolute inset-y-1 left-1 z-10 w-1.5 rounded-sm opacity-0 group-hover:opacity-100 focus:opacity-100" style={w.flag ? { background: w.flag, opacity: 1 } : { background: "var(--muted)" }} />
              {flagFor === w.id && (
                <div className="absolute left-3 top-7 z-30 flex items-center gap-1 rounded border border-[var(--line)] bg-[var(--panel)] p-1">
                  {FLAGS.map((c) => <button key={c} aria-label={`Flag colour ${c}`} onClick={() => setFlag(w.id, c)} className="h-4 w-4 rounded-sm" style={{ background: c }} />)}
                  <button aria-label="Remove flag" onClick={() => setFlag(w.id, null)} className="px-1 text-xs">✕</button>
                </div>
              )}
              <Link draggable={false} onClick={(e) => click(e, w.id)} className={`${cols} h-full select-none`} href={`/chart/${w.exchange}:${encodeURIComponent(w.ticker)}?tf=${tf}`}>
                <span className="flex min-w-0 items-center gap-1.5 text-left font-medium"><Logo ticker={w.ticker} /><span className="truncate">{w.ticker}</span></span>
                <span>{qt ? inr.format(qt.last) : q?.error ? "n/a" : "…"}</span>
                <span className={tone(pct ?? 0)}>{qt?.prev ? inr.format(qt.last - qt.prev) : ""}</span>
                <span className={tone(pct ?? 0)}>{pct === undefined ? "" : `${pct.toFixed(2)}%`}</span>
              </Link>
              <button aria-label={`Remove ${w.ticker}`} title="Remove" onClick={() => remove(w.id)} className="absolute right-0 top-1/2 hidden -translate-y-1/2 rounded bg-[var(--panel)] px-1.5 group-focus-within:block group-hover:block">×</button>
            </div>
          );
        })}
        <div onDragOver={(e) => { if (dragId) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); move("end"); }} className="h-10 py-2 text-center text-xs opacity-60">{dragId ? "Drop here to move to the end" : ""}</div>
      </div>
      {sel && info && (
        <section aria-label="Symbol details" className="border-t-4 border-[var(--line)] p-3 tabular-nums">
          <p className="flex items-center gap-2 font-semibold"><Logo ticker={sel.ticker} />{sel.ticker} <span className="font-normal text-[var(--muted)]">{sel.exchange}</span></p>
          <p className="text-2xl font-semibold">{inr.format(info.last)} <span className="text-xs font-normal text-[var(--muted)]">INR</span></p>
          {info.prev && <p className={tone(info.last - info.prev)}>{inr.format(info.last - info.prev)} ({(((info.last - info.prev) / info.prev) * 100).toFixed(2)}%)</p>}
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 text-xs">
            <dt className="text-[var(--muted)]">Day’s range</dt><dd className="text-right">{inr.format(info.bar.low)} – {inr.format(info.bar.high)}</dd>
            <dt className="text-[var(--muted)]">Open</dt><dd className="text-right">{inr.format(info.bar.open)}</dd>
            <dt className="text-[var(--muted)]">Volume</dt><dd className="text-right">{info.bar.volume.toLocaleString("en-IN")}</dd>
          </dl>
        </section>
      )}
    </aside>
  );
}
