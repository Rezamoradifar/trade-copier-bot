import type { Telegraf } from "telegraf";
import { env } from "../env";

export function registerSupportCommand(bot: Telegraf) {
  bot.command("support", async (ctx) => {
    await ctx.reply(`Need help? Contact: ${env.supportContact}`);
  });
}
