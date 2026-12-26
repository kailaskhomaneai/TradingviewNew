import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TradingviewNew — Indian Markets",
  description: "Personal charting workspace for NSE and BSE equities.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
