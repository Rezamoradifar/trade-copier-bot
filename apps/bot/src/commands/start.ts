import { Markup, Telegraf, type Context } from "telegraf";
import { prisma } from "@trade-copier/db";

import { upsertUserFromTelegram } from "../lib/users";
import { createSubscriptionInvoice } from "../lib/invoices";
import { sendInvoiceMessage } from "../lib/invoiceMessage";
import { formatUsd } from "../lib/format";
import { env } from "../env";

const DISCLAIMER = [
  "⚠️ *هشدار ریسک*",
  "",
  "این بات معاملات یک حساب مرجع (Master) رو روی حساب MT4/5 خودتون کپی می‌کنه. معاملات " +
    "اهرم‌دار فارکس/CFD ریسک بالایی داره و ممکنه سرمایه‌تون رو از دست بدید. عملکرد گذشته " +
    "تضمینی برای آینده نیست و هیچ سودی تضمین نمی‌شه. فقط با پولی معامله کنید که از دست " +
    "دادنش براتون قابل تحمل باشه.",
  "",
  "برای ادامه، دکمهٔ «قبول دارم» رو بزنید.",
].join("\n");

async function sendPlanPicker(ctx: Context) {
  const plans = await prisma.plan.findMany({ where: { active: true }, orderBy: { priceUsdt: "asc" } });
  if (plans.length === 0) {
    await ctx.reply("فعلاً هیچ پلنی تعریف نشده — کمی بعد دوباره امتحان کنید.");
    return;
  }

  const buttons = plans.map((plan) =>
    Markup.button.callback(
      `${plan.name} — ${formatUsd(plan.priceUsdt)} USDT / ${plan.durationDays} روز (${plan.maxFollowerAccounts} حساب)`,
      `plan:${plan.id}`,
    ),
  );

  await ctx.reply("یک پلن انتخاب کنید:", Markup.inlineKeyboard(buttons.map((b) => [b])));
  await ctx.reply(
    `🎁 راستی، با /invite لینک دعوت اختصاصی خودتون رو بگیرید — هر کی باهاش بیاد، اولین خریدش ${env.referralDiscountPercent}٪ تخفیف می‌گیره.`,
  );
}

async function resolveReferrerId(startPayload: string | undefined): Promise<string | undefined> {
  if (!startPayload?.startsWith("ref_")) return undefined;
  const referrerId = startPayload.slice("ref_".length);
  const referrer = await prisma.user.findUnique({ where: { id: referrerId } });
  return referrer?.id;
}

export function registerStartCommand(bot: Telegraf) {
  bot.start(async (ctx) => {
    const referredById = await resolveReferrerId(ctx.startPayload);
    const user = await upsertUserFromTelegram(ctx.from.id, ctx.from.username, referredById);

    if (!user.hasAcceptedDisclaimer) {
      await ctx.replyWithMarkdown(
        DISCLAIMER,
        Markup.inlineKeyboard([Markup.button.callback("✅ قبول دارم", "accept_disclaimer")]),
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
      await ctx.reply("لطفاً دوباره /start رو بزنید و اول هشدار ریسک رو تأیید کنید.");
      return;
    }

    let invoice;
    try {
      invoice = await createSubscriptionInvoice(user.id, planId);
    } catch (err) {
      console.error("[start] failed to create invoice", err);
      await ctx.reply("الان نشد فاکتور بسازیم، چند لحظه دیگه دوباره امتحان کنید.");
      return;
    }

    await sendInvoiceMessage(ctx, invoice);
  });
}
