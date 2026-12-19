# DoraHacks submission — Stellar Hacks: Full Orbit (FINAL DRAFT)

Deadline: **29 Dec 2026 20:00 UTC** (= 30 Dec 2026 03:00 WIB). Prize pool
$10,000 in XLM, top 10. Judging: working product 30, innovation 25,
market fit 25, code quality 20.

## Status 20 Dec 2026

- [x] Runs on Stellar testnet — real payment, see tx hash below.
- [x] Public-repo ready: LICENSE (MIT), README with run instructions,
      `testnet-proof.json` in repo root, secret scan clean, `.gitignore`
      covers `node_modules/`, `.env`, `*.secret`.
- [x] Tx hash for the form (below).
- [ ] Public repo created + pushed — needs aa's choice of GitHub account
      (see final report; local `gh` is logged in as Sipalingtesnet, not
      reynaldi23960).
- [ ] Register + submit on DoraHacks — aa's account, aa's click,
      before 29 Dec 2026 20:00 UTC. Do not wait until the last day.
- [ ] Optional demo video 60–90s: create goal → copy SEP-7 link → verify.
- [ ] If placed: winner KYC (Indonesian KTP) + tax form W-8BEN.

## Copy-paste form text

**Project name:**
TujuanPay — goal jars on Stellar

**One-liner:**
Savings goals your family can fund from anywhere: SEP-7 payment requests
on Stellar, reconciled on-chain by memo — no custodian, no screenshots
of transfers.

**Description:**
Indonesian migrant workers send money home for named purposes — school
fees, Lebaran travel, a motorbike deposit — but the family has no shared,
trustworthy view of "how close are we?" TujuanPay turns a Stellar address
into a goal jar: each goal gets a memo code and a `web+stellar:pay` link
anyone can pay from a Stellar wallet. The app then scans Horizon for
native payments carrying that memo and updates progress automatically.
Amounts are stroop-exact (BigInt, never floats), addresses are
StrKey-checksum-validated, reconciliation is idempotent by tx hash, and
the server never touches a secret key — verification is read-only public
chain data. Demo runs on testnet; the same code path works on mainnet by
pointing Horizon at the public network.

**Tech stack:**
Node.js (built-ins only for the app), vanilla JS UI,
@stellar/stellar-sdk for the testnet proof script, Horizon API, SEP-0007.

**How to run:**
`npm install` · `npm start` (http://localhost:8787) · `npm test`
(7 unit tests) · `npm run testnet-demo` (end-to-end testnet proof)

**Testnet transaction hash:**
7d24f92a20b6fd0c540621d36ad1f3caa217df17f275bd52b2da8fa820808a01

**Explorer:**
https://stellar.expert/explorer/testnet/tx/7d24f92a20b6fd0c540621d36ad1f3caa217df17f275bd52b2da8fa820808a01

**Proof details:** 25 XLM paid into a 100 XLM goal
("School fees for Nadia — semester 2"), memo `TUJUAN-GMXUULZ990`,
ledger 6337439. Public details in `testnet-proof.json` in the repo.

**GitHub repo URL:** (fill after push)
**Demo video URL:** (optional, fill if recorded)
