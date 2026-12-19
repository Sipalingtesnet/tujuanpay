const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function api(path, opts) {
  const res = await fetch(path, { headers: { "content-type": "application/json" }, ...opts });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
  return body;
}

function render(goals) {
  $("#goals").innerHTML = goals.length ? goals.map((g) => `
    <article class="goal">
      <h3>${esc(g.title)} ${g.progress.complete ? "✅ complete" : ""}</h3>
      <div class="bar"><div style="width:${g.progress.percent}%"></div></div>
      <p class="meta"><strong>${g.progress.raisedXlm} / ${g.targetXlm} XLM</strong> (${g.progress.percent}%)
        · ${g.progress.remainingXlm} XLM to go · ${g.progress.contributors} contributor(s)
        ${g.progress.daysLeft !== null ? `· ${g.progress.daysLeft} day(s) left` : ""}
        ${g.progress.perDayXlm ? `· save ${g.progress.perDayXlm} XLM/day` : ""}</p>
      <p class="meta">Destination <code>${esc(g.destination)}</code><br>Memo (required): <code>${esc(g.memo)}</code></p>
      <p class="uri"><code>${esc(g.paymentUri)}</code></p>
      <div class="actions">
        <button class="ghost" data-copy="${esc(g.paymentUri)}">Copy payment link</button>
        <button data-verify="${g.id}">Verify on testnet</button>
      </div>
      <p class="meta" data-status="${g.id}"></p>
      ${g.contributions.length ? `<ul class="meta">${g.contributions.map((c) =>
        `<li>${esc(c.from.slice(0, 6))}… paid — tx <code>${esc(c.txHash.slice(0, 16))}…</code></li>`).join("")}</ul>` : ""}
    </article>`).join("")
    : `<p class="hint">No goals yet. Create one above.</p>`;

  document.querySelectorAll("[data-copy]").forEach((b) =>
    b.onclick = () => { navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied"; });
  document.querySelectorAll("[data-verify]").forEach((b) =>
    b.onclick = async () => {
      const status = document.querySelector(`[data-status="${b.dataset.verify}"]`);
      status.textContent = "Scanning Horizon testnet…";
      try {
        const r = await api(`/api/goals/${b.dataset.verify}/verify`, { method: "POST", body: "{}" });
        status.textContent = `Scanned ${r.scanned} incoming payment(s), matched ${r.added} new contribution(s).`;
        load();
      } catch (e) { status.textContent = `Verification failed: ${e.message}`; }
    });
}

async function load() { render(await api("/api/goals")); }

$("#create").onsubmit = async (e) => {
  e.preventDefault();
  $("#err").textContent = "";
  const f = new FormData(e.target);
  try {
    await api("/api/goals", {
      method: "POST",
      body: JSON.stringify({
        title: f.get("title"), destination: f.get("destination").trim(),
        targetXlm: f.get("targetXlm"), deadline: f.get("deadline") || null,
      }),
    });
    e.target.reset();
    load();
  } catch (err) { $("#err").textContent = err.message; }
};

load();
