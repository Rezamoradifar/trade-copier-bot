import type { Telegraf } from "telegraf";
import { prisma } from "@trade-copier/db";

const POLL_INTERVAL_MS = 15_000;

function formatLicenseMessage(planName: string, licenseKey: string): string {
  return [
    `✅ Payment confirmed — your *${planName}* plan is active.`,
    "",
    "Your license key:",
    `\`${licenseKey}\``,
    "",
    "Setup:",
    "1. Install FollowerCopier.mq5 on your MT4/5 chart (see the setup guide sent by the admin, or ea/README.md in the project repo).",
    "2. Paste this key into the EA's LicenseKey input.",
    "3. The EA binds itself to your account automatically on first connection.",
    "",
    "Use /status anytime to check your subscription and connected accounts.",
  ].join("\n");
}

/** Background loop: notifies users the moment apps/api's payment watcher confirms their
    invoice, without the user having to poll or press a button. Separate process/DB poll
    from the payment watcher itself - both just read/write the same Payment rows. */
export function startLicenseNotifier(bot: Telegraf) {
  const timer = setInterval(async () => {
    try {
      const confirmed = await prisma.payment.findMany({
        where: { status: "confirmed", notifiedAt: null },
        include: { plan: true, user: true, subscription: { include: { licenses: true } } },
      });

      for (const payment of confirmed) {
        const license = payment.subscription?.licenses[0];
        const message = license
          ? formatLicenseMessage(payment.plan.name, license.key)
          : `✅ Payment confirmed for *${payment.plan.name}*, but no license was found - contact support.`;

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
