import { prisma } from "@trade-copier/db";
import { env } from "../env";

export async function upsertUserFromTelegram(telegramId: number, username?: string, referredById?: string) {
  const id = String(telegramId);
  // referredById is only ever applied on first creation - the `update` branch never
  // touches it, so a user's referrer can't be set or changed after their first /start.
  return prisma.user.upsert({
    where: { telegramId: id },
    update: { username },
    create: { telegramId: id, username, isAdmin: env.adminTelegramIds.includes(id), referredById },
  });
}

export function isAdminTelegramId(telegramId: number): boolean {
  return env.adminTelegramIds.includes(String(telegramId));
}
