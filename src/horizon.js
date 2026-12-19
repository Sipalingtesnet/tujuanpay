// Read-only Horizon access (testnet by default). No keys, no signing here —
// verification only reads public chain data, so it is safe to run anywhere.
import { HORIZON_TESTNET, matchContributions } from "./goals.js";

/**
 * Fetch recent native payments received by `destination`, resolving each
 * payment's transaction memo (Horizon payment records don't carry the memo,
 * so we follow the transaction link). `fetchImpl` is injectable for tests.
 */
export async function fetchIncomingPayments(destination, { horizon = HORIZON_TESTNET, limit = 50, fetchImpl = fetch } = {}) {
  const url = `${horizon}/accounts/${destination}/payments?limit=${limit}&order=desc`;
  const res = await fetchImpl(url);
  if (res.status === 404) return []; // account not funded/created yet — no payments, not an error
  if (!res.ok) throw new Error(`Horizon payments failed: HTTP ${res.status}`);
  const body = await res.json();
  const records = body?._embedded?.records ?? [];
  const payments = [];
  for (const r of records) {
    if (r.type !== "payment" || r.to !== destination) continue;
    let memo = null;
    const txHref = r._links?.transaction?.href;
    if (txHref) {
      const txRes = await fetchImpl(txHref);
      if (txRes.ok) {
        const tx = await txRes.json();
        if (tx.memo_type === "text") memo = tx.memo ?? null;
      }
    }
    payments.push({
      txHash: r.transaction_hash,
      from: r.from,
      to: r.to,
      amount: r.amount,
      assetType: r.asset_type,
      memo,
      at: r.created_at ?? null,
    });
  }
  return payments;
}

/** Verify a goal against the chain: returns newly matched contributions (not yet applied). */
export async function verifyGoalOnChain(goal, opts = {}) {
  const payments = await fetchIncomingPayments(goal.destination, opts);
  return { scanned: payments.length, fresh: matchContributions(goal, payments) };
}
