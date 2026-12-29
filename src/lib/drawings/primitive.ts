import type { ISeriesPrimitive, SeriesAttachedParameter, Time } from "lightweight-charts";

export type Tool = "fibext" | "trend" | "ray" | "extline" | "hline" | "hray" | "vline" | "rect" | "channel" | "fib" | "arrow" | "text" | "measure" | "prange" | "emoji" | "info" | "cross" | "circle" | "triangle" | "angle" | "pitchfork" | "flat" | "ellipse" | "brush" | "path" | "callout" | "plabel" | "note";
export type Pt = { time: number; price: number };
export type Drawing = { id: string; type: Tool; points: Pt[]; text?: string; color?: string; width?: number; dash?: boolean; off?: boolean };
export const TOOLS: Record<Tool, { name: string; icon: string; points: number }> = {
  trend: { name: "Trend line", icon: "╱", points: 2 }, ray: { name: "Ray", icon: "↗", points: 2 },
  extline: { name: "Extended line", icon: "⟷", points: 2 }, hline: { name: "Horizontal line", icon: "─", points: 1 },
  hray: { name: "Horizontal ray", icon: "⊢", points: 1 }, vline: { name: "Vertical line", icon: "│", points: 1 },
  rect: { name: "Rectangle", icon: "▭", points: 2 }, channel: { name: "Parallel channel", icon: "⫽", points: 3 },
  fib: { name: "Fib retracement", icon: "Fib", points: 2 }, fibext: { name: "Trend-based Fib extension", icon: "Ext", points: 3 }, arrow: { name: "Arrow", icon: "➚", points: 2 },
  text: { name: "Text", icon: "T", points: 1 }, measure: { name: "Measure", icon: "↔", points: 2 },
  prange: { name: "Price range", icon: "⇕", points: 2 }, emoji: { name: "Emoji / icon", icon: "☺", points: 1 },
  info: { name: "Info line", icon: "ⓘ", points: 2 }, cross: { name: "Cross line", icon: "┼", points: 1 },
  circle: { name: "Circle", icon: "○", points: 2 }, triangle: { name: "Triangle", icon: "△", points: 3 },
  angle: { name: "Trend angle", icon: "∠", points: 2 },
  pitchfork: { name: "Pitchfork", icon: "⋔", points: 3 },
  flat: { name: "Flat top/bottom channel", icon: "⊼", points: 3 },
  ellipse: { name: "Ellipse", icon: "⬭", points: 2 },
  brush: { name: "Brush", icon: "🖌", points: 2 },
  path: { name: "Path (double-click to finish)", icon: "〰", points: 99 },
  callout: { name: "Callout", icon: "💬", points: 2 },
  plabel: { name: "Price label", icon: "🏷", points: 1 },
  note: { name: "Note", icon: "📝", points: 1 },
};
export const POINTS = Object.fromEntries(Object.entries(TOOLS).map(([k, v]) => [k, v.points])) as Record<Tool, number>;
const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

/** Draws every drawing for one series. Points are (time, price), so they survive zoom, pan and timeframe changes. */
export class DrawingsPrimitive implements ISeriesPrimitive<Time> {
  drawings: Drawing[] = [];
  preview?: Drawing;
  times: number[] = [];
  hidden = false;
  selected?: string;
  select(id?: string) { this.selected = id; }
  set(list: Drawing[]) { this.drawings = list; }
  bars: { time: number; open: number; high: number; low: number; close: number }[] = [];
  private shapes = new Map<string, { segs: number[][]; handles: [number, number, number][] }>();

  /** Magnet: move a price to the nearest open, high, low or close of that bar. */
  magnet(p: Pt): Pt {
    const t = this.snap(p.time), c = this.bars.find((b) => b.time === t);
    return c ? { time: t, price: [c.open, c.high, c.low, c.close].reduce((a, b) => (Math.abs(b - p.price) < Math.abs(a - p.price) ? b : a)) } : p;
  }

