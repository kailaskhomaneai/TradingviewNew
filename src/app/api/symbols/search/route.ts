import type { NextRequest } from "next/server";
import { mockProvider } from "@/lib/data/providers/mock";
import { yahooProvider } from "@/lib/data/providers/yahoo";

export async function GET(req: NextRequest) {
  const provider = process.env.MARKET_DATA_PROVIDER === "yahoo" ? yahooProvider : mockProvider;
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 50);
  return Response.json(q ? await provider.searchSymbols(q) : []);
}
