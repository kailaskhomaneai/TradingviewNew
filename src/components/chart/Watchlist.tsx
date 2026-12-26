"use client";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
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
const ib = "rounded px-1.5 py-1 hover:bg-[var(--hover)]";

export default function Watchlist({ symbol, tf }: { symbol: string; tf: string }) {
  const qc = useQueryClient();
  const [exchange, ticker] = symbol.split(":");
  const [active, setActiveRaw] = useState<string | undefined>(undefined);
  const setActive = (id?: string) => { setActiveRaw(id); if (id) localStorage.setItem("wl-active", id); else localStorage.removeItem("wl-active"); };
  const [imp, setImp] = useState(false);
  const [paste, setPaste] = useState("");
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState("");
  const [flagFor, setFlagFor] = useState<string>();
  const [target, setTarget] = useState<string>(); // section that new symbols are added to
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [sort, setSort] = useState<{ col: SortCol; dir: 1 | -1 } | null>(null);
  const [dragId, setDragId] = useState<string>();
  const [over, setOver] = useState<string>();
  useEffect(() => {
    setActiveRaw(localStorage.getItem("wl-active") ?? undefined);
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
        return { last: c[c.length - 1].close, prev: c.at(-2)?.close };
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
  const has = items.some((w) => w.exchange === exchange && w.ticker === ticker);
  const err = lists.error ?? itemsQ.error;

  return (
    <aside className="flex w-72 shrink-0 flex-col overflow-hidden rounded border border-[var(--line)] bg-[var(--panel)] text-sm">
      <div className="flex items-center gap-1 border-b border-[var(--line)] p-2">
        <select aria-label="Watchlist" value={current ?? ""} onChange={(e) => setActive(e.target.value)} className="min-w-0 flex-1 rounded border border-[var(--line)] bg-[var(--bg)] px-1 py-1">
          {lists.data?.map((l) => <option key={l.id} value={l.id}>{l.favorite ? "★ " : ""}{l.name}</option>)}
        </select>
        <button title={favNow ? "Remove from favourites" : "Add to favourites"} aria-pressed={!!favNow} onClick={toggleFav} className={`${ib} ${favNow ? "text-yellow-400" : ""}`}>{favNow ? "★" : "☆"}</button>
        <button title="New watchlist" onClick={newList} className={ib}>＋</button>
        <button title="Rename" onClick={rename} className={ib}>✎</button>
        <button title="Import / export" onClick={() => setImp(!imp)} className={ib}>⇅</button>
        <button title="Delete watchlist" onClick={del} className={ib}>🗑</button>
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
      <div className="relative p-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add symbol…" aria-label="Add symbol" className="w-full rounded border border-[var(--line)] bg-transparent px-2 py-1" />
        {q.trim() && (
          <ul className="absolute left-2 right-2 z-10 rounded border border-[var(--line)] bg-[var(--bg)]">
            {found.data?.map((s) => <li key={s.exchange + s.ticker}><button className="block w-full px-2 py-1 text-left hover:bg-[var(--hover)]" onClick={() => add(s.exchange, s.ticker)}>{s.ticker} <span className="opacity-60">{s.name} · {s.exchange}</span></button></li>)}
            {found.data?.length === 0 && <li className="px-2 py-1 opacity-60">No matching symbol</li>}
          </ul>
        )}
        <button disabled={has || !current} onClick={() => add(exchange, ticker)} className="mt-1 w-full rounded px-2 py-1 text-left hover:bg-[var(--hover)] disabled:opacity-40">+ Add {symbol}</button>
        <button onClick={addSection} className="w-full rounded px-2 py-1 text-left hover:bg-[var(--hover)]">+ Add section</button>
        {target && <p className="px-2 text-xs opacity-70">Adding to “{items.find((w) => w.id === target)?.ticker}” <button aria-label="Stop adding to section" onClick={() => setTarget(undefined)}>✕</button></p>}
      </div>
      <div className="flex gap-2 border-y border-[var(--line)] px-2 py-1 text-xs opacity-80">
        <span className="w-5" />
        <button className="flex-1 text-left" aria-label="Sort by symbol" onClick={() => cycle("symbol")}>Symbol{arrow("symbol")}</button>
        <button aria-label="Sort by last price" onClick={() => cycle("last")}>Last{arrow("last")}</button>
        <button className="w-14 text-right" aria-label="Sort by change percent" onClick={() => cycle("chg")}>Chg%{arrow("chg")}</button>
        <span className="w-3" />
      </div>
      {sort && <p className="px-2 py-1 text-xs opacity-60">Sorted. Click the header again to clear it, then drag rows to reorder.</p>}
      <div className="min-h-0 flex-1 overflow-auto px-2">
        {err && <p role="alert" className="text-red-400">{err.message}</p>}
        {itemsQ.data && !items.length && <p className="py-2 opacity-60">Empty list.</p>}
        {shown.map((w) => {
          if (w.exchange === "#") return (
            <div key={w.id} {...dnd(w)} className={`flex items-center gap-1 border-b border-[var(--line)] pt-2 text-xs font-semibold uppercase opacity-80 ${sort ? "" : "cursor-grab"} ${over === w.id ? "border-t-2 border-t-blue-500" : ""}`}>
              <button aria-label={collapsed.has(w.id) ? "Expand section" : "Collapse section"} onClick={() => toggle(w.id)} className="w-4">{collapsed.has(w.id) ? "▸" : "▾"}</button>
              <span className="flex-1">{w.ticker}</span>
              <button title="Add new symbols to this section" aria-pressed={target === w.id} onClick={() => setTarget(target === w.id ? undefined : w.id)} className={`px-1 ${target === w.id ? "text-blue-400" : ""}`}>+</button>
              <button aria-label={`Delete section ${w.ticker}`} onClick={() => remove(w.id)} className="px-1">×</button>
            </div>
          );
          const q = qMap.get(w.id), qt = q?.data, pct = qt?.prev ? ((qt.last - qt.prev) / qt.prev) * 100 : undefined;
          return (
            <div key={w.id} {...dnd(w)} className={`relative flex items-center gap-2 py-1 ${sort ? "" : "cursor-grab"} ${over === w.id ? "border-t-2 border-t-blue-500" : ""}`}>
              <button aria-label={`Flag ${w.ticker}`} title="Flag symbol" onClick={() => setFlagFor(flagFor === w.id ? undefined : w.id)} className="flex h-5 w-5 items-center justify-center">
                <span className="block h-3 w-3 rounded-[2px] border" style={{ background: w.flag ?? "transparent", borderColor: w.flag ?? "rgba(255,255,255,0.35)" }} />
              </button>
              {flagFor === w.id && (
                <div className="absolute left-0 top-7 z-10 flex items-center gap-1 rounded border border-[var(--line)] bg-[var(--bg)] p-1">
                  {FLAGS.map((c) => <button key={c} aria-label={`Flag colour ${c}`} onClick={() => setFlag(w.id, c)} className="h-4 w-4 rounded-[2px]" style={{ background: c }} />)}
                  <button aria-label="Remove flag" onClick={() => setFlag(w.id, null)} className="px-1 text-xs">✕</button>
                </div>
              )}
              <Link draggable={false} className="flex-1 hover:underline" href={`/chart/${w.exchange}:${encodeURIComponent(w.ticker)}?tf=${tf}`}>{w.ticker}</Link>
              <span>{qt ? inr.format(qt.last) : q?.error ? "n/a" : "…"}</span>
              <span className={`w-14 text-right ${pct !== undefined && pct < 0 ? "text-red-400" : "text-teal-400"}`}>{pct === undefined ? "" : `${pct.toFixed(2)}%`}</span>
              <button aria-label={`Remove ${w.ticker}`} onClick={() => remove(w.id)} className="w-3 opacity-60 hover:opacity-100">×</button>
            </div>
          );
        })}
        <div onDragOver={(e) => { if (dragId) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); move("end"); }} className="h-10 py-2 text-center text-xs opacity-60">{dragId ? "Drop here to move to the end" : ""}</div>
      </div>
    </aside>
  );
}
