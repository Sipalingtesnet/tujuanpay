import { test } from "node:test";
import assert from "node:assert/strict";
import {
  xlmToStroops, stroopsToXlm, isValidStellarAddress, createGoal,
  goalProgress, splitAmount, paymentUri, matchContributions, memoForGoal,
} from "../src/goals.js";
import { fetchIncomingPayments } from "../src/horizon.js";

// Public example address from Stellar docs (not anyone's funded account here).
const ADDR = "GAIRISXKPLOWZBMFRPU5XRGUUX3VMA3ZEWKBM5MSNRU3CHV6P4PYZ74D";
const OTHER = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"; // all-zero key, valid checksum

test("amounts: exact stroop conversion, no floats", () => {
  assert.equal(xlmToStroops("1"), 10_000_000n);
  assert.equal(xlmToStroops("0.0000001"), 1n);
  assert.equal(xlmToStroops("350.1234567"), 3_501_234_567n);
  assert.equal(stroopsToXlm(3_501_234_567n), "350.1234567");
  assert.equal(stroopsToXlm(10_000_000n), "1");
  assert.throws(() => xlmToStroops("1.00000001")); // 8 decimals
  assert.throws(() => xlmToStroops("0"));
  assert.throws(() => xlmToStroops("-5"));
  assert.throws(() => xlmToStroops("1e3"));
});

test("address validation checks StrKey checksum, not just shape", () => {
  assert.equal(isValidStellarAddress(ADDR), true);
  assert.equal(isValidStellarAddress(OTHER), true);
  assert.equal(isValidStellarAddress(ADDR.slice(0, 55) + "A"), false); // broken checksum
  assert.equal(isValidStellarAddress("S" + ADDR.slice(1)), false);     // secret-key shape rejected
  assert.equal(isValidStellarAddress(""), false);
  assert.equal(isValidStellarAddress(null), false);
});

test("goal creation + memo + SEP-7 payment URI", () => {
  const g = createGoal({ title: "Lebaran travel", destination: ADDR, targetXlm: "100.5" });
  assert.equal(g.targetXlm, "100.5");
  assert.equal(g.memo, memoForGoal(g.id));
  assert.ok(Buffer.byteLength(g.memo) <= 28);
  const uri = paymentUri({ destination: ADDR, amountXlm: "25", memo: g.memo, message: g.title });
  assert.ok(uri.startsWith("web+stellar:pay?"));
  assert.ok(uri.includes(`destination=${ADDR}`));
  assert.ok(uri.includes("memo_type=MEMO_TEXT"));
  assert.throws(() => createGoal({ title: "x", destination: "nope", targetXlm: "1" }));
});

test("progress: percent, remaining, per-day, overfunding", () => {
  const g = createGoal({ title: "Fees", destination: ADDR, targetXlm: "100", deadline: "2027-01-09" });
  g.contributions.push(
    { txHash: "a", from: OTHER, amountStroops: xlmToStroops("25").toString() },
    { txHash: "b", from: ADDR, amountStroops: xlmToStroops("15").toString() },
  );
  const p = goalProgress(g, new Date("2026-12-30T00:00:00Z"));
  assert.equal(p.raisedXlm, "40");
  assert.equal(p.remainingXlm, "60");
  assert.equal(p.percent, 40);
  assert.equal(p.contributors, 2);
  assert.equal(p.daysLeft, 10);
  assert.equal(p.perDayXlm, "6");
  g.contributions.push({ txHash: "c", from: OTHER, amountStroops: xlmToStroops("70").toString() });
  const p2 = goalProgress(g);
  assert.equal(p2.complete, true);
  assert.equal(p2.percent, 100);
  assert.equal(p2.overfundedXlm, "10");
});

test("split is exact to the stroop", () => {
  assert.deepEqual(splitAmount("10", 3), ["3.3333334", "3.3333333", "3.3333333"]);
  const shares = splitAmount("0.0000010", 3);
  assert.equal(shares.reduce((s, x) => s + xlmToStroops(x), 0n), 10n);
  assert.throws(() => splitAmount("10", 0));
});

test("reconciliation: only matching memo/native/destination, never double-counts", () => {
  const g = createGoal({ title: "Fees", destination: ADDR, targetXlm: "100" });
  const payments = [
    { txHash: "ok1", from: OTHER, to: ADDR, amount: "25", assetType: "native", memo: g.memo },
    { txHash: "wrong-memo", from: OTHER, to: ADDR, amount: "25", assetType: "native", memo: "TUJUAN-OTHER" },
    { txHash: "wrong-asset", from: OTHER, to: ADDR, amount: "25", assetType: "credit_alphanum4", memo: g.memo },
    { txHash: "wrong-dest", from: OTHER, to: OTHER, amount: "25", assetType: "native", memo: g.memo },
    { txHash: "ok1", from: OTHER, to: ADDR, amount: "25", assetType: "native", memo: g.memo }, // duplicate record
  ];
  const fresh = matchContributions(g, payments);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].amountStroops, "250000000");
  g.contributions.push(...fresh);
  assert.equal(matchContributions(g, payments).length, 0); // re-verify is idempotent
});

test("horizon fetch resolves memos and tolerates unfunded accounts", async () => {
  const fakeFetch = async (url) => {
    if (url.includes("/payments")) {
      return { ok: true, status: 200, json: async () => ({ _embedded: { records: [
        { type: "payment", to: ADDR, from: OTHER, amount: "25.0000000", asset_type: "native",
          transaction_hash: "abc", created_at: "2026-12-20T00:00:00Z",
          _links: { transaction: { href: "https://horizon-testnet.stellar.org/transactions/abc" } } },
        { type: "create_account", to: ADDR, from: OTHER },
      ] } }) };
    }
    return { ok: true, status: 200, json: async () => ({ memo_type: "text", memo: "TUJUAN-TEST" }) };
  };
  const payments = await fetchIncomingPayments(ADDR, { fetchImpl: fakeFetch });
  assert.equal(payments.length, 1);
  assert.equal(payments[0].memo, "TUJUAN-TEST");

  const notFound = async () => ({ ok: false, status: 404, json: async () => ({}) });
  assert.deepEqual(await fetchIncomingPayments(ADDR, { fetchImpl: notFound }), []);
});
