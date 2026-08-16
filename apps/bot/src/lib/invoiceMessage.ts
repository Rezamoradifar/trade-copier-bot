import type { Context } from "telegraf";
import QRCode from "qrcode";
import type { Payment } from "@trade-copier/db";

import { formatUsd } from "./format";

/** Shared invoice presentation for both the subscription plan picker and the shop -
    same QR + exact-amount-matters messaging either way. */
export async function sendInvoiceMessage(ctx: Context, invoice: Payment) {
  const amountLabel = formatUsd(invoice.requiredAmount.toString());
  const discountLine =
    invoice.discountPercent > 0
      ? [`🎁 ${invoice.discountPercent}٪ تخفیف دعوت روی این خرید اعمال شد.`, ""]
      : [];
  const caption = [
    "*فاکتور صادر شد*",
    "",
    ...discountLine,
    `دقیقاً \`${amountLabel}\` USDT (شبکه BEP-20 / BSC) به این آدرس بفرستید:`,
    `\`${invoice.depositAddress}\``,
    "",
    "⚠️ مبلغ باید دقیقاً همین عدد باشه — چون تشخیص خودکار پرداخت بر اساس همین مبلغ دقیقه. " +
      "اگه مبلغ رو گرد کنید، فعال‌سازی با تأخیر انجام می‌شه یا اصلاً تشخیص داده نمی‌شه.",
    "",
    `این فاکتور تا ${invoice.expiresAt.toISOString()} معتبره.`,
    "به محض تأیید پرداخت روی زنجیره، همین‌جا بهتون خبر می‌دیم.",
  ].join("\n");

  if (invoice.depositAddress) {
    const qrBuffer = await QRCode.toBuffer(invoice.depositAddress, { margin: 1, width: 320 });
    await ctx.replyWithPhoto({ source: qrBuffer }, { caption, parse_mode: "Markdown" });
  } else {
    await ctx.replyWithMarkdown(caption + "\n\n⚠️ آدرس واریز هنوز تنظیم نشده — با پشتیبانی تماس بگیرید.");
  }
}
