import crypto from "node:crypto";
import { prisma } from "./client";

export function generateLicenseKey(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/** Creates a new license (and its default FollowerConfig row) for an active subscription.
    Used both when a subscription first activates and when a customer requests an
    additional follower slot, up to their plan's maxFollowerAccounts. */
export async function createLicenseForSubscription(subscriptionId: string) {
  return prisma.license.create({
    data: {
      subscriptionId,
      key: generateLicenseKey(),
      followerConfig: { create: {} }, // schema defaults: multiplier x1, 5% max daily loss, all symbols, enabled
    },
    include: { followerConfig: true },
  });
}

export async function countLicensesForSubscription(subscriptionId: string) {
  return prisma.license.count({ where: { subscriptionId, status: { not: "revoked" } } });
}
