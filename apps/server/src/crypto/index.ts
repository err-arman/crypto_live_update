import { Router } from "express";
import type { Request, Response } from "express";
import prisma from "@live_crypto/db";
import {
  redis,
  subscriber,
  setPrice,
  getAllPrices,
  pushHistory,
  PRICE_CHANNEL,
} from "@live_crypto/redis";

const router: Router = Router();

const SYMBOLS = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT"] as const;
type SymbolStr = (typeof SYMBOLS)[number];

const sseClients = new Set<Response>();

async function broadcast() {
  const data = await getAllPrices();
  if (Object.keys(data).length === 0) return;
  const msg = `data: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    client.write(msg);
  }
}

async function fetchRestPrices() {
  try {
    const res = await fetch("https://api.binance.com/api/v3/ticker/price");
    const all = (await res.json()) as { symbol: string; price: string }[];
    const now = Date.now();
    for (const { symbol, price } of all) {
      if (SYMBOLS.includes(symbol as SymbolStr)) {
        await setPrice(symbol, price, now);
      }
    }
    await redis.publish(PRICE_CHANNEL, JSON.stringify({ source: "rest" }));
    broadcast();
  } catch (err) {
    console.log("REST fetch failed:", err);
  }
}

let pollTimer: ReturnType<typeof setInterval> | null = null;

function startPolling() {
  if (pollTimer) return;
  fetchRestPrices();
  pollTimer = setInterval(fetchRestPrices, 3000);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function connectWs() {
  const streams = SYMBOLS.map((s) => `${s.toLowerCase()}@trade`).join("/");
  const ws = new WebSocket(
    `wss://stream.binance.com:9443/stream?streams=${streams}`,
  );
  const timeout = setTimeout(() => {
    console.log("WebSocket timeout, using REST polling");
    ws.close();
    startPolling();
  }, 5000);

  ws.onopen = () => {
    clearTimeout(timeout);
    console.log("Connected to Binance WebSocket");
    stopPolling();
  };

  ws.onmessage = async (event: MessageEvent) => {
    try {
      const msg = JSON.parse(event.data as string);
      const trade = msg.data;
      const symbol = trade.s as SymbolStr;
      if (SYMBOLS.includes(symbol)) {
        await setPrice(symbol, trade.p, trade.T);
        await redis.publish(
          PRICE_CHANNEL,
          JSON.stringify({ symbol, price: trade.p, tradeTime: trade.T }),
        );
        broadcast();
      }
    } catch (err) {
      console.log("Failed to parse trade:", err);
    }
  };

  ws.onerror = () => {
    clearTimeout(timeout);
    console.log("WebSocket error, using REST polling");
    startPolling();
  };

  ws.onclose = () => {
    clearTimeout(timeout);
    console.log("WebSocket disconnected, retrying in 10s...");
    startPolling();
    setTimeout(connectWs, 10000);
  };
}

router.get("/price", async (_: Request, res: Response) => {
  const data = await getAllPrices();
  if (Object.keys(data).length === 0) {
    return res.json({ error: "Waiting for price data..." });
  }
  res.json(data);
});

router.get("/stream", (req: Request, res: Response) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write(`data: ${JSON.stringify({ connected: true })}\n\n`);

  getAllPrices().then((data) => {
    if (Object.keys(data).length > 0) {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    }
  });

  sseClients.add(res);
  req.on("close", () => sseClients.delete(res));
});

async function savePrices() {
  const data = await getAllPrices();
  const entries = Object.entries(data);
  if (entries.length === 0) return;
  const now = Date.now();
  try {
    await prisma.cryptoPrice.createMany({
      data: entries.map(([symbol, { price }]) => ({
        symbol,
        price,
      })),
    });
    for (const [symbol, { price }] of entries) {
      await pushHistory(symbol, price, now);
    }
  } catch (err) {
    console.log("Failed to save prices:", err);
  }
}

redis.connect().then(() => subscriber.connect()).then(() => {
  console.log("Connected to Redis");

  subscriber.subscribe(PRICE_CHANNEL, (err) => {
    if (err) console.log("Redis subscribe error:", err);
  });

  subscriber.on("message", (_channel, message) => {
    const msg = JSON.parse(message);
    if (msg.source === "rest" || msg.source === "ws") {
      broadcast();
    }
  });

  getAllPrices().then((data) => {
    if (Object.keys(data).length > 0) {
      console.log("Loaded prices from Redis cache");
    }
  });

  connectWs();

  setInterval(savePrices, 60000);
  savePrices();
});

export default router;
