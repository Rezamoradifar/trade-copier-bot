import type { Telegraf } from "telegraf";
import { prisma } from "@trade-copier/db";

import { getBotUsername } from "../lib/botInfo";
import { env } from "../env";

export function registerReferralCommands(bot: Telegraf) {
  bot.command("invite", async (ctx) => {
    const user = await prisma.user.findUnique({ where: { telegramId: String(ctx.from.id) } });
    if (!user) {
      await ctx.reply("اول با /start شروع کنید.");
      return;
    }

    const count = await prisma.user.count({ where: { referredById: user.id } });
    const link = `https://t.me/${getBotUsername()}?start=ref_${user.id}`;

    await ctx.reply(
      [
        "لینک دعوت اختصاصی شما:",
        link,
        "",
        `🎁 هر کسی با این لینک عضو بشه، توی اولین خریدش ${env.referralDiscountPercent}٪ تخفیف می‌گیره.`,
        "",
        `تعداد افرادی که با این لینک عضو شدن: ${count}`,
        "برای دیدن رتبه‌بندی، /leaderboard رو بزنید.",
      ].join("\n"),
    );
  });

  bot.command("leaderboard", async (ctx) => {
    const top = await prisma.user.groupBy({
      by: ["referredById"],
      _count: { referredById: true },
      where: { referredById: { not: null } },
      orderBy: { _count: { referredById: "desc" } },
      take: 10,
    });

    if (top.length === 0) {
      await ctx.reply("هنوز کسی کاربر جدید دعوت نکرده.");
      return;
    }

    const referrerIds = top.map((row) => row.referredById as string);
    const referrers = await prisma.user.findMany({ where: { id: { in: referrerIds } } });
    const byId = new Map(referrers.map((r) => [r.id, r]));

    const lines = top.map((row, i) => {
      const referrer = byId.get(row.referredById as string);
      const label = referrer?.username ? `@${referrer.username}` : referrer?.telegramId ?? "؟";
      return `${i + 1}. ${label} — ${row._count.referredById} دعوت`;
    });

    await ctx.reply(["🏆 رتبه‌بندی دعوت‌کنندگان:", "", ...lines].join("\n"));
  });
}
