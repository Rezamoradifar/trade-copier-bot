import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

export const env = {
  botToken: required("TELEGRAM_BOT_TOKEN"),
  adminTelegramIds: (process.env.ADMIN_TELEGRAM_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean),
  depositAddress: process.env.DEPOSIT_ADDRESS ?? "",
  supportContact: process.env.SUPPORT_CONTACT ?? "(set SUPPORT_CONTACT in .env)",
  invoiceExpiryMinutes: Number(process.env.INVOICE_EXPIRY_MINUTES ?? 30),
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5",
  contentDailyLimit: Number(process.env.CONTENT_DAILY_LIMIT ?? 5),
  referralDiscountPercent: Number(process.env.REFERRAL_DISCOUNT_PERCENT ?? 10),
};