  /** Topmost drawing under the cursor, with the index of the grabbed handle (-1 for the body). */
  hit(x: number, y: number): { d: Drawing; handle: number } | undefined {
    if (this.hidden) return;
    for (const d of [...this.drawings].reverse()) {
      const g = this.shapes.get(d.id);
      if (!g) continue;
      const h = g.handles.find(([hx, hy]) => Math.hypot(hx - x, hy - y) < 8);
      if (h) return { d, handle: h[2] };
      if (g.segs.some(([ax, ay, bx, by]) => {
        const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(ax + k * dx - x, ay + k * dy - y) < 7;
      })) return { d, handle: -1 };
    }
  }

  /** Screen position of a point (null when it is off the loaded data). */
  xy(p: Pt) {
    return { x: this.p?.chart.timeScale().timeToCoordinate(this.snap(p.time) as Time) ?? null, y: this.p?.series.priceToCoordinate(p.price) ?? null };
  }
  private p?: SeriesAttachedParameter<Time>;

  attached(p: SeriesAttachedParameter<Time>) { this.p = p; }
  detached() { this.p = undefined; }
  update() { this.p?.requestUpdate(); }

  /** Nearest bar time, so a drawing made on one timeframe lands on a bar of another. */
  snap(t: number): number {
    const a = this.times;
    let lo = 0, hi = a.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < t) lo = m + 1; else hi = m; }
    return lo > 0 && Math.abs(a[lo - 1] - t) < Math.abs(a[lo] - t) ? a[lo - 1] : a[lo] ?? t;
  }

  paneViews() {
    return [{ renderer: () => ({ draw: (target: { useMediaCoordinateSpace: (f: (s: { context: CanvasRenderingContext2D; mediaSize: { width: number; height: number } }) => void) => void }) =>
      target.useMediaCoordinateSpace(({ context, mediaSize }) => this.paint(context, mediaSize.width, mediaSize.height)) }) }];
  }

  private paint(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (!this.p || this.hidden) return;
    const ts = this.p.chart.timeScale(), s = this.p.series;
    const X = (t: number) => ts.timeToCoordinate(this.snap(t) as Time);
    const Y = (v: number) => s.priceToCoordinate(v);
    /** Segment from (x1,y1) to (x2,y2), optionally extended past x2 and/or back past x1. */
    const seg = (x1: number, y1: number, x2: number, y2: number, ext: 0 | 1 | 2) => {
      let ax = x1, ay = y1, bx = x2, by = y2;
      if (ext && x2 !== x1) {
        const at = (x: number) => y1 + ((y2 - y1) / (x2 - x1)) * (x - x1), fwd = x2 > x1 ? w : 0;
        bx = fwd; by = at(fwd);
        if (ext === 2) { ax = w - fwd; ay = at(ax); }
      }
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by); segs.push([ax, ay, bx, by]);
    };
    let segs: number[][] = [];
    this.shapes.clear();
    ctx.lineWidth = 1.5; ctx.font = "11px sans-serif";
    for (const d of this.preview ? [...this.drawings, this.preview] : this.drawings) {
      const [a, b = a, c = b] = d.points;
      const x1 = X(a.time), y1 = Y(a.price), x2 = X(b.time), y2 = Y(b.price), x3 = X(c.time), y3 = Y(c.price);
      ctx.strokeStyle = ctx.fillStyle = d.color ?? (d.type === "measure" ? "#2962ff" : "#2962ff");
      ctx.lineWidth = d.width ?? 1.5; ctx.setLineDash(d.dash ? [6, 4] : []);
      segs = [];
      if (d.off) continue;
      ctx.font = "11px sans-serif";
      let tint = d.type === "rect" ? "rgba(41,98,255,0.12)" : d.type === "measure" ? "rgba(41,98,255,0.12)" : "";
      ctx.beginPath();
      if (d.type === "hline" && y1 !== null) seg(0, y1, w, y1, 0);
      else if (d.type === "hray" && x1 !== null && y1 !== null) seg(x1, y1, w, y1, 0);
      else if (d.type === "vline" && x1 !== null) seg(x1, 0, x1, h, 0);
      else if (d.type === "cross" && x1 !== null && y1 !== null) { seg(0, y1, w, y1, 0); seg(x1, 0, x1, h, 0); }
      else if (d.type === "text" && x1 !== null && y1 !== null) { ctx.font = "13px sans-serif"; ctx.fillText(d.text ?? "", x1, y1); }
      else if (d.type === "emoji" && x1 !== null && y1 !== null) {
        const t = d.text ?? "🙂"; // icons are drawn at half the earlier size
        ctx.font = t === "*" ? "bold 16px sans-serif" : "12px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(t, x1, y1); ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
      }
      else if (d.type === "brush" || d.type === "path") {
        for (let k = 1; k < d.points.length; k++) {
          const p = this.xy(d.points[k - 1]), q = this.xy(d.points[k]);
          if (p.x !== null && p.y !== null && q.x !== null && q.y !== null) seg(p.x, p.y, q.x, q.y, 0);
        }
      }
      else if ((d.type === "plabel" || d.type === "note") && x1 !== null && y1 !== null) {
        const t = d.type === "plabel" ? a.price.toFixed(2) : "📝";
        ctx.fillText(t, x1 + 6, y1 - 6); seg(x1, y1, x1 + 6 + ctx.measureText(t).width, y1 - 10, 0);
        if (d.type === "note" && d.id === this.selected) ctx.fillText(d.text ?? "", x1 + 6, y1 + 12);
      }
      else if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        if (d.type === "angle") {
          const r = Math.atan2(y2 - y1, x2 - x1);
          seg(x1, y1, x2, y2, 0); seg(x1, y1, x1 + 40, y1, 0);
          ctx.moveTo(x1 + 24, y1); ctx.arc(x1, y1, 24, 0, r, r < 0);
          ctx.fillText(`${((-r * 180) / Math.PI).toFixed(1)}°`, x1 + 44, y1 - 4);
        }
        if (d.type === "callout") { seg(x1, y1, x2, y2, 0); ctx.fillText(d.text ?? "", x2 + 4, y2); seg(x2, y2 + 4, x2 + 4 + ctx.measureText(d.text ?? "").width, y2 + 4, 0); }
        if (d.type === "ellipse") {
          const rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2, cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          for (let k = 0; k < 24; k++) { const p = (k * Math.PI) / 12, q = p + Math.PI / 12; segs.push([cx + rx * Math.cos(p), cy + ry * Math.sin(p), cx + rx * Math.cos(q), cy + ry * Math.sin(q)]); }
        }
        if (d.type === "flat" && y3 !== null) { seg(x1, y1, x2, y2, 0); seg(x1, y3, x2, y3, 0); }
        if (d.type === "pitchfork") {
          if (x3 === null || y3 === null) seg(x1, y1, x2, y2, 0);
          else {
            const dx = (x2 + x3) / 2 - x1, dy = (y2 + y3) / 2 - y1;
            for (const [px, py] of [[x1, y1], [x2, y2], [x3, y3]]) seg(px, py, px + dx, py + dy, 1);
            seg(x2, y2, x3, y3, 0);
          }
        }
        if (d.type === "info") {
          seg(x1, y1, x2, y2, 0);
          const delta = b.price - a.price, n = this.times.indexOf(this.snap(b.time)) - this.times.indexOf(this.snap(a.time));
          ctx.fillText(`${delta.toFixed(2)} (${((delta / a.price) * 100).toFixed(2)}%) · ${n} bars · ${(Math.atan2(y1 - y2, x2 - x1) * 180 / Math.PI).toFixed(1)}°`, x2 + 6, y2);
        }
        if (d.type === "circle") {
          const r = Math.hypot(x2 - x1, y2 - y1);
          ctx.arc(x1, y1, r, 0, Math.PI * 2);
          for (let k = 0; k < 24; k++) { const p = (k * Math.PI) / 12, q = p + Math.PI / 12; segs.push([x1 + r * Math.cos(p), y1 + r * Math.sin(p), x1 + r * Math.cos(q), y1 + r * Math.sin(q)]); }
        }
        if (d.type === "triangle" && x3 !== null && y3 !== null) { seg(x1, y1, x2, y2, 0); seg(x2, y2, x3, y3, 0); seg(x3, y3, x1, y1, 0); }
        if (d.type === "trend") seg(x1, y1, x2, y2, 0);
        if (d.type === "ray") seg(x1, y1, x2, y2, 1);
        if (d.type === "extline") seg(x1, y1, x2, y2, 2);
        if (d.type === "arrow") {
          seg(x1, y1, x2, y2, 0);
          const t = Math.atan2(y2 - y1, x2 - x1);
          for (const k of [-0.5, 0.5]) { ctx.moveTo(x2, y2); ctx.lineTo(x2 - 10 * Math.cos(t + k), y2 - 10 * Math.sin(t + k)); }
        }
        if (d.type === "rect") ctx.rect(x1, y1, x2 - x1, y2 - y1);
        if (["rect", "prange", "measure"].includes(d.type)) segs.push([x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]);
        if (d.type === "channel" && x3 !== null && y3 !== null) {
          const dy = y3 - (x2 !== x1 ? y1 + ((y2 - y1) / (x2 - x1)) * (x3 - x1) : y1);
          seg(x1, y1, x2, y2, 0); seg(x1, y1 + dy, x2, y2 + dy, 0);
        }
        if (d.type === "fibext") {
          seg(x1, y1, x2, y2, 0);
          const c = d.points[2];
          if (c && x3 !== null && y3 !== null) {
            seg(x2, y2, x3, y3, 0);
            // Levels project the first move (point 1 to 2) from point 3.
            const end = Math.max(x3 + 120, x3 + Math.abs(x2 - x1));
            for (const l of [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618]) {
              const price = c.price + (b.price - a.price) * l, y = this.p!.series.priceToCoordinate(price);
              if (y === null) continue;
              seg(x3, y, end, y, 0);
              ctx.fillText(`${l} (${price.toFixed(2)})`, end + 4, y + 4);
            }
          }
        }
        if (d.type === "fib") for (const l of FIB) {
          const price = b.price + (a.price - b.price) * l, y = Y(price);
          if (y === null) continue;
          seg(Math.min(x1, x2), y, Math.max(x1, x2), y, 0);
          ctx.fillText(`${l} (${price.toFixed(2)})`, Math.min(x1, x2) + 4, y - 3);
        }
        if (d.type === "prange") {
          const delta = b.price - a.price, xm = (x1 + x2) / 2, s = Math.sign(y2 - y1) || 1;
          ctx.strokeStyle = ctx.fillStyle = delta >= 0 ? "#26a69a" : "#ef5350";
          tint = delta >= 0 ? "rgba(38,166,154,0.15)" : "rgba(239,83,80,0.15)";
          ctx.rect(x1, y1, x2 - x1, y2 - y1); ctx.moveTo(xm, y1); ctx.lineTo(xm, y2);
          ctx.moveTo(xm - 4, y2 - 6 * s); ctx.lineTo(xm, y2); ctx.lineTo(xm + 4, y2 - 6 * s);
          ctx.fillText(`${delta.toFixed(2)} (${((delta / a.price) * 100).toFixed(2)}%)`, xm + 6, (y1 + y2) / 2);
        }
        if (d.type === "measure") {
          const delta = b.price - a.price, bars = this.times.indexOf(this.snap(b.time)) - this.times.indexOf(this.snap(a.time));
          ctx.setLineDash([4, 3]); ctx.rect(x1, y1, x2 - x1, y2 - y1);
          ctx.fillText(`${delta.toFixed(2)} (${((delta / a.price) * 100).toFixed(2)}%) · ${bars} bars`, x2 + 6, y2);
        }
      }
      ctx.stroke(); ctx.setLineDash([]);
      if (tint) { ctx.fillStyle = tint; ctx.fill(); }
      if ((d.type === "text" || d.type === "emoji") && x1 !== null && y1 !== null) segs.push([x1 - 6, y1 - 4, x1 + ctx.measureText(d.text ?? "").width, y1 - 4]);
      const handles: [number, number, number][] = [];
      if (d.type !== "brush") d.points.forEach((p, k) => { const { x, y } = this.xy(p); if (x !== null && y !== null) handles.push([x, y, k]); });
      this.shapes.set(d.id, { segs, handles });
      if (d.id === this.selected) for (const [x, y] of handles) { ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#2962ff"; ctx.lineWidth = 2; ctx.stroke(); }
    }
  }
}
