// End-to-end Stellar TESTNET proof for TujuanPay.
//
//   npm run testnet-demo
//
// What it does, with zero real money and zero stored secrets:
//   1. Generates two ephemeral keypairs IN MEMORY (secrets are never
//      printed, written to disk, or reused after this process exits).
//   2. Funds both via Friendbot (free testnet XLM).
//   3. Creates a TujuanPay goal for the receiver and pays 25 XLM to it
//      with the goal memo, signed by the ephemeral sender.
//   4. Verifies the contribution back through the app's own Horizon
//      reconciliation code and prints the public tx hash + explorer link.
//   5. Writes testnet-proof.json containing ONLY public data
//      (public keys, memo, tx hash) for the hackathon submission.
import { writeFile } from "node:fs/promises";
import { Keypair, Horizon, TransactionBuilder, Networks, Operation, Asset, Memo, BASE_FEE } from "@stellar/stellar-sdk";
import { createGoal, goalProgress } from "../src/goals.js";
import { verifyGoalOnChain } from "../src/horizon.js";

const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
const sender = Keypair.random();   // ephemeral, memory-only
const receiver = Keypair.random(); // ephemeral, memory-only

async function fund(kp, label) {
  const res = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error(`Friendbot failed for ${label}: HTTP ${res.status}`);
  console.log(`funded ${label}: ${kp.publicKey()}`);
}

await fund(sender, "sender");
await fund(receiver, "receiver (goal destination)");

const goal = createGoal({
  title: "School fees for Nadia — semester 2",
  destination: receiver.publicKey(),
  targetXlm: "100",
});
console.log(`goal ${goal.id} memo=${goal.memo} target=${goal.targetXlm} XLM`);

const account = await horizon.loadAccount(sender.publicKey());
const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
  .addOperation(Operation.payment({ destination: receiver.publicKey(), asset: Asset.native(), amount: "25" }))
  .addMemo(Memo.text(goal.memo))
  .setTimeout(300)
  .build();
tx.sign(sender);
// Submit the signed envelope directly with a long timeout and retries.
// Re-posting the SAME envelope is idempotent (same hash + sequence number),
// so a network timeout can never double-pay.
const envelope = tx.toEnvelope().toXDR("base64");
let result = null, lastErr = null;
for (let attempt = 1; attempt <= 3 && !result; attempt++) {
  try {
    const res = await fetch("https://horizon-testnet.stellar.org/transactions", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ tx: envelope }),
      signal: AbortSignal.timeout(60_000),
    });
    const body = await res.json();
    if (res.ok) result = body;
    else if (body?.extras?.result_codes?.transaction === "tx_bad_seq") {
      // A previous attempt actually landed; find it by scanning the receiver.
      const { fresh } = await verifyGoalOnChain(goal);
      if (fresh.length) result = { hash: fresh[0].txHash };
      else throw new Error(`Horizon rejected tx: ${JSON.stringify(body.extras?.result_codes)}`);
    } else throw new Error(`Horizon HTTP ${res.status}: ${JSON.stringify(body?.extras?.result_codes ?? body)}`);
  } catch (err) {
    lastErr = err;
    console.log(`submit attempt ${attempt} failed (${err.message}); retrying same envelope…`);
  }
}
if (!result) throw lastErr ?? new Error("submit failed");
console.log(`payment submitted: ${result.hash}`);
console.log(`explorer: https://stellar.expert/explorer/testnet/tx/${result.hash}`);

// Reconcile through the app's own read-only verification path.
const { scanned, fresh } = await verifyGoalOnChain(goal);
goal.contributions.push(...fresh);
const progress = goalProgress(goal);
console.log(`verification: scanned=${scanned} matched=${fresh.length} raised=${progress.raisedXlm}/${goal.targetXlm} XLM (${progress.percent}%)`);
if (fresh.length !== 1 || progress.raisedXlm !== "25") {
  throw new Error("Reconciliation did not match the payment just made");
}

const proof = {
  network: "stellar-testnet",
  goalTitle: goal.title,
  memo: goal.memo,
  destination: receiver.publicKey(),
  sender: sender.publicKey(),
  amountXlm: "25",
  txHash: result.hash,
  explorer: `https://stellar.expert/explorer/testnet/tx/${result.hash}`,
  note: "Ephemeral testnet accounts; secret keys were generated in memory, never stored or printed.",
};
await writeFile(new URL("../testnet-proof.json", import.meta.url), JSON.stringify(proof, null, 2) + "\n");
console.log("wrote testnet-proof.json (public data only)");
