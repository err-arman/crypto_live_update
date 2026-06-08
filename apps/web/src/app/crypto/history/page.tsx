"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Card, CardContent, CardHeader, CardTitle } from "@live_crypto/ui/components/card";
import { Skeleton } from "@live_crypto/ui/components/skeleton";
import { trpc } from "@/utils/trpc";

const SYMBOLS = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT"] as const;
type SymbolStr = (typeof SYMBOLS)[number];

const COINS: { symbol: SymbolStr; label: string }[] = [
  { symbol: "BTCUSDT", label: "Bitcoin" },
  { symbol: "ETHUSDT", label: "Ethereum" },
  { symbol: "BNBUSDT", label: "BNB" },
  { symbol: "SOLUSDT", label: "Solana" },
];

function toLocalDatetime(date: Date) {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function HistoryPage() {
  const now = new Date();
  const [symbol, setSymbol] = useState<SymbolStr>("BTCUSDT");
  const [startDate, setStartDate] = useState(toLocalDatetime(new Date(now.getTime() - 86400000 * 7)));
  const [endDate, setEndDate] = useState(toLocalDatetime(now));

  const { data, isLoading } = useQuery(
    trpc.getPriceHistory.queryOptions({ symbol, startDate: new Date(startDate).toISOString(), endDate: new Date(endDate).toISOString() }),
  );

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-6 text-lg font-medium">Price History</h1>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Coin</label>
              <select
                className="h-8 rounded-none border bg-background px-2 text-xs"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value as SymbolStr)}
              >
                {COINS.map((c) => (
                  <option key={c.symbol} value={c.symbol}>{c.label} ({c.symbol})</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">From</label>
              <input
                type="datetime-local"
                className="h-8 rounded-none border bg-background px-2 text-xs"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">To</label>
              <input
                type="datetime-local"
                className="h-8 rounded-none border bg-background px-2 text-xs"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Records</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : data && data.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-2 pr-4 font-medium">Time</th>
                    <th className="pb-2 font-medium">Price (USD)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((record, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="py-1.5 pr-4 text-muted-foreground">
                        {new Date(record.createdAt).toLocaleString()}
                      </td>
                      <td className="py-1.5 font-medium">
                        ${parseFloat(record.price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No records found for this time range.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
