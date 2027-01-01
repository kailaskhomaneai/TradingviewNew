"use client";
import { useState } from "react";
import { TOOLS, type Tool } from "@/lib/drawings/primitive";
import { ICONS, ToolButton } from "./ToolIcons";

/** Short movable toolbar holding the drawing tools you star. Saved in this browser. */
export default function FavoriteTools({ tool, onPick }: { tool: Tool | null; onPick: (t: Tool | null) => void }) {
  const [favs, setFavs] = useState<Tool[]>(() => { try { return (JSON.parse(localStorage.getItem("fav-tools") ?? "[]") as Tool[]).filter((t) => t in TOOLS); } catch { return []; } });
  const [pos, setPos] = useState(() => { try { return JSON.parse(localStorage.getItem("fav-pos") ?? "") as { x: number; y: number }; } catch { return { x: 320, y: 4 }; } });
  const [open, setOpen] = useState(false);
  const toggle = (t: Tool) => {
    const next = favs.includes(t) ? favs.filter((x) => x !== t) : [...favs, t];
    setFavs(next); localStorage.setItem("fav-tools", JSON.stringify(next));
  };
  return (
    <div className="app-fav absolute z-20 rounded border border-[var(--line)] bg-[var(--panel)] shadow-lg" style={{ left: pos.x, top: pos.y }}>
      <div className="flex items-center">
        <span title="Drag to move" className="cursor-move touch-none px-1 text-[var(--muted)]"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const area = e.currentTarget.closest(".relative")!.getBoundingClientRect();
            const next = { x: Math.max(0, Math.min(area.width - 60, e.clientX - area.left - 8)), y: Math.max(0, Math.min(area.height - 40, e.clientY - area.top - 16)) };
            setPos(next); localStorage.setItem("fav-pos", JSON.stringify(next));
          }}>⠿</span>
        {favs.map((t) => <ToolButton key={t} label={TOOLS[t].name} icon={ICONS[t]} on={tool === t} onClick={() => onPick(tool === t ? null : t)} />)}
        <button title="Choose favourite tools" aria-expanded={open} onClick={() => setOpen(!open)} className="h-9 px-2 text-[#f7a600] hover:bg-[var(--hover)]">★{!favs.length && " Add favourites"}</button>
      </div>
      {open && (
        <ul className="grid max-h-[60vh] w-[26rem] max-w-[90vw] grid-cols-2 overflow-y-auto border-t border-[var(--line)]">
          {(Object.keys(TOOLS) as Tool[]).map((t) => (
            <li key={t}><button aria-pressed={favs.includes(t)} onClick={() => toggle(t)} className="flex w-full justify-between px-3 py-1 text-left hover:bg-[var(--hover)]">
              {TOOLS[t].name}<span className={favs.includes(t) ? "text-[#f7a600]" : "text-[var(--muted)]"}>{favs.includes(t) ? "★" : "☆"}</span>
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
