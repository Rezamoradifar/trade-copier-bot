export type SignalAction = "open" | "modify" | "close";
export type OrderSide = "buy" | "sell";
export type LotSizingMode = "fixed" | "multiplier" | "riskPercent";
export type LicenseStatus = "active" | "expired" | "revoked" | "not_found";
export type SignalDeliveryStatus = "filled" | "rejected" | "error";

/** What the Master EA POSTs to /api/signals for every open/modify/close on the master account. */
export interface SignalPayload {
  masterTicket: number;
  action: SignalAction;
  symbol: string;
  side: OrderSide;
  volume: number;
  price: number;
  sl: number;
  tp: number;
  comment?: string;
  eaTimestamp: number;
}

/** A signal as stored server-side and handed back to Follower EAs. */
export interface PendingSignal extends SignalPayload {
  id: string;
  receivedAt: number;
}

/** Per-follower copy settings, configured through the Telegram bot and enforced by the Follower EA. */
export interface FollowerConfig {
  lotSizingMode: LotSizingMode;
  lotSizingValue: number;
  maxDailyLossPercent: number;
  allowedSymbols: string[] | null;
  enabled: boolean;
}

/** Response body for GET /api/signals/pending. */
export interface FollowerPollResponse {
  licenseStatus: LicenseStatus;
  config: FollowerConfig;
  signals: PendingSignal[];
}

/** Body for POST /api/signals/ack, reported by the Follower EA after attempting a trade. */
export interface SignalAckPayload {
  signalId: string;
  followerAccountNumber: number;
  status: SignalDeliveryStatus;
  resultTicket?: number;
  message?: string;
}

/** A subscription plan. Seeded into the DB from config - never hardcoded inline in bot/API logic. */
export interface PlanConfig {
  id: string;
  name: string;
  priceUsdt: number;
  durationDays: number;
  maxFollowerAccounts: number;
}
