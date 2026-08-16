import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "@trade-copier/db";
import type { FollowerPollResponse, PendingSignal } from "@trade-copier/shared";

import { env } from "../env";
import { findLicenseByKey, resolveLicenseStatus, toFollowerConfig } from "../lib/licenses";

const signalPayloadSchema = z.object({
  masterTicket: z.number().int(),
  action: z.enum(["open", "modify", "close"]),
  symbol: z.string().min(1),
  side: z.enum(["buy", "sell"]),
  volume: z.number().positive(),
  price: z.number(),
  sl: z.number(),
  tp: z.number(),
  comment: z.string().optional(),
  eaTimestamp: z.number(),
});

const ackPayloadSchema = z.object({
  signalId: z.string().min(1),
  followerAccountNumber: z.string().min(1),
  status: z.enum(["filled", "rejected", "error"]),
  resultTicket: z.number().int().optional(),
  message: z.string().optional(),
});

export async function signalsRoutes(app: FastifyInstance) {
  // Master EA -> ingest a signal
  app.post("/api/signals", async (request, reply) => {
    if (request.headers["x-master-key"] !== env.masterApiKey) {
      return reply.code(401).send({ error: "invalid master key" });
    }

    const parsed = signalPayloadSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid payload", details: parsed.error.flatten() });
    }

    const signal = await prisma.signal.create({
      data: {
        masterTicket: parsed.data.masterTicket,
        action: parsed.data.action,
        symbol: parsed.data.symbol,
        side: parsed.data.side,
        volume: parsed.data.volume,
        price: parsed.data.price,
        sl: parsed.data.sl,
        tp: parsed.data.tp,
        comment: parsed.data.comment,
        eaTimestamp: BigInt(Math.trunc(parsed.data.eaTimestamp)),
      },
    });

    return reply.code(201).send({ id: signal.id });
  });

  // Follower EA -> poll for signals it hasn't been delivered yet
  app.get("/api/signals/pending", async (request, reply) => {
    const licenseKey = request.headers["x-license-key"];
    const accountNumber = request.headers["x-account-number"];

    if (
      typeof licenseKey !== "string" ||
      typeof accountNumber !== "string" ||
      !/^\d{1,20}$/.test(accountNumber)
    ) {
      return reply.code(400).send({ error: "missing/invalid x-license-key or x-account-number" });
    }

    const license = await findLicenseByKey(licenseKey);
    if (!license) {
      const body: FollowerPollResponse = {
        licenseStatus: "not_found",
        config: toFollowerConfig(null),
        signals: [],
      };
      return reply.send(body);
    }

    // A license binds to the first account that authenticates with it, preventing one
    // key from silently serving multiple MT4/5 accounts beyond what the plan allows.
    if (!license.accountNumber) {
      await prisma.license.update({ where: { id: license.id }, data: { accountNumber } });
    } else if (license.accountNumber !== accountNumber) {
      return reply.code(403).send({ error: "license already bound to a different account" });
    }

    const licenseStatus = await resolveLicenseStatus(license);
    const config = toFollowerConfig(license.followerConfig);

    if (licenseStatus !== "active" || !config.enabled) {
      const body: FollowerPollResponse = { licenseStatus, config, signals: [] };
      return reply.send(body);
    }

    // Only signals received since this license was issued, and not yet delivered to it.
    // (v1 limitation: if the master already closed a position before a follower first
    // connects, the stale "open" is still queued - documented in ea/README.md.)
    const rows = await prisma.signal.findMany({
      where: {
        receivedAt: { gte: license.createdAt },
        deliveries: { none: { licenseId: license.id } },
      },
      orderBy: { receivedAt: "asc" },
      take: 50,
    });

    const signals: PendingSignal[] = rows.map((row) => ({
      id: row.id,
      masterTicket: row.masterTicket,
      action: row.action,
      symbol: row.symbol,
      side: row.side,
      volume: row.volume,
      price: row.price,
      sl: row.sl,
      tp: row.tp,
      comment: row.comment ?? undefined,
      eaTimestamp: Number(row.eaTimestamp),
      receivedAt: row.receivedAt.getTime(),
    }));

    const body: FollowerPollResponse = { licenseStatus, config, signals };
    return reply.send(body);
  });

  // Follower EA -> report the outcome of trying to replicate a signal
  app.post("/api/signals/ack", async (request, reply) => {
    const licenseKey = request.headers["x-license-key"];
    if (typeof licenseKey !== "string") {
      return reply.code(400).send({ error: "missing x-license-key" });
    }

    const parsed = ackPayloadSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid payload", details: parsed.error.flatten() });
    }

    const license = await findLicenseByKey(licenseKey);
    if (!license) return reply.code(404).send({ error: "license not found" });
    if (license.accountNumber !== parsed.data.followerAccountNumber) {
      return reply.code(403).send({ error: "account number does not match license" });
    }

    await prisma.signalDelivery.upsert({
      where: { signalId_licenseId: { signalId: parsed.data.signalId, licenseId: license.id } },
      update: {
        status: parsed.data.status,
        resultTicket: parsed.data.resultTicket,
        message: parsed.data.message,
      },
      create: {
        signalId: parsed.data.signalId,
        licenseId: license.id,
        status: parsed.data.status,
        resultTicket: parsed.data.resultTicket,
        message: parsed.data.message,
      },
    });

    return reply.code(204).send();
  });
}
