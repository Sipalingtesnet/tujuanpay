# TujuanPay — goal jars on Stellar

**Who it's for:** Indonesian migrant workers and their families — and anyone who
saves toward a named goal (school fees, Lebaran travel, a motorbike down payment)
with contributions coming from several people in different places.

**What it does:** Create a savings goal tied to a Stellar address. TujuanPay gives
the goal a memo code and a SEP-0007 `web+stellar:pay` payment-request link that any
Stellar wallet can open pre-filled. Contributions are then **reconciled directly
from the chain**: the app scans Horizon for native payments to the goal address
carrying the goal memo and updates progress — no custodian, no database of record,
no trusting screenshots of transfers.

## How to run (judges: this is the whole setup)

Requires Node.js ≥ 18. No build step, no environment variables, no secrets.

```bash
npm install        # only needed for the testnet demo script (@stellar/stellar-sdk)
npm start          # demo UI + API at http://localhost:8787
npm test           # 7 unit tests, zero network
npm run testnet-demo   # end-to-end proof on Stellar testnet (see below)
```

The web app itself (`src/server.js`, `src/goals.js`, `src/horizon.js`, `public/`)
uses **Node built-ins only**. The Stellar SDK is used solely by
`scripts/testnet-demo.mjs` to sign a testnet payment.

## Try it in 60 seconds

1. `npm start`, open http://localhost:8787.
2. Create a goal: title, a Stellar address (`G…`, checksum-validated), target XLM, optional deadline.
3. Copy the payment-request link — it encodes destination, remaining amount, and the goal memo.
4. Anyone pays it from a Stellar wallet (testnet in this demo).
5. Click **Verify on testnet** — progress updates from Horizon data, matched by memo.
   Re-verifying never double-counts a transaction.

## Testnet proof

`npm run testnet-demo` runs the full loop on Stellar **testnet** with zero real
money and zero stored secrets:

1. Generates two ephemeral keypairs **in memory** (secrets are never printed,
   written to disk, or reused).
2. Funds both via Friendbot (free testnet XLM).
3. Creates a 100 XLM goal and pays 25 XLM into it with the goal memo.
4. Reconciles the payment back through the app's own Horizon verification code
   and asserts 25/100 XLM raised.
5. Writes `testnet-proof.json` with **public data only** (public keys, memo,
   transaction hash, explorer link) for the submission form.

> **Honest status (20 Dec 2026):** the demo was run from a sandboxed VM whose
> egress proxy stalls outbound HTTP POSTs, so the signed payment could not be
> submitted from that machine (Friendbot funding and all Horizon reads worked;
> `POST /transactions` timed out). The script is standard Horizon submission and
> is expected to complete on a normal network in under a minute. Before
> submitting, run it once, then paste the resulting tx hash from
> `testnet-proof.json` into the DoraHacks form. Nothing here is mocked — the
> reconciliation path is the same code the UI uses, and it is unit-tested
> against recorded Horizon response shapes.

## Architecture

```
public/            vanilla HTML/CSS/JS demo UI (no framework, no build)
src/goals.js       core logic, zero deps: stroop-exact amounts (BigInt),
                   StrKey checksum validation, memo codes, SEP-7 URIs,
                   progress/per-day math, exact splits, reconciliation
src/horizon.js     read-only Horizon client: fetch incoming payments,
                   resolve transaction memos, match contributions
src/server.js      Node http server: static UI + JSON API
                   POST /api/goals · GET /api/goals
                   POST /api/goals/:id/verify · POST /api/split · GET /api/health
scripts/testnet-demo.mjs   ephemeral-account end-to-end testnet proof
test/goals.test.mjs        node:test suite (amounts, checksums, splits,
                           idempotent reconciliation, Horizon parsing)
```

Design choices that matter:

- **Stroops, never floats.** All amounts are `BigInt` stroops end-to-end;
  splitting 10 XLM three ways is exact to the stroop.
- **Memo as the join key.** One destination address can host many goals;
  the `TUJUAN-…` text memo (≤ 28 bytes) ties each payment to its goal.
- **Read-only verification.** The server never sees a secret key. It only
  reads public Horizon data, so it is safe to host anywhere.
- **Idempotent reconciliation.** Contributions are keyed by tx hash;
  verifying twice changes nothing.
- **Checksum-validated addresses.** A mistyped destination is rejected at
  goal creation (full StrKey CRC16 check), not after money is sent.

## Known limitations (stated plainly)

- Goals are stored in server memory in this demo (restart = empty list).
  Production would persist goals; contributions already live on-chain.
- Verification scans the 50 most recent payments to the destination.
- Native XLM only in this version; issued assets (e.g. a rupiah stablecoin)
  are the obvious next step and only need an asset filter change.
- No IDR conversion is shown, deliberately: a wrong exchange rate in a
  savings app is worse than none. A priced oracle/anchor quote belongs in v2.

## Roadmap

- Issued-asset goals (stablecoin-denominated targets, XLM still settles fees)
- Shareable goal pages + QR codes for the SEP-7 link
- Path-payment contributions (pay in any asset, goal receives the target asset)
- Persistent storage + multi-goal dashboards for families

## Hackathon

Built for **Stellar Hacks: Full Orbit** (DoraHacks, submissions close
29 Dec 2026 20:00 UTC). Open theme; runs on Stellar testnet.
Submission checklist and draft form text: see `SUBMISSION.md`.
