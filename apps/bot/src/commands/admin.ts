import type { Telegraf } from "telegraf";
import { prisma } from "@trade-copier/db";

import { isAdminTelegramId } from "../lib/users";
import { formatDate } from "../lib/format";

export function registerAdminCommands(bot: Telegraf) {
  bot.command("subscribers", async (ctx) => {
    if (!isAdminTelegramId(ctx.from.id)) return;

    const subs = await prisma.subscription.findMany({
      where: { status: "active" },
      include: { user: true, plan: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    if (subs.length === 0) {
      await ctx.reply("هنوز مشترک فعالی وجود نداره.");
      return;
    }

    const lines = subs.map(
      (s) => `${s.user.username ?? s.user.telegramId} — ${s.plan.name}، انقضا ${formatDate(s.expiresAt)}`,
    );
    await ctx.reply(["مشترکین فعال (۲۰ مورد آخر):", "", ...lines].join("\n"));
  });

  bot.command("revoke", async (ctx) => {
    if (!isAdminTelegramId(ctx.from.id)) return;

    const key = ctx.message.text.split(" ").slice(1).join(" ").trim();
    if (!key) {
      await ctx.reply("استفاده: /revoke <کلید لایسنس>");
      return;
    }

    const license = await prisma.license.findUnique({ where: { key } });
    if (!license) {
      await ctx.reply("لایسنسی با این کلید پیدا نشد.");
      return;
    }

    await prisma.license.update({ where: { id: license.id }, data: { status: "revoked" } });
    await ctx.reply(`لایسنس ${license.id} لغو شد.`);
  });

  bot.command("broadcast", async (ctx) => {
    if (!isAdminTelegramId(ctx.from.id)) return;

    const text = ctx.message.text.split(" ").slice(1).join(" ").trim();
    if (!text) {
      await ctx.reply("استفاده: /broadcast <پیام>");
      return;
    }

    const users = await prisma.user.findMany({ select: { telegramId: true } });
    let sent = 0;
    for (const user of users) {
      try {
        await bot.telegram.sendMessage(user.telegramId, text);
        sent++;
      } catch (err) {
        console.error(`[broadcast] failed to message ${user.telegramId}`, err);
      }
    }

    await ctx.reply(`پیام همگانی برای ${sent} از ${users.length} کاربر ارسال شد.`);
  });
}
