import { prisma, type PaymentKind } from "@trade-copier/db";
import { env } from "../env";

const MAX_OFFSET_ATTEMPTS = 25;

/** Picks a requiredAmount = base price + a small unique fractional offset, so a shared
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

async function createInvoiceRecord(params: {
  userId: string;
  kind: PaymentKind;
  planId?: string;
  productId?: string;
  basePrice: number;
}) {
  const requiredAmount = await pickUniqueRequiredAmount(params.basePrice);
  return prisma.payment.create({
    data: {
      userId: params.userId,
      kind: params.kind,
      planId: params.planId,
      productId: params.productId,
      requiredAmount,
      depositAddress: env.depositAddress,
      expiresAt: new Date(Date.now() + env.invoiceExpiryMinutes * 60_000),
    },
  });
}

export async function createSubscriptionInvoice(userId: string, planId: string) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { id: planId } });
  return createInvoiceRecord({ userId, kind: "subscription", planId, basePrice: plan.priceUsdt });
}

export async function createShopInvoice(userId: string, productId: string) {
  const product = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
  return createInvoiceRecord({ userId, kind: "shop_order", productId, basePrice: product.priceUsdt });
}
