"use client";
import dynamic from "next/dynamic";

const Chart = dynamic(() => import("./Chart"), { ssr: false });

export default function ChartLoader({ symbol }: { symbol: string }) {
  return <Chart symbol={symbol} />;
}
