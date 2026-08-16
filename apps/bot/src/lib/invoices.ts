import { prisma } from "@trade-copier/db";
import { env } from "../env";

const MAX_OFFSET_ATTEMPTS = 25;

/** Picks a requiredAmount = plan price + a small unique fractional offset, so a shared
    deposit address can still tell which pending invoice an incoming transfer is for. */
async function pickUniqueRequiredAmount(basePrice: number): Promise<number> {
  for (let attempt = 0; attempt < MAX_OFFSET_ATTEMPTS; attempt++) {
    const offset = Math.round(Math.random() * 990 + 10) / 10000; // 0.0010 - 0.1000
    const candidate = Math.round((basePrice + offset) * 10000) / 10000;
    const collision = await prisma.payment.findFirst({
      where: { requiredAmount: candidate, status: "pending" },
    });
    if (!collision) return candidate;
  }
  throw new Error("Could not allocate a unique invoice amount, try again shortly.");
}

export async function createInvoice(userId: string, planId: string) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { id: planId } });
  const requiredAmount = await pickUniqueRequiredAmount(plan.priceUsdt);

  return prisma.payment.create({
    data: {
      userId,
      planId,
      requiredAmount,
      depositAddress: env.depositAddress,
      expiresAt: new Date(Date.now() + env.invoiceExpiryMinutes * 60_000),
    },
  });
}

export async function getInvoice(paymentId: string) {
  return prisma.payment.findUnique({
    where: { id: paymentId },
    include: { plan: true, subscription: { include: { licenses: true } } },
  });
}
