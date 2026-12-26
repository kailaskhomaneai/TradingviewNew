"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";

/** Lives in the root layout so cached data (watchlist, quotes) survives moving between symbols. */
export default function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient());
  useEffect(() => { document.documentElement.dataset.theme = localStorage.getItem("theme") ?? "dark"; }, []);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
