/**
 * The payment watcher periodically checks pending Payment rows against real on-chain
 * activity and confirms/expires them. It is deliberately behind this interface so the
 * signal-ingest/pending/ack routes (the core of Stage 2) can be built and tested without
 * a live BscScan key or funds. Stage 3 supplies `createBscscanPaymentWatcher`, the real
 * implementation.
 */
export interface PaymentWatcher {
  start(): void;
  stop(): void;
}

/** No-op watcher used when no payment provider is configured yet (e.g. local dev). */
export function createNoopPaymentWatcher(): PaymentWatcher {
  return {
    start() {
      // intentionally does nothing - see createBscscanPaymentWatcher for the real logic
    },
    stop() {},
  };
}
