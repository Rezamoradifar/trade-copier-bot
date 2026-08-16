import { prisma } from "@trade-copier/db";
import { env } from "../env";

export async function upsertUserFromTelegram(telegramId: number, username?: string) {
  const id = String(telegramId);
  return prisma.user.upsert({
    where: { telegramId: id },
    update: { username },
    create: { telegramId: id, username, isAdmin: env.adminTelegramIds.includes(id) },
  });
}

export function isAdminTelegramId(telegramId: number): boolean {
  return env.adminTelegramIds.includes(String(telegramId));
}
