import type { Telegraf } from "telegraf";
import { prisma } from "@trade-copier/db";

export function registerMystatsCommand(bot: Telegraf) {
  bot.command("mystats", async (ctx) => {
    const user = await prisma.user.findUnique({
      where: { telegramId: String(ctx.from.id) },
      include: { subscriptions: { include: { licenses: true } } },
    });

    const licenseIds = user?.subscriptions.flatMap((s) => s.licenses.map((l) => l.id)) ?? [];
    if (licenseIds.length === 0) {
      await ctx.reply("No connected accounts yet. Use /start to subscribe, then /status to check setup.");
      return;
    }

    const deliveries = await prisma.signalDelivery.findMany({
      where: { licenseId: { in: licenseIds } },
      include: { signal: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    if (deliveries.length === 0) {
      await ctx.reply("No copied trades yet.");
      return;
    }

    const lines = deliveries.map((d) => {
      const s = d.signal;
      return `${s.symbol} ${s.side} ${s.action} — ${d.status}${d.resultTicket ? ` (#${d.resultTicket})` : ""}`;
    });

    await ctx.reply(["Recent copied trades:", "", ...lines].join("\n"));
  });
}
