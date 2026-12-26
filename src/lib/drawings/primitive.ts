import type { ISeriesPrimitive, SeriesAttachedParameter, Time } from "lightweight-charts";

export type Tool = "trend" | "ray" | "extline" | "hline" | "hray" | "vline" | "rect" | "channel" | "fib" | "arrow" | "text" | "measure" | "prange" | "emoji";
export type Pt = { time: number; price: number };
export type Drawing = { id: string; type: Tool; points: Pt[]; text?: string };
export const TOOLS: Record<Tool, { name: string; icon: string; points: number }> = {
  trend: { name: "Trend line", icon: "╱", points: 2 }, ray: { name: "Ray", icon: "↗", points: 2 },
  extline: { name: "Extended line", icon: "⟷", points: 2 }, hline: { name: "Horizontal line", icon: "─", points: 1 },
  hray: { name: "Horizontal ray", icon: "⊢", points: 1 }, vline: { name: "Vertical line", icon: "│", points: 1 },
  rect: { name: "Rectangle", icon: "▭", points: 2 }, channel: { name: "Parallel channel", icon: "⫽", points: 3 },
  fib: { name: "Fib retracement", icon: "Fib", points: 2 }, arrow: { name: "Arrow", icon: "➚", points: 2 },
  text: { name: "Text", icon: "T", points: 1 }, measure: { name: "Measure", icon: "↔", points: 2 },
  prange: { name: "Price range", icon: "⇕", points: 2 }, emoji: { name: "Emoji / icon", icon: "☺", points: 1 },
};
export const POINTS = Object.fromEntries(Object.entries(TOOLS).map(([k, v]) => [k, v.points])) as Record<Tool, number>;
const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

/** Draws every drawing for one series. Points are (time, price), so they survive zoom, pan and timeframe changes. */
export class DrawingsPrimitive implements ISeriesPrimitive<Time> {
  drawings: Drawing[] = [];
  preview?: Drawing;
  times: number[] = [];
  hidden = false;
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
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    };
    ctx.lineWidth = 1.5; ctx.font = "11px sans-serif";
    for (const d of this.preview ? [...this.drawings, this.preview] : this.drawings) {
      const [a, b = a, c = b] = d.points;
      const x1 = X(a.time), y1 = Y(a.price), x2 = X(b.time), y2 = Y(b.price), x3 = X(c.time), y3 = Y(c.price);
      ctx.strokeStyle = ctx.fillStyle = d.type === "measure" ? "#2962ff" : "#f7c948";
      ctx.font = "11px sans-serif";
      let tint = d.type === "rect" ? "rgba(247,201,72,0.12)" : d.type === "measure" ? "rgba(41,98,255,0.12)" : "";
      ctx.beginPath();
      if (d.type === "hline" && y1 !== null) seg(0, y1, w, y1, 0);
      else if (d.type === "hray" && x1 !== null && y1 !== null) seg(x1, y1, w, y1, 0);
      else if (d.type === "vline" && x1 !== null) { ctx.moveTo(x1, 0); ctx.lineTo(x1, h); }
      else if (d.type === "text" && x1 !== null && y1 !== null) { ctx.font = "13px sans-serif"; ctx.fillText(d.text ?? "", x1, y1); }
      else if (d.type === "emoji" && x1 !== null && y1 !== null) {
        const t = d.text ?? "🙂"; // icons are drawn at half the earlier size
        ctx.font = t === "*" ? "bold 16px sans-serif" : "12px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(t, x1, y1); ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
      }
      else if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        if (d.type === "trend") seg(x1, y1, x2, y2, 0);
        if (d.type === "ray") seg(x1, y1, x2, y2, 1);
        if (d.type === "extline") seg(x1, y1, x2, y2, 2);
        if (d.type === "arrow") {
          seg(x1, y1, x2, y2, 0);
          const t = Math.atan2(y2 - y1, x2 - x1);
          for (const k of [-0.5, 0.5]) { ctx.moveTo(x2, y2); ctx.lineTo(x2 - 10 * Math.cos(t + k), y2 - 10 * Math.sin(t + k)); }
        }
        if (d.type === "rect") ctx.rect(x1, y1, x2 - x1, y2 - y1);
        if (d.type === "channel" && x3 !== null && y3 !== null) {
          const dy = y3 - (x2 !== x1 ? y1 + ((y2 - y1) / (x2 - x1)) * (x3 - x1) : y1);
          seg(x1, y1, x2, y2, 0); seg(x1, y1 + dy, x2, y2 + dy, 0);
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
    }
  }
}
