import { z } from "zod";

import prisma from "@live_crypto/db";
import { getHistory } from "@live_crypto/redis";

import { protectedProcedure, publicProcedure, router } from "../index";

export const appRouter = router({
  healthCheck: publicProcedure.query(() => {
    return "OK";
  }),
  privateData: protectedProcedure.query(({ ctx }) => {
    return {
      message: "This is private",
      user: ctx.session.user,
    };
  }),

  getPriceHistory: publicProcedure
    .input(
      z.object({
        symbol: z.enum(["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT"]),
        startDate: z.string(),
        endDate: z.string(),
      }),
    )
    .query(async ({ input }) => {
      const startMs = new Date(input.startDate).getTime();
      const endMs = new Date(input.endDate).getTime();

      const cached = await getHistory(input.symbol, startMs, endMs);
      if (cached.length > 0) {
        const sevenDays = 86400000 * 7;
        if (endMs - startMs <= sevenDays && cached.length > 0) {
          return cached.map((r) => ({
            price: r.price,
            createdAt: new Date(r.timestamp).toISOString(),
          }));
        }
      }

      const records = await prisma.cryptoPrice.findMany({
        where: {
          symbol: input.symbol,
          createdAt: {
            gte: new Date(input.startDate),
            lte: new Date(input.endDate),
          },
        },
        orderBy: { createdAt: "asc" },
        select: { price: true, createdAt: true },
      });
      return records.map((r) => ({
        price: r.price,
        createdAt: r.createdAt.toISOString(),
      }));
    }),
});
export type AppRouter = typeof appRouter;
