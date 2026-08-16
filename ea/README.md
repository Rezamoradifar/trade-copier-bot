# MT4/5 Expert Advisors — setup guide

Two EAs, written for **MetaTrader 5** (MQL5):

- `MasterCopier.mq5` — runs on the signal-provider's account. Detects every open, close,
  and SL/TP modify and reports it to the backend.
- `FollowerCopier.mq5` — runs on a subscriber's account. Polls the backend and replicates
  what the master does, using that subscriber's configured lot-sizing and risk settings.
- `JsonLite.mqh` — small JSON helper shared by both EAs. Must sit in the same folder as
  the two `.mq5` files (they `#include "JsonLite.mqh"` as a relative include).

## Installing on the VPS

1. Install MetaTrader 5, then open **one terminal instance per account** (one for the
   master, one per follower) — MT5 only supports a single account login per terminal
   instance, so each account needs its own installation folder on the VPS.
2. In each terminal: `File > Open Data Folder > MQL5 > Experts`. Copy `MasterCopier.mq5` /
   `FollowerCopier.mq5` and `JsonLite.mqh` into that folder (master's terminal only needs
   `MasterCopier.mq5`; follower terminals only need `FollowerCopier.mq5` — both need
   `JsonLite.mqh`).
3. Open MetaEditor (F4) and compile (F7) each `.mq5` file. Fix any compiler errors before
   continuing — **these files have not been compiled in this project's dev environment**
   (no MetaEditor available there), only reviewed for correctness. Compile and test on a
   demo account before running with real money.
4. In the terminal: `Tools > Options > Expert Advisors`, check "Allow WebRequest for
   listed URL" and add your backend's base URL (e.g. `https://api.yourdomain.com`).
   WebRequest calls fail silently without this step.
5. Drag the EA onto a chart. Enable "Allow Algo Trading" (top toolbar).

## MasterCopier inputs

| Input | Meaning |
|---|---|
| `ApiBaseUrl` | Backend base URL, no trailing slash |
| `MasterApiKey` | Must equal `MASTER_API_KEY` in the backend's `.env` |

## FollowerCopier inputs

| Input | Meaning |
|---|---|
| `ApiBaseUrl` | Backend base URL, no trailing slash |
| `LicenseKey` | Sent to the subscriber by the Telegram bot after payment confirms |
| `PollIntervalSeconds` | How often to check for new signals (default 2s) |
| `MagicNumber` | Tags this EA's own positions so it never touches manual/other-EA trades |

The follower EA binds itself to whichever MT4/5 account number first authenticates with
a given license key — one license = one account. Its lot-sizing mode, multiplier/fixed
value, symbol allow-list and max-daily-loss cutoff are all controlled server-side (via the
Telegram bot / admin tooling against the `FollowerConfig` table), not via EA inputs, so
they can be changed without recompiling or reattaching the EA.

## Known limitations (v1)

- **Partial closes / reversals** are not copied — `MasterCopier` only handles full
  open (`DEAL_ENTRY_IN`) and full close (`DEAL_ENTRY_OUT` / `DEAL_ENTRY_OUT_BY`). A
  partial close on the master will not be reflected on followers.
- **Backlog on late connect**: a follower only receives signals received *after* its
  license was issued (`GET /api/signals/pending` filters by `receivedAt >= license
  createdAt`). If the master already closed a position before a follower's first
  connection, that stale "open" is still queued and will be executed — there's no
  position-state reconciliation yet. Advise subscribers to connect their EA promptly
  after purchase.
- **Polling latency**: signals reach followers within `PollIntervalSeconds` (default
  2s), not instantly. Not suitable for scalping strategies with sub-second entries.
- **SL/TP are copied as absolute price levels**, not recalculated per-account. This
  matches how most commercial trade copiers behave and is fine when master/follower
  trade the same symbol at similar prices, but can diverge on accounts with very
  different spreads or a different broker's price feed for the same symbol.

## Testing before going live

1. Open two MT5 demo accounts (or a demo master + demo follower).
2. Point both EAs at a locally or dev-hosted `apps/api` instance.
3. Open a small trade on the master account; confirm it appears in the `Signal` table
   (`SELECT * FROM "Signal" ORDER BY "receivedAt" DESC LIMIT 5;`).
4. Confirm the follower's `Experts` log shows it polling and replicating the trade, and
   that a matching position appears on the follower account with the configured lot size.
5. Close the master's trade and confirm the follower's position closes too.
6. Only then move to real accounts, starting with the smallest plan / lot multiplier.
