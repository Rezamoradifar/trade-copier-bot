# trade-copier-bot

A subscription MT4/5 trade-copier sold and managed entirely through a Telegram bot, with
crypto (USDT/BEP-20) payments auto-confirmed on-chain. First of a planned family of
Telegram-bot products; see the project's other plans for the referral/growth, shop, and
AI content-generation bots that will follow the same monorepo pattern.

## How it fits together

```
Master MT5 terminal                 Follower MT5 terminal(s)
   MasterCopier.mq5                    FollowerCopier.mq5
        │  POST /api/signals               │  GET /api/signals/pending
        │                                   │  POST /api/signals/ack
        ▼                                   ▼
                  apps/api (Fastify)
                  - ingests signals
                  - serves pending signals per license
                  - payment watcher (polls BscScan, confirms
                    USDT payments, issues licenses)
                        │
                        ▼
                  packages/db (Postgres via Prisma)
                        ▲
                        │
                  apps/bot (Telegraf)
                  - /start: disclaimer → plan picker → invoice (QR + exact amount)
                  - notifies the user the moment their payment confirms, with
                    their license key and setup steps
                  - /status, /mystats, /support, admin commands
```

`apps/api` and `apps/bot` both talk to the same Postgres database directly through
`packages/db` (a shared Prisma schema/client) - there's no internal HTTP layer between
them. The HTTP API's job is specifically the EA-facing contract: it's the only piece
untrusted client software (the EAs, running on subscribers' own machines) talks to.

## Why crypto payments are amount-matched, not address-per-user

There's one shared deposit address (`DEPOSIT_ADDRESS`). Each invoice gets a unique
required amount (plan price + a small random fractional offset, e.g. `79.0347` USDT).
`apps/api`'s payment watcher polls BscScan for incoming BEP-20 USDT transfers to that
address and matches by exact amount - simpler than generating and monitoring a fresh
wallet per invoice, at the cost of requiring the customer to send the *exact* amount
shown (the bot's invoice message makes this explicit).

## Local development

Prerequisites: Node 20+, a local Postgres (or `docker compose up postgres`).

```bash
npm install
cp .env.example .env        # fill in TELEGRAM_BOT_TOKEN at minimum
npm run db:migrate           # applies packages/db/prisma/migrations
npm run --workspace=@trade-copier/db seed   # seeds the default plans
npm run api:dev              # apps/api with hot reload
npm run bot:dev              # apps/bot with hot reload, separate terminal
```

Without `BSCSCAN_API_KEY` and `DEPOSIT_ADDRESS` set, the API logs a warning and payments
never auto-confirm - fine for developing everything except the live payment path. Without
`DATABASE_URL` pointed at a real Postgres, nothing that touches the DB will work.

## Deploying (VPS, docker-compose)

```bash
cp .env.example .env
# Fill in every value. Two docker-specific notes:
#  - DATABASE_URL's host must be `postgres` (the compose service name), not `localhost`:
#      postgresql://postgres:postgres@postgres:5432/trade_copier
#  - Set a real POSTGRES_PASSWORD too (docker-compose.yml reads it from .env).
docker compose up -d --build
```

This brings up Postgres, runs migrations + seeds the default plans (the one-shot
`migrate` service), then starts `api` (port 4000) and `bot`. The MT4/5 side runs
separately - see `ea/README.md` for installing the EAs on the same or a different VPS
with MetaTrader terminals.

## Repo layout

- `apps/api` - Fastify backend: signal ingest/poll/ack, license binding, BscScan payment
  watcher.
- `apps/bot` - Telegraf Telegram bot: disclaimer, plan picker, invoicing, license
  delivery, `/status`, `/mystats`, `/support`, admin commands.
- `packages/db` - Prisma schema (`User`, `Plan`, `Subscription`, `Payment`, `License`,
  `FollowerConfig`, `Signal`, `SignalDelivery`) and shared client, used directly by both
  apps.
- `packages/shared` - Shared TypeScript types (the signal/license/plan wire contract) and
  the default plan config.
- `ea/` - `MasterCopier.mq5`, `FollowerCopier.mq5`, the shared `JsonLite.mqh` parser, and
  a full VPS/MetaTrader setup guide.

## Admin operations (via the bot, from an `ADMIN_TELEGRAM_IDS` account)

- `/subscribers` - latest 20 active subscriptions.
- `/revoke <license key>` - immediately disables a license (the Follower EA will see
  `licenseStatus: "revoked"` on its next poll and stop trading).
- `/broadcast <message>` - sends a message to every user who has ever started the bot.

## Known limitations / next steps

- One master account per deployment in v1 (no multi-master routing).
- No admin web UI yet - plan/price changes and manual payment overrides go through the
  database directly (or future bot commands).
- See `ea/README.md`'s "Known limitations" for the EA-level ones (partial closes, signal
  backlog on late connect, polling latency).
