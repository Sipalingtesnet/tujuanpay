// TujuanPay local server — Node built-ins only, no build step.
//   node src/server.js        -> http://localhost:8787
// Goals live in memory (demo scope); contributions are reconciled from
// Stellar testnet Horizon on demand. No secret keys are ever accepted here.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createGoal, goalProgress, paymentUri, splitAmount } from "./goals.js";
import { verifyGoalOnChain } from "./horizon.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const PORT = process.env.PORT || 8787;
const goals = new Map();

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};
const readBody = (req) => new Promise((resolve, reject) => {
  let data = "";
  req.on("data", (c) => { data += c; if (data.length > 64_000) req.destroy(); });
  req.on("end", () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
  req.on("error", reject);
});
const view = (goal) => ({
  ...goal,
  progress: goalProgress(goal),
  paymentUri: paymentUri({
    destination: goal.destination,
    amountXlm: goalProgress(goal).remainingXlm === "0" ? goal.targetXlm : goalProgress(goal).remainingXlm,
    memo: goal.memo,
    message: goal.title,
  }),
});

export const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const parts = url.pathname.split("/").filter(Boolean);

    if (url.pathname === "/api/health") return json(res, 200, { ok: true, network: "testnet", goals: goals.size });

    if (req.method === "POST" && url.pathname === "/api/goals") {
      const goal = createGoal(await readBody(req));
      goals.set(goal.id, goal);
      return json(res, 201, view(goal));
    }
    if (req.method === "GET" && url.pathname === "/api/goals") {
      return json(res, 200, [...goals.values()].map(view));
    }
    if (req.method === "POST" && parts[0] === "api" && parts[1] === "goals" && parts[3] === "verify") {
      const goal = goals.get(parts[2]);
      if (!goal) return json(res, 404, { error: "goal not found" });
      const { scanned, fresh } = await verifyGoalOnChain(goal);
      goal.contributions.push(...fresh);
      return json(res, 200, { scanned, added: fresh.length, goal: view(goal) });
    }
    if (req.method === "POST" && url.pathname === "/api/split") {
      const { amountXlm, people } = await readBody(req);
      return json(res, 200, { shares: splitAmount(amountXlm, people) });
    }
    if (url.pathname.startsWith("/api/")) return json(res, 404, { error: "not found" });

    const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    if (!/^[\w.-]+$/.test(file)) return json(res, 400, { error: "bad path" });
    const body = await readFile(join(root, file));
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch (err) {
    json(res, err.code === "ENOENT" ? 404 : 400, { error: String(err.message || err) });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log(`TujuanPay demo: http://localhost:${PORT} (Stellar testnet, read-only verification)`));
}
