# DoraHacks submission checklist — Stellar Hacks: Full Orbit

Deadline: **29 Dec 2026 20:00 UTC** (= 30 Dec 2026 03:00 WIB). Prize pool
$10,000 in XLM, top 10 (1st $3,000 · 2nd $2,000 · 3rd $1,250 · 4th $1,000 ·
5th $750 · 6th–10th $400). Judging: working product 30, innovation 25,
market fit 25, code quality 20. Only work done during the hackathon counts.

## Requirements (per event page) → status

- [x] Something that runs on Stellar (testnet is eligible) — TujuanPay
      reconciles real testnet payments via Horizon; `npm run testnet-demo`
      produces the verifiable tx hash (see blocker below).
- [ ] **Public open-source repo** (GitHub/GitLab/Bitbucket) with full source
      + README — code is ready and git-initialised locally; needs aa's
      account to create the public repo and push. No secrets in the tree
      (`.gitignore` covers `node_modules/`, `.env`).
- [x] Clear run instructions — README "How to run": `npm install`,
      `npm start`, `npm test`, `npm run testnet-demo`.
- [ ] Contract IDs / tx hashes in the form — paste from
      `testnet-proof.json` after one successful demo run.
- [ ] Demo video — optional. A 60–90s screen recording of create-goal →
      pay → verify would help the working-product score.
- [ ] Register + submit on DoraHacks before the deadline — aa's account,
      aa's action. Nothing has been registered or submitted yet.
- [ ] If placed: winner KYC (ID + selfie check) and tax form (W-9/W-8BEN)
      for the payee, within the window in the official rules. Indonesian
      KTP acceptable per aa's standing rule — confirm on the rules page at
      submission time.

## Blocker to clear before submitting

The build VM's egress proxy stalls outbound HTTP POSTs, so the testnet
payment in `npm run testnet-demo` timed out at submission from that machine
(Friendbot funding + Horizon reads succeeded; three ephemeral account pairs
were funded, no payment landed, no secret was stored or printed).
Fix: run `npm run testnet-demo` once from any normal network (aa's phone
hotspot laptop, a free cloud shell, or Rise retrying if the proxy clears).
It prints the tx hash and writes `testnet-proof.json`. Then update the
"Honest status" note in README.md with the hash and remove the caveat.

## Draft form text

**Project name:** TujuanPay — goal jars on Stellar

**One-liner:** Savings goals your family can fund from anywhere: SEP-7
payment requests on Stellar, reconciled on-chain by memo — no custodian,
no screenshots of transfers.

**Description:** Indonesian migrant workers send money home for named
purposes — school fees, Lebaran travel, a motorbike deposit — but the
family has no shared, trustworthy view of "how close are we?" TujuanPay
turns a Stellar address into a goal jar: each goal gets a memo code and a
`web+stellar:pay` link anyone can pay from a Stellar wallet. The app then
scans Horizon for native payments carrying that memo and updates progress
automatically. Amounts are stroop-exact (BigInt, never floats), addresses
are StrKey-checksum-validated, reconciliation is idempotent by tx hash,
and the server never touches a secret key — verification is read-only
public chain data. Demo runs on testnet; the same code path works on
mainnet by pointing Horizon at the public network.

**Tech:** Node.js (built-ins only for the app), vanilla JS UI,
@stellar/stellar-sdk for the testnet proof script, Horizon API, SEP-0007.

**Links to fill in:** public repo URL · testnet tx hash (from
`testnet-proof.json`) · optional demo video.
