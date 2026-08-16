import type { Telegraf } from "telegraf";
import { prisma } from "@trade-copier/db";

const POLL_INTERVAL_MS = 15_000;

function formatLicenseMessage(planName: string, licenseKey: string): string {
  return [
    `✅ پرداخت تأیید شد — پلن *${planName}* شما فعال شد.`,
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
    invoice, without the user having to poll or press a button. Separate process/DB poll
    from the payment watcher itself - both just read/write the same Payment rows. */
export function startLicenseNotifier(bot: Telegraf) {
  const timer = setInterval(async () => {
    try {
      // TODO(Stage E3): also handle kind: "shop_order" confirmations here (fulfillment).
      const confirmed = await prisma.payment.findMany({
        where: { status: "confirmed", notifiedAt: null, kind: "subscription" },
        include: { plan: true, user: true, subscription: { include: { licenses: true } } },
      });

      for (const payment of confirmed) {
        if (!payment.plan) continue;
        const license = payment.subscription?.licenses[0];
        const message = license
          ? formatLicenseMessage(payment.plan.name, license.key)
          : `✅ پرداخت پلن *${payment.plan.name}* تأیید شد، ولی لایسنسی پیدا نشد - با پشتیبانی تماس بگیرید.`;

        try {
          await bot.telegram.sendMessage(payment.user.telegramId, message, { parse_mode: "Markdown" });
        } catch (err) {
          console.error(`[licenseNotifier] failed to message user ${payment.user.telegramId}`, err);
        }

        await prisma.payment.update({ where: { id: payment.id }, data: { notifiedAt: new Date() } });
      }
    } catch (err) {
      console.error("[licenseNotifier] poll failed", err);
    }
  }, POLL_INTERVAL_MS);

  return () => clearInterval(timer);
}
