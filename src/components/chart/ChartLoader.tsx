"use client";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

const Chart = dynamic(() => import("./Chart"), { ssr: false });

export default function ChartLoader({ symbol }: { symbol: string }) {
  const path = usePathname();
  return <Chart symbol={path.startsWith("/chart/") ? decodeURIComponent(path.slice(7)) : symbol} />;
}
