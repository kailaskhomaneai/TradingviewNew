import { Suspense } from "react";
import ChartLoader from "@/components/chart/ChartLoader";

async function Loaded({ params }: { params: Promise<{ symbol: string }> }) {
  const symbol = decodeURIComponent((await params).symbol);
  return <ChartLoader key={symbol} symbol={symbol} />;
}

export default function Page({ params }: { params: Promise<{ symbol: string }> }) {
  return <Suspense><Loaded params={params} /></Suspense>;
}
