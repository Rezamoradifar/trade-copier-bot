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
      await ctx.reply("هنوز حساب متصلی ندارید. با /start مشترک بشید، بعد با /status وضعیت رو ببینید.");
      return;
    }

    const deliveries = await prisma.signalDelivery.findMany({
      where: { licenseId: { in: licenseIds } },
      include: { signal: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    if (deliveries.length === 0) {
      await ctx.reply("هنوز هیچ معامله‌ای کپی نشده.");
      return;
    }

    const lines = deliveries.map((d) => {
      const s = d.signal;
      return `${s.symbol} ${s.side} ${s.action} — ${d.status}${d.resultTicket ? ` (#${d.resultTicket})` : ""}`;
    });

    await ctx.reply(["آخرین معاملات کپی‌شده:", "", ...lines].join("\n"));
  });
}
