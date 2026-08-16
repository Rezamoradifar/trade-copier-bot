import type { Telegraf } from "telegraf";
import { prisma } from "@trade-copier/db";

import { formatDate, daysRemaining } from "../lib/format";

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
      await ctx.reply("You have no subscriptions yet. Use /start to pick a plan.");
      return;
    }

    const lines = user.subscriptions.map((sub) => {
      const accounts = sub.licenses
        .map((l) => `  • ${l.accountNumber ?? "not connected yet"} (${l.status})`)
        .join("\n");
      return [
        `*${sub.plan.name}* — ${sub.status}`,
        `Expires: ${formatDate(sub.expiresAt)} (${daysRemaining(sub.expiresAt)} days left)`,
        accounts || "  • no follower accounts connected",
      ].join("\n");
    });

    await ctx.replyWithMarkdown(lines.join("\n\n"));
  });
}
