import type { PlanConfig } from "./types";

/**
 * Default subscription plans used to seed the database on first run.
 * Prices/durations are placeholders - edit these before going live, then
 * change plans via the DB (admin tooling), not by redeploying code.
 */
export const DEFAULT_PLANS: PlanConfig[] = [
  { id: "starter", name: "Starter", priceUsdt: 29, durationDays: 30, maxFollowerAccounts: 1 },
  { id: "pro", name: "Pro", priceUsdt: 79, durationDays: 30, maxFollowerAccounts: 3 },
  { id: "elite", name: "Elite", priceUsdt: 199, durationDays: 30, maxFollowerAccounts: 10 },
];
