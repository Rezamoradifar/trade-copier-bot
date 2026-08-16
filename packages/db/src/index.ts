import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __tradeCopierPrisma: PrismaClient | undefined;
}

/** Single shared Prisma client, reused across hot reloads in dev. */
export const prisma = globalThis.__tradeCopierPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.__tradeCopierPrisma = prisma;
}

export * from "@prisma/client";
