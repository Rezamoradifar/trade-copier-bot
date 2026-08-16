import type { Telegraf } from "telegraf";
import { prisma } from "@trade-copier/db";

import { escapeMarkdown } from "./format";

const POLL_INTERVAL_MS = 15_000;

function formatLicenseMessage(planName: string, licenseKey: string): string {
  return [
    `✅ پرداخت تأیید شد — پلن *${escapeMarkdown(planName)}* شما فعال شد.`,
    "",
    "کلید لایسنس شما:",
    `\`${licenseKey}\``,
    "",
    "مراحل نصب:",
    "۱. فایل FollowerCopier.mq5 رو روی چارت حساب MT4/5 خودتون نصب کنید (راهنمای کامل رو از ادمین بگیرید یا ea/README.md پروژه رو ببینید).",
    "۲. این کلید رو در ورودی LicenseKey مربوط به EA وارد کنید.",
    "۳. EA در اولین اتصال، خودش رو به حساب شما متصل می‌کنه.",
    "",
    "هر وقت خواستید با /status وضعیت اشتراک و حساب‌های متصل رو ببینید.",
  ].join("\n");
}

/** Background loop: notifies users the moment apps/api's payment watcher confirms their
    invoice, without the user having to poll or press a button. Handles both purchase
    kinds - subscription (send license) and shop_order (fulfill + deliver). Separate
    DB poll from the payment watcher itself - both just read/write the same Payment rows. */
export function startPaymentNotifier(bot: Telegraf) {
  const timer = setInterval(async () => {
    try {
      const confirmed = await prisma.payment.findMany({
        where: { status: "confirmed", notifiedAt: null },
        include: {
          plan: true,
          product: true,
          user: true,
          subscription: { include: { licenses: true } },
          order: true,
        },
      });

      for (const payment of confirmed) {
        try {
          if (payment.kind === "subscription" && payment.plan) {
            const license = payment.subscription?.licenses[0];
            const message = license
              ? formatLicenseMessage(payment.plan.name, license.key)
              : `✅ پرداخت پلن *${escapeMarkdown(payment.plan.name)}* تأیید شد، ولی لایسنسی پیدا نشد - با پشتیبانی تماس بگیرید.`;
            await bot.telegram.sendMessage(payment.user.telegramId, message, { parse_mode: "Markdown" });
          } else if (payment.kind === "shop_order" && payment.product && payment.order) {
            await fulfillOrder(bot, payment.user.telegramId, payment.product, payment.order.id);
          } else {
            console.error(`[paymentNotifier] payment ${payment.id} missing plan/product/order for its kind`);
          }
        } catch (err) {
          console.error(`[paymentNotifier] failed to message user ${payment.user.telegramId}`, err);
        }

        await prisma.payment.update({ where: { id: payment.id }, data: { notifiedAt: new Date() } });
      }
    } catch (err) {
      console.error("[paymentNotifier] poll failed", err);
    }
  }, POLL_INTERVAL_MS);

  return () => clearInterval(timer);
}

async function fulfillOrder(
  bot: Telegraf,
  telegramId: string,
  product: { id: string; name: string; deliveryType: string; deliveryChannelId: string | null; deliveryContent: string | null },
  orderId: string,
) {
  const productName = escapeMarkdown(product.name);
  try {
    if (product.deliveryType === "channel_invite" && product.deliveryChannelId) {
      const invite = await bot.telegram.createChatInviteLink(product.deliveryChannelId, { member_limit: 1 });
      await bot.telegram.sendMessage(
        telegramId,
        `✅ پرداخت *${productName}* تأیید شد.\n\nلینک دعوت اختصاصی شما (فقط یک بار قابل استفاده):\n\`${invite.invite_link}\``,
        { parse_mode: "Markdown" },
      );
    } else if (product.deliveryType === "digital_content" && product.deliveryContent) {
      await bot.telegram.sendMessage(
        telegramId,
        `✅ پرداخت *${productName}* تأیید شد.\n\n${escapeMarkdown(product.deliveryContent)}`,
        { parse_mode: "Markdown" },
      );
    } else {
      await bot.telegram.sendMessage(
        telegramId,
        `✅ پرداخت *${productName}* تأیید شد، ولی تحویل خودکار پیکربندی نشده - با پشتیبانی تماس بگیرید.`,
        { parse_mode: "Markdown" },
      );
      await prisma.order.update({ where: { id: orderId }, data: { status: "failed" } });
      return;
    }
    await prisma.order.update({ where: { id: orderId }, data: { status: "fulfilled", fulfilledAt: new Date() } });
  } catch (err) {
    console.error(`[paymentNotifier] failed to fulfill order ${orderId}`, err);
    await prisma.order.update({ where: { id: orderId }, data: { status: "failed" } });
  }
}
