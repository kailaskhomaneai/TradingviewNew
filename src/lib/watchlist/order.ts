export type Row = { id: string; exchange: string; position: number };

/** New positions for a drag-and-drop move. Section rows (exchange "#") carry the symbols under them. Null if nothing changes. */
export function reorder(items: Row[], dragId: string, targetId: string): { id: string; position: number }[] | null {
  const drag = items.find((w) => w.id === dragId);
  if (!drag || dragId === targetId) return null;
  const start = items.indexOf(drag);
  let end = start + 1;
  if (drag.exchange === "#") while (end < items.length && items[end].exchange !== "#") end++;
  const block = items.slice(start, end), rest = items.filter((w) => !block.includes(w));
  let idx = targetId === "end" ? rest.length : rest.findIndex((w) => w.id === targetId);
  if (idx < 0) return null;
  if (targetId !== "end") {
    if (drag.exchange === "#") while (idx > 0 && rest[idx].exchange !== "#") idx--; // a section lands before a section
    else if (rest[idx].exchange === "#") idx++; // dropping on a header puts the symbol first in that section
  }
  const lo = idx > 0 ? rest[idx - 1].position : undefined, hi = idx < rest.length ? rest[idx].position : undefined;
  const a = lo ?? (hi !== undefined ? hi - 1 : 0), b = hi ?? (lo !== undefined ? lo + 1 : 1);
  return block.map((w, k) => ({ id: w.id, position: a + ((b - a) * (k + 1)) / (block.length + 1) }));
}
