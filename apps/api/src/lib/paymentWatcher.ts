import { prisma, createLicenseForSubscription } from "@trade-copier/db";

/**
 * The payment watcher periodically checks pending Payment rows against real on-chain
 * activity and confirms/expires them. Behind this interface so the signal routes could
 * be built and tested in Stage 2 without a live BscScan key; `createBscscanPaymentWatcher`
 * below is the real implementation.
 */
export interface PaymentWatcher {
  start(): void;
  stop(): void;
}

/** No-op watcher used when no payment provider is configured yet (e.g. local dev). */
export function createNoopPaymentWatcher(): PaymentWatcher {
  return {
    start() {},
    stop() {},
  };
}

interface BscscanTokenTx {
  hash: string;
  to: string;
  value: string;
  tokenDecimal: string;
  confirmations: string;
}

interface BscscanTokenTxResponse {
  status: string;
  message: string;
  result: BscscanTokenTx[] | string;
}

const MATCH_EPSILON = 0.0005;
const MIN_CONFIRMATIONS = 3;

export interface BscscanWatcherOptions {
  apiKey: string;
  usdtContractAddress: string;
  depositAddress: string;
  pollIntervalMs?: number;
  apiBaseUrl?: string;
}

/** Real payment watcher: polls BscScan for incoming BEP-20 USDT transfers to the shared
    deposit address and matches them to pending invoices by their (deliberately unique)
    required amount - see Payment.requiredAmount in the Prisma schema for why. */
export function createBscscanPaymentWatcher(options: BscscanWatcherOptions): PaymentWatcher {
  const pollIntervalMs = options.pollIntervalMs ?? 30_000;
  const apiBaseUrl = options.apiBaseUrl ?? "https://api.bscscan.com/api";
  let timer: ReturnType<typeof setInterval> | undefined;

  async function fetchIncomingTransfers(): Promise<BscscanTokenTx[]> {
    const url = new URL(apiBaseUrl);
    url.searchParams.set("module", "account");
    url.searchParams.set("action", "tokentx");
    url.searchParams.set("contractaddress", options.usdtContractAddress);
    url.searchParams.set("address", options.depositAddress);
    url.searchParams.set("sort", "desc");
    url.searchParams.set("offset", "100");
    url.searchParams.set("page", "1");
    url.searchParams.set("apikey", options.apiKey);

    const response = await fetch(url);
    const data = (await response.json()) as BscscanTokenTxResponse;

    if (data.status !== "1" || !Array.isArray(data.result)) return [];
    return data.result.filter(
      (tx) => tx.to.toLowerCase() === options.depositAddress.toLowerCase(),
    );
  }

  async function reconcilePendingPayments() {
    const pending = await prisma.payment.findMany({
      where: { status: "pending", expiresAt: { gt: new Date() } },
      include: { subscription: true },
    });
    if (pending.length === 0) {
      await expireStalePayments();
      return;
    }

    let transfers: BscscanTokenTx[];
    try {
      transfers = await fetchIncomingTransfers();
    } catch (err) {
      console.error("[paymentWatcher] failed to fetch BscScan transfers", err);
      return;
    }

    for (const tx of transfers) {
      if (Number(tx.confirmations) < MIN_CONFIRMATIONS) continue;

      const alreadyUsed = await prisma.payment.findFirst({ where: { txHash: tx.hash } });
      if (alreadyUsed) continue;

      const amount = Number(tx.value) / 10 ** Number(tx.tokenDecimal);
      const match = pending.find(
        (payment) => Math.abs(Number(payment.requiredAmount) - amount) < MATCH_EPSILON,
      );
      if (!match) continue;

      await confirmPayment(match.id, tx.hash);
    }

    await expireStalePayments();
  }

  async function confirmPayment(paymentId: string, txHash: string) {
    const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.status !== "pending") return;

    const now = new Date();

    if (payment.kind === "shop_order") {
      if (!payment.productId) {
        console.error(`[paymentWatcher] shop_order payment ${payment.id} has no productId`);
        return;
      }
      const order = await prisma.order.create({
        data: { userId: payment.userId, productId: payment.productId, paymentId: payment.id },
      });
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: "confirmed", txHash, confirmedAt: now },
      });
      void order; // fulfillment (invite link / content delivery) happens in apps/bot's notifier
      return;
    }

    if (!payment.planId) {
      console.error(`[paymentWatcher] subscription payment ${payment.id} has no planId`);
      return;
    }
    const plan = await prisma.plan.findUniqueOrThrow({ where: { id: payment.planId } });
    const expiresAt = new Date(now.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);

    const subscription = await prisma.subscription.create({
      data: { userId: payment.userId, planId: payment.planId, status: "active", startedAt: now, expiresAt },
    });

    await createLicenseForSubscription(subscription.id);

    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: "confirmed", txHash, confirmedAt: now, subscriptionId: subscription.id },
    });
  }

  async function expireStalePayments() {
    await prisma.payment.updateMany({
      where: { status: "pending", expiresAt: { lt: new Date() } },
      data: { status: "expired" },
    });
  }

  return {
    start() {
      if (timer) return;
      timer = setInterval(() => {
        reconcilePendingPayments().catch((err) =>
          console.error("[paymentWatcher] reconcile failed", err),
        );
      }, pollIntervalMs);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = undefined;
    },
  };
}
