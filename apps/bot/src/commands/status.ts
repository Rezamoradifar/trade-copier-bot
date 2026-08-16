import type { Telegraf } from "telegraf";
import { prisma } from "@trade-copier/db";

import { formatDate, daysRemaining, escapeMarkdown } from "../lib/format";

export function registerStatusCommand(bot: Telegraf) {
  bot.command("status", async (ctx) => {
    const user = await prisma.user.findUnique({
      where: { telegramId: String(ctx.from.id) },
      include: {
        subscriptions: {
          include: { plan: true, licenses: true },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!user || user.subscriptions.length === 0) {
      await ctx.reply("هنوز هیچ اشتراکی ندارید. با /start یک پلن انتخاب کنید.");
      return;
    }

    const lines = user.subscriptions.map((sub) => {
      const accounts = sub.licenses
        .map((l) => `  • ${escapeMarkdown(l.accountNumber ?? "هنوز وصل نشده")} (${l.status})`)
        .join("\n");
      return [
        `*${escapeMarkdown(sub.plan.name)}* — ${sub.status}`,
        `انقضا: ${formatDate(sub.expiresAt)} (${daysRemaining(sub.expiresAt)} روز مانده)`,
        accounts || "  • هیچ حساب فالوئری وصل نشده",
      ].join("\n");
    });

    await ctx.replyWithMarkdown(lines.join("\n\n"));
  });
}
