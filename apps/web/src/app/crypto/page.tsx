"use client";

import { useEffect, useState } from "react";

import { env } from "@live_crypto/env/web";
import { Card, CardContent, CardHeader, CardTitle } from "@live_crypto/ui/components/card";
import { Skeleton } from "@live_crypto/ui/components/skeleton";

interface PriceData {
  symbol: string;
  price: string;
  tradeTime: number;
}

const COINS = [
  { symbol: "BTCUSDT", label: "Bitcoin", icon: "₿" },
  { symbol: "ETHUSDT", label: "Ethereum", icon: "⟠" },
  { symbol: "BNBUSDT", label: "BNB", icon: "◆" },
  { symbol: "SOLUSDT", label: "Solana", icon: "◎" },
];

function formatPrice(price: string) {
  return parseFloat(price).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function CryptoPage() {
  const [prices, setPrices] = useState<Record<string, PriceData> | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${env.NEXT_PUBLIC_SERVER_URL}/crypto/price`)
      .then((res) => res.json())
      .then((data) => {
        if (data.error) return;
        setPrices(data);
      })
      .catch(() => {});

    const source = new EventSource(`${env.NEXT_PUBLIC_SERVER_URL}/crypto/stream`);

    source.onopen = () => {
      setConnected(true);
      setError(null);
    };

    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.connected) return;
        setPrices(data);
      } catch {}
    };

    source.onerror = () => {
      setConnected(false);
      setError("Connection lost. Reconnecting...");
    };

    return () => source.close();
  }, []);

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-lg font-medium">Live Crypto</h1>
        <div className="flex items-center gap-2">
          <div className={`h-2 w-2 rounded-full ${connected ? "bg-green-500" : "bg-red-500"}`} />
          <span className="text-xs text-muted-foreground">
            {connected ? "Live" : error ?? "Connecting..."}
          </span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {COINS.map((coin) => {
          const data = prices?.[coin.symbol];

          return (
            <Card key={coin.symbol}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>
                    <span className="mr-1.5">{coin.icon}</span>
                    {coin.label}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                {data ? (
                  <>
                    <div className="text-2xl font-bold tracking-tight">
                      ${formatPrice(data.price)}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {new Date(data.tradeTime).toLocaleTimeString()}
                    </p>
                  </>
                ) : (
                  <Skeleton className="h-8 w-40" />
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
