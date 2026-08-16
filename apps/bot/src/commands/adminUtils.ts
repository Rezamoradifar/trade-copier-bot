import type { Telegraf } from "telegraf";
import { message } from "telegraf/filters";

import { isAdminTelegramId } from "../lib/users";
import { escapeMarkdown } from "../lib/format";

/** Admin utility: forward any post from a channel to the bot and it replies with that
    channel's numeric id - the easiest way to fill in Product.deliveryChannelId for
    /addproduct without needing a third-party bot. */
export function registerAdminUtilCommands(bot: Telegraf) {
  bot.on(message("forward_origin"), async (ctx) => {
    if (!isAdminTelegramId(ctx.from.id)) return;

    const origin = ctx.message.forward_origin;
    if (origin.type !== "channel") return;

    const title = "title" in origin.chat ? escapeMarkdown(origin.chat.title) : "";
    await ctx.reply(`آیدی این کانال: \`${origin.chat.id}\`\nنام: ${title}`, { parse_mode: "Markdown" });
  });
}
