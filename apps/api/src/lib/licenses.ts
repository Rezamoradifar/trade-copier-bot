import crypto from "node:crypto";
import { prisma } from "@trade-copier/db";
import type { LicenseStatus, FollowerConfig } from "@trade-copier/shared";

export function generateLicenseKey(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/** A license's raw `status` column can be `active`, but the underlying subscription may
    have since expired - this combines both into the single status the Follower EA sees. */
export async function resolveLicenseStatus(license: {
  status: string;
  subscription: { status: string; expiresAt: Date | null };
}): Promise<LicenseStatus> {
  if (license.status === "revoked") return "revoked";
  if (license.subscription.status !== "active") return "expired";
  if (license.subscription.expiresAt && license.subscription.expiresAt.getTime() < Date.now()) {
    return "expired";
  }
  return "active";
}

export const DEFAULT_FOLLOWER_CONFIG: FollowerConfig = {
  lotSizingMode: "multiplier",
  lotSizingValue: 1,
  maxDailyLossPercent: 5,
  allowedSymbols: null,
  enabled: true,
};

export function toFollowerConfig(row: {
  lotSizingMode: string;
  lotSizingValue: number;
  maxDailyLossPercent: number;
  allowedSymbols: string | null;
  enabled: boolean;
} | null): FollowerConfig {
  if (!row) return DEFAULT_FOLLOWER_CONFIG;
  return {
    lotSizingMode: row.lotSizingMode as FollowerConfig["lotSizingMode"],
    lotSizingValue: row.lotSizingValue,
    maxDailyLossPercent: row.maxDailyLossPercent,
    allowedSymbols: row.allowedSymbols ? row.allowedSymbols.split(",") : null,
    enabled: row.enabled,
  };
}

export async function findLicenseByKey(key: string) {
  return prisma.license.findUnique({
    where: { key },
    include: { subscription: true, followerConfig: true },
  });
}
