import type { Telegraf } from "telegraf";
import { prisma } from "@trade-copier/db";

import { env } from "../env";
import { isContentGenerationConfigured, generateContent } from "../lib/anthropic";

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function registerContentCommand(bot: Telegraf) {
  bot.command("content", async (ctx) => {
    if (!isContentGenerationConfigured()) {
      await ctx.reply("این قابلیت هنوز فعال نشده - نیاز به تنظیم ANTHROPIC_API_KEY داره.");
      return;
    }

    const prompt = ctx.message.text.split(" ").slice(1).join(" ").trim();
    if (!prompt) {
      await ctx.reply("استفاده: /content <موضوع یا توضیح محتوایی که می‌خواید>");
      return;
    }

    const user = await prisma.user.findUnique({ where: { telegramId: String(ctx.from.id) } });
    if (!user) {
      await ctx.reply("اول با /start شروع کنید.");
      return;
    }

    const day = todayUtc();
    const usage = await prisma.contentUsage.findUnique({ where: { userId_day: { userId: user.id, day } } });
    if (usage && usage.count >= env.contentDailyLimit) {
      await ctx.reply(`سقف روزانه (${env.contentDailyLimit} درخواست) پر شده - فردا دوباره امتحان کنید.`);
      return;
    }

    await ctx.reply("⏳ در حال تولید محتوا...");

    let text: string;
    try {
      text = await generateContent(prompt);
    } catch (err) {
      console.error("[content] generation failed", err);
      await ctx.reply("خطا در تولید محتوا، دوباره امتحان کنید.");
      return;
    }

    await prisma.contentUsage.upsert({
      where: { userId_day: { userId: user.id, day } },
      update: { count: { increment: 1 } },
      create: { userId: user.id, day, count: 1 },
    });

    await ctx.reply(text || "متنی تولید نشد.");
  });
}
