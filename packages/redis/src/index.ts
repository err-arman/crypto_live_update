import { env } from "@live_crypto/env/server";
import Redis from "ioredis";

function createRedis() {
  return new Redis(env.REDIS_URL, {
    lazyConnect: true,
    retryStrategy(times) {
      return Math.min(times * 100, 3000);
    },
  });
}

export const redis = createRedis();
export const subscriber = createRedis();

export const PRICES_KEY = "crypto:prices";
export const HISTORY_KEY = (symbol: string) => `crypto:history:${symbol}`;
export const PRICE_CHANNEL = "crypto:price:update";

export async function setPrice(symbol: string, price: string, tradeTime: number) {
  await redis.hset(
    PRICES_KEY,
    symbol,
    JSON.stringify({ price, tradeTime }),
  );
}

export async function getAllPrices(): Promise<Record<string, { price: string; tradeTime: number }>> {
  const raw = await redis.hgetall(PRICES_KEY);
  const result: Record<string, { price: string; tradeTime: number }> = {};
  for (const [symbol, json] of Object.entries(raw)) {
    result[symbol] = JSON.parse(json);
  }
  return result;
}

export async function pushHistory(symbol: string, price: string, timestamp: number) {
  const key = HISTORY_KEY(symbol);
  await redis.zadd(key, timestamp, JSON.stringify({ price, timestamp }));
  await redis.expire(key, 86400 * 7);
}

export async function getHistory(
  symbol: string,
  start: number,
  end: number,
): Promise<{ price: string; timestamp: number }[]> {
  const raw = await redis.zrangebyscore(HISTORY_KEY(symbol), start, end);
  return raw.map((s) => JSON.parse(s));
}
