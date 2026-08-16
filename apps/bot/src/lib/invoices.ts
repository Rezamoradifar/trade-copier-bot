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

/** A referred user gets REFERRAL_DISCOUNT_PERCENT off their first purchase ever (any
    kind) - checked fresh each time, never cached, so it can't be reused. */
async function referralDiscountPercentFor(userId: string): Promise<number> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.referredById) return 0;

  const priorConfirmedPurchases = await prisma.payment.count({
    where: { userId, status: "confirmed" },
  });
  return priorConfirmedPurchases === 0 ? env.referralDiscountPercent : 0;
}

async function createInvoiceRecord(params: {
  userId: string;
  kind: PaymentKind;
  planId?: string;
  productId?: string;
  basePrice: number;
}) {
  const discountPercent = await referralDiscountPercentFor(params.userId);
  const discountedPrice = Math.round(params.basePrice * (1 - discountPercent / 100) * 100) / 100;
  const requiredAmount = await pickUniqueRequiredAmount(discountedPrice);

  return prisma.payment.create({
    data: {
      userId: params.userId,
      kind: params.kind,
      planId: params.planId,
      productId: params.productId,
      requiredAmount,
      discountPercent,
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
