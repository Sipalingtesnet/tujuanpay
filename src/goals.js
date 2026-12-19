// TujuanPay core logic — zero dependencies, fully unit-testable.
// Money is handled in stroops (BigInt) end-to-end: 1 XLM = 10_000_000 stroops.
// No floats ever touch an amount.

export const STROOPS_PER_XLM = 10_000_000n;
export const HORIZON_TESTNET = "https://horizon-testnet.stellar.org";
export const FRIENDBOT = "https://friendbot.stellar.org";

/** Parse a decimal XLM string ("12", "12.5", "0.0000001") into stroops. Throws on junk. */
export function xlmToStroops(value) {
  const s = String(value).trim();
  if (!/^\d+(\.\d{1,7})?$/.test(s)) {
    throw new Error(`Invalid XLM amount: ${JSON.stringify(value)} (max 7 decimals)`);
  }
  const [whole, frac = ""] = s.split(".");
  const stroops = BigInt(whole) * STROOPS_PER_XLM + BigInt(frac.padEnd(7, "0") || "0");
  if (stroops <= 0n) throw new Error("Amount must be greater than zero");
  return stroops;
}

/** Format stroops back to a trimmed XLM decimal string. */
export function stroopsToXlm(stroops) {
  const v = BigInt(stroops);
  const whole = v / STROOPS_PER_XLM;
  const frac = (v % STROOPS_PER_XLM).toString().padStart(7, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

// --- Stellar account-id validation (StrKey: base32 + CRC16-XModem) ---
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Decode(str) {
  let bits = 0, acc = 0;
  const out = [];
  for (const ch of str) {
    const v = B32.indexOf(ch);
    if (v < 0) return null;
    acc = (acc << 5) | v; bits += 5;
    if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 0xff); }
  }
  return Uint8Array.from(out);
}
function crc16Xmodem(bytes) {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}
/** True only for a well-formed ed25519 public key (G..., 56 chars, valid checksum). */
export function isValidStellarAddress(addr) {
  if (typeof addr !== "string" || !/^G[A-Z2-7]{55}$/.test(addr)) return false;
  const raw = base32Decode(addr);
  if (!raw || raw.length !== 35 || raw[0] !== 0x30) return false; // 0x30 = ed25519 public key version byte
  const expected = crc16Xmodem(raw.subarray(0, 33));
  const actual = raw[33] | (raw[34] << 8); // checksum stored little-endian
  return expected === actual;
}

/** Short memo code that ties an on-chain payment to a goal. Text memos cap at 28 bytes. */
export function memoForGoal(goalId) {
  const code = String(goalId).replace(/[^a-zA-Z0-9]/g, "").slice(0, 12).toUpperCase();
  if (!code) throw new Error("goalId required for memo");
  return `TUJUAN-${code}`;
}

/**
 * SEP-0007 payment URI. Any SEP-7-aware wallet can open this and pre-fill
 * destination + amount + memo; the memo is what lets us reconcile the goal.
 */
export function paymentUri({ destination, amountXlm, memo, message }) {
  if (!isValidStellarAddress(destination)) throw new Error("Invalid destination address");
  xlmToStroops(amountXlm); // validate
  const q = new URLSearchParams({ destination, amount: String(amountXlm) });
  if (memo) { q.set("memo", memo); q.set("memo_type", "MEMO_TEXT"); }
  if (message) q.set("msg", message.slice(0, 300));
  return `web+stellar:pay?${q.toString()}`;
}

let counter = 0;
/** Create a savings goal. `targetXlm` is a decimal string; deadline ISO date optional. */
export function createGoal({ title, destination, targetXlm, deadline = null, note = "" }, now = new Date()) {
  if (!title || !String(title).trim()) throw new Error("Title is required");
  if (!isValidStellarAddress(destination)) throw new Error("Destination is not a valid Stellar address (G...)");
  const targetStroops = xlmToStroops(targetXlm);
  if (deadline && Number.isNaN(Date.parse(deadline))) throw new Error("Deadline must be an ISO date");
  const id = `g${now.getTime().toString(36)}${(counter++).toString(36)}`;
  return {
    id,
    title: String(title).trim().slice(0, 80),
    destination,
    targetStroops: targetStroops.toString(),
    targetXlm: stroopsToXlm(targetStroops),
    deadline,
    note: String(note).slice(0, 200),
    memo: memoForGoal(id),
    createdAt: now.toISOString(),
    contributions: [], // {txHash, from, amountStroops, at}
  };
}

/** Progress summary for a goal. Percent is capped at 100; overfunding is reported, not hidden. */
export function goalProgress(goal, now = new Date()) {
  const target = BigInt(goal.targetStroops);
  const raised = goal.contributions.reduce((sum, c) => sum + BigInt(c.amountStroops), 0n);
  const remaining = target > raised ? target - raised : 0n;
  const percent = target === 0n ? 100 : Math.min(100, Number((raised * 10000n) / target) / 100);
  let daysLeft = null, perDayXlm = null;
  if (goal.deadline) {
    daysLeft = Math.ceil((Date.parse(goal.deadline) - now.getTime()) / 86_400_000);
    if (daysLeft > 0 && remaining > 0n) {
      perDayXlm = stroopsToXlm((remaining + BigInt(daysLeft) - 1n) / BigInt(daysLeft)); // ceil
    }
  }
  return {
    raisedStroops: raised.toString(),
    raisedXlm: stroopsToXlm(raised),
    remainingXlm: stroopsToXlm(remaining),
    percent,
    complete: raised >= target,
    overfundedXlm: raised > target ? stroopsToXlm(raised - target) : "0",
    contributors: new Set(goal.contributions.map((c) => c.from)).size,
    daysLeft,
    perDayXlm,
  };
}

/** Split a remaining amount across N people, exact to the stroop (remainder goes to first shares). */
export function splitAmount(amountXlm, people) {
  if (!Number.isInteger(people) || people < 1 || people > 1000) throw new Error("people must be 1..1000");
  const total = xlmToStroops(amountXlm);
  const base = total / BigInt(people);
  const extra = Number(total % BigInt(people));
  return Array.from({ length: people }, (_, i) => stroopsToXlm(base + (i < extra ? 1n : 0n)));
}

/**
 * Reconcile Horizon payment records against a goal.
 * `payments`: [{txHash, from, to, amount (XLM string), assetType, memo}]
 * Only native-XLM payments to the goal destination carrying the goal memo count,
 * and each txHash counts once — re-running verification never double-counts.
 */
export function matchContributions(goal, payments) {
  const seen = new Set(goal.contributions.map((c) => c.txHash));
  const fresh = [];
  for (const p of payments) {
    if (p.to !== goal.destination) continue;
    if (p.assetType !== "native") continue;
    if (p.memo !== goal.memo) continue;
    if (seen.has(p.txHash)) continue;
    seen.add(p.txHash);
    fresh.push({
      txHash: p.txHash,
      from: p.from,
      amountStroops: xlmToStroops(p.amount).toString(),
      at: p.at ?? null,
    });
  }
  return fresh;
}
