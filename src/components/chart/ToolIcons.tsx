import type { ReactNode } from "react";

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const dot = (cx: number, cy: number) => <circle cx={cx} cy={cy} r="1.8" fill="var(--bg)" />;

/** Line-style icons in the manner of TradingView's drawing toolbar. */
export const ICONS: Record<string, ReactNode> = {
  angle: <span className="text-lg">∠</span>,
  pitchfork: <span className="text-lg">⋔</span>,
  flat: <span className="text-lg">⊼</span>,
  ellipse: <span className="text-lg">⬭</span>,
  brush: <span className="text-lg">🖌</span>,
  path: <span className="text-lg">〰</span>,
  callout: <span className="text-lg">💬</span>,
  plabel: <span className="text-lg">🏷</span>,
  note: <span className="text-lg">📝</span>,
  info: <span className="text-lg">ⓘ</span>,
  cross: <span className="text-lg">┼</span>,
  circle: <span className="text-lg">○</span>,
  triangle: <span className="text-lg">△</span>,
  cursor: svg(<path d="M12 3v7M12 14v7M3 12h7M14 12h7" />),
  trend: svg(<><path d="M5 19L19 5" />{dot(5, 19)}{dot(19, 5)}</>),
  ray: svg(<><path d="M5 17L21 6" />{dot(5, 17)}</>),
  extline: svg(<><path d="M3 19L21 5" />{dot(9, 14)}{dot(15, 9.5)}</>),
  hline: svg(<><path d="M3 12h18" />{dot(12, 12)}</>),
  hray: svg(<><path d="M5 12h16" />{dot(5, 12)}</>),
  vline: svg(<><path d="M12 3v18" />{dot(12, 12)}</>),
  channel: svg(<path d="M3 14L17 5M7 20L21 11M3 14v0" />),
  fibext: svg(<><path d="M3 19L9 8l4 6" /><path d="M13 14h8M13 10h8M13 6h8" /></>),
  fib: svg(<><path d="M4 6h16M4 10h16M4 14h16M4 18h16" /><path d="M6 18L18 6" strokeDasharray="2 2" /></>),
  rect: svg(<><rect x="5" y="7" width="14" height="10" rx="1" />{dot(5, 7)}{dot(19, 17)}</>),
  arrow: svg(<path d="M5 19L19 5M10 5h9v9" />),
  text: svg(<path d="M6 6h12M12 6v13M9 19h6" />),
  emoji: svg(<><circle cx="12" cy="12" r="8" /><path d="M9 14c1 1.5 5 1.5 6 0M9.5 10h.01M14.5 10h.01" /></>),
  measure: svg(<><rect x="3" y="8" width="18" height="8" rx="1" /><path d="M7 8v3M11 8v4M15 8v3M19 8v2" /></>),
  prange: svg(<path d="M5 4h14M5 20h14M12 7v10M9 9l3-3 3 3M9 15l3 3 3-3" />),
  eye: svg(<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>),
  eyeoff: svg(<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /><path d="M4 4l16 16" /></>),
  trash: svg(<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5" />),
};

/** Toolbar groups, separated by a thin rule. */
export const GROUPS = [
  ["trend", "ray", "extline", "info", "cross", "hline", "hray", "vline", "channel", "flat", "pitchfork", "angle"],
  ["fib", "fibext", "rect", "circle", "triangle", "ellipse", "arrow", "brush", "path"],
  ["text", "callout", "plabel", "note", "emoji"],
  ["measure", "prange"],
] as const;

export function ToolButton({ label, icon, on, onClick }: { label: string; icon: ReactNode; on: boolean; onClick: () => void }) {
  return (
    <button title={label} aria-label={label} aria-pressed={on} onClick={onClick}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded ${on ? "bg-blue-500/20 text-blue-500" : "hover:bg-[var(--hover)]"}`}>{icon}</button>
  );
}
