import { Markup, Telegraf } from "telegraf";
import { prisma } from "@trade-copier/db";

import { upsertUserFromTelegram } from "../lib/users";
import { createShopInvoice } from "../lib/invoices";
import { sendInvoiceMessage } from "../lib/invoiceMessage";
import { formatUsd, escapeMarkdown } from "../lib/format";

export function registerShopCommands(bot: Telegraf) {
  bot.command("shop", async (ctx) => {
    const products = await prisma.product.findMany({ where: { active: true }, orderBy: { priceUsdt: "asc" } });

    if (products.length === 0) {
      await ctx.reply("فعلاً هیچ محصولی در فروشگاه نیست.");
      return;
    }

    const buttons = products.map((p) =>
      Markup.button.callback(`${p.name} — ${formatUsd(p.priceUsdt)} USDT`, `product:${p.id}`),
    );
    await ctx.reply("فروشگاه:", Markup.inlineKeyboard(buttons.map((b) => [b])));
  });

  bot.action(/^product:(.+)$/, async (ctx) => {
    const productId = ctx.match[1];
    const product = await prisma.product.findUnique({ where: { id: productId } });
    await ctx.answerCbQuery();

    if (!product || !product.active) {
      await ctx.reply("این محصول دیگه در دسترس نیست.");
      return;
    }

    const user = await upsertUserFromTelegram(ctx.from.id, ctx.from.username);

    let invoice;
    try {
      invoice = await createShopInvoice(user.id, product.id);
    } catch (err) {
      console.error("[shop] failed to create invoice", err);
      await ctx.reply("الان نشد فاکتور بسازیم، چند لحظه دیگه دوباره امتحان کنید.");
      return;
    }

    await ctx.replyWithMarkdown(`*${escapeMarkdown(product.name)}*\n${escapeMarkdown(product.description)}`);
    await sendInvoiceMessage(ctx, invoice);
  });
}
