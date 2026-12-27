"use client";
import { useState } from "react";
import { REGISTRY } from "@/lib/indicators";

export type Inst = { uid: number; id: string; params: Record<string, number>; colors?: string[]; width?: number; off?: boolean };
const btn = "rounded px-2 py-1 hover:bg-[var(--hover)]";
const defaults = (id: string) => Object.fromEntries(REGISTRY[id].params.map((p) => [p.key, p.default]));

/** One row per active indicator, with its settings dialog (inputs and style). */
export default function IndicatorLegend({ insts, onChange, values }: { insts: Inst[]; onChange: (i: Inst[]) => void; values: string[][] }) {
  const [draft, setDraft] = useState<Inst>();
  const update = (n: Inst) => onChange(insts.map((m) => (m.uid === n.uid ? n : m)));
  const def = draft && REGISTRY[draft.id];
  return (
    <>
      <ul className="absolute left-2 top-1 z-10 text-xs">
        {insts.map((n, k) => (
          <li key={n.uid} className={`flex items-center gap-1 ${n.off ? "opacity-50" : ""}`}>
            <button title="Settings" className="rounded px-1 hover:bg-[var(--hover)]" onClick={() => setDraft(n)}>
              <strong>{REGISTRY[n.id].name}</strong> {REGISTRY[n.id].params.map((p) => n.params[p.key]).join(", ")} ⚙
            </button>
            <button aria-label={n.off ? "Show" : "Hide"} onClick={() => update({ ...n, off: !n.off })}>{n.off ? "🚫" : "👁"}</button>
            <button aria-label="Remove" className="px-1" onClick={() => onChange(insts.filter((m) => m.uid !== n.uid))}>✕</button>
            {values[k]?.map((v, j) => <span key={j} className="tabular-nums" style={{ color: n.colors?.[j] ?? REGISTRY[n.id].outputs[j].color }}>{v}</span>)}
          </li>
        ))}
      </ul>
      {draft && def && (
        <form role="dialog" aria-label={`${def.name} settings`} onSubmit={(e) => { e.preventDefault(); update(draft); setDraft(undefined); }}
          className="fixed left-1/2 top-24 z-40 max-h-[75vh] w-72 -translate-x-1/2 overflow-y-auto rounded border border-[var(--line)] bg-[var(--panel)] p-3 shadow-lg">
          <p className="mb-2 text-sm font-semibold">{def.name}</p>
          <p className="text-[var(--muted)]">Inputs</p>
          {!def.params.length && <p>No inputs</p>}
          {def.params.map((p) => (
            <label key={p.key} className="my-1 flex items-center justify-between">{p.label}
              <input type="number" required min={p.min} max={p.max} step="any" value={Number.isNaN(draft.params[p.key]) ? "" : draft.params[p.key]} className="w-20 rounded border border-[var(--line)] bg-transparent px-1"
                onChange={(e) => setDraft({ ...draft, params: { ...draft.params, [p.key]: e.target.valueAsNumber } })} />
            </label>
          ))}
          <p className="mt-2 text-[var(--muted)]">Style</p>
          {def.outputs.map((o, j) => (
            <label key={o.name} className="my-1 flex items-center justify-between">{o.name}
              <input type="color" value={draft.colors?.[j] ?? o.color} onChange={(e) => setDraft({ ...draft, colors: def.outputs.map((x, k) => (k === j ? e.target.value : draft.colors?.[k] ?? x.color)) })} />
            </label>
          ))}
          <label className="my-1 flex items-center justify-between">Line width
            <select value={draft.width ?? 1} onChange={(e) => setDraft({ ...draft, width: Number(e.target.value) })} className="bg-[var(--panel)]">{[1, 2, 3, 4].map((w) => <option key={w} value={w}>{w}px</option>)}</select>
          </label>
          <div className="mt-3 flex justify-between">
            <button type="button" className={btn} onClick={() => setDraft({ uid: draft.uid, id: draft.id, params: defaults(draft.id) })}>Defaults</button>
            <span><button type="button" className={btn} onClick={() => setDraft(undefined)}>Cancel</button><button type="submit" className={`${btn} text-[var(--accent)]`}>OK</button></span>
          </div>
        </form>
      )}
    </>
  );
}
