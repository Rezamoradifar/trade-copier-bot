import { Markup, Telegraf, type Context } from "telegraf";
import QRCode from "qrcode";
import { prisma } from "@trade-copier/db";

import { upsertUserFromTelegram } from "../lib/users";
import { createInvoice } from "../lib/invoices";
import { formatUsd } from "../lib/format";

const DISCLAIMER = [
  "⚠️ *Risk disclosure*",
  "",
  "This bot copies trades from a master account onto your own MT4/5 account. Leveraged " +
    "forex/CFD trading carries a high risk of loss. Past results are not a promise of " +
    "future performance, and no profit is guaranteed. Only trade with money you can " +
    "afford to lose.",
  "",
  "Tap Accept to continue.",
].join("\n");

async function sendPlanPicker(ctx: Context) {
  const plans = await prisma.plan.findMany({ where: { active: true }, orderBy: { priceUsdt: "asc" } });
  if (plans.length === 0) {
    await ctx.reply("No plans are configured yet — please check back soon.");
    return;
  }

  const buttons = plans.map((plan) =>
    Markup.button.callback(
      `${plan.name} — ${formatUsd(plan.priceUsdt)} USDT / ${plan.durationDays}d (${plan.maxFollowerAccounts} account${plan.maxFollowerAccounts > 1 ? "s" : ""})`,
      `plan:${plan.id}`,
    ),
  );

  await ctx.reply("Choose a plan:", Markup.inlineKeyboard(buttons.map((b) => [b])));
}

export function registerStartCommand(bot: Telegraf) {
  bot.start(async (ctx) => {
    const user = await upsertUserFromTelegram(ctx.from.id, ctx.from.username);

    if (!user.hasAcceptedDisclaimer) {
      await ctx.replyWithMarkdown(
        DISCLAIMER,
        Markup.inlineKeyboard([Markup.button.callback("✅ I Accept the Risk", "accept_disclaimer")]),
      );
      return;
    }

    await sendPlanPicker(ctx);
  });

  bot.action("accept_disclaimer", async (ctx) => {
    await prisma.user.update({
      where: { telegramId: String(ctx.from.id) },
      data: { hasAcceptedDisclaimer: true },
    });
    await ctx.answerCbQuery();
    await ctx.editMessageReplyMarkup(undefined);
    await sendPlanPicker(ctx);
  });

  bot.action(/^plan:(.+)$/, async (ctx) => {
    const planId = ctx.match[1];
    const user = await upsertUserFromTelegram(ctx.from.id, ctx.from.username);
    await ctx.answerCbQuery();

    if (!user.hasAcceptedDisclaimer) {
      await ctx.reply("Please /start again and accept the risk disclosure first.");
      return;
    }

    let invoice;
    try {
      invoice = await createInvoice(user.id, planId);
    } catch (err) {
      console.error("[start] failed to create invoice", err);
      await ctx.reply("Could not create an invoice right now, please try again in a moment.");
      return;
    }

    const amountLabel = formatUsd(invoice.requiredAmount.toString());
    const caption = [
      "*Invoice created*",
      "",
      `Send *exactly* \`${amountLabel}\` USDT (BEP-20 / BSC) to:`,
      `\`${invoice.depositAddress}\``,
      "",
      "⚠️ The amount must match exactly — it's how your payment is matched automatically. " +
        "Sending a rounded amount will delay or miss activation.",
      "",
      `This invoice expires at ${invoice.expiresAt.toISOString()}.`,
      "You'll get a message here the moment it's confirmed on-chain.",
    ].join("\n");

    if (invoice.depositAddress) {
      const qrBuffer = await QRCode.toBuffer(invoice.depositAddress, { margin: 1, width: 320 });
      await ctx.replyWithPhoto({ source: qrBuffer }, { caption, parse_mode: "Markdown" });
    } else {
      await ctx.replyWithMarkdown(
        caption + "\n\n⚠️ No deposit address is configured yet — contact support.",
      );
    }
  });
}
