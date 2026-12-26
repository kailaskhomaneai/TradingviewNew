import { notFound } from "next/navigation";

interface ChartPageProps {
  params: Promise<{ symbol: string }>;
}

export default async function ChartPage({ params }: ChartPageProps) {
  const { symbol: encodedSymbol } = await params;
  const symbol = decodeURIComponent(encodedSymbol);
  const [exchange, ticker] = symbol.split(":");

  if (!["NSE", "BSE"].includes(exchange) || !ticker) notFound();

  return (
    <main className="min-h-screen bg-[var(--background)] p-6">
      <header className="mx-auto flex max-w-7xl items-center justify-between border-b border-[var(--border)] pb-5">
        <a href="/" className="font-semibold">TradingviewNew</a>
        <span className="text-xs text-[var(--muted)]">DELAYED · DEMO DATA</span>
      </header>
      <section className="mx-auto mt-8 max-w-7xl">
        <p className="text-sm text-[var(--muted)]">{exchange} · {ticker}</p>
        <h1 className="mt-2 text-3xl font-semibold">Chart workspace</h1>
        <div className="mt-6 flex min-h-[520px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="text-center">
            <p className="text-lg font-medium">Chart engine is coming in Phase 1</p>
            <p className="mt-2 text-sm text-[var(--muted)]">The route and symbol format are ready. No live or exchange data is displayed yet.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
