import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
      <header className="flex items-center justify-between border-b border-[var(--border)] pb-5">
        <Link href="/" className="text-lg font-semibold tracking-tight">TradingviewNew</Link>
        <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs text-[var(--muted)]">Phase 0 · Scaffold</span>
      </header>
      <section className="flex flex-1 flex-col justify-center py-20">
        <p className="mb-4 text-sm font-medium uppercase tracking-[0.2em] text-blue-400">Indian markets · NSE / BSE</p>
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">Your charting workspace starts here.</h1>
        <p className="mt-6 max-w-xl text-base leading-7 text-[var(--muted)]">
          A focused charting platform for Indian equities. The foundation is in place; the next phase adds
          market data, symbol search and the daily chart experience.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/chart/NSE%3ARELIANCE" className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white hover:bg-blue-500">Open chart preview</Link>
          <span className="rounded-lg border border-[var(--border)] px-5 py-3 text-sm text-[var(--muted)]">Market data: deterministic demo</span>
        </div>
      </section>
      <footer className="border-t border-[var(--border)] pt-5 text-xs text-[var(--muted)]">Personal-use charting · Delayed data · Times displayed in IST</footer>
    </main>
  );
}
