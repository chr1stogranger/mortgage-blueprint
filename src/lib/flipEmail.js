// The Flip Deal tab's "Email to lenders" (Kim Silverman's intake form,
// 2026-12-04): the scenario as plain text a loan officer pastes into an
// email to the lenders they shop it with. Built only from the scenario; it
// never names the client. A blank figure prints as "[ ]" so a missing number
// is obvious before it goes out, the way Kim's form does it.

import { normalizeFlip, trackProfit, flipSchedule } from "./flip.js";
import { sowTotals, FLIP_CONDITIONS } from "./flipScope.js";
import { messageLineHtml } from "./emailLinks.js";

const usd = (v) => (v == null || !isFinite(v) ? "[ ]" : `$${Math.round(v).toLocaleString("en-US")}`);
const pct1 = (r) => (r == null || !isFinite(r) ? "[ ]" : `${(r * 100).toFixed(1)}%`);
const has = (v) => v != null && v !== "";

/**
 * @param {object} o
 * @param {object} o.flip      the scenario's flip
 * @param {object|null} o.sizing  flipSizing() for it (null until rehab + ARV)
 * @param {number} o.price     purchase price (as-is value on a refinance)
 * @param {number} o.rate
 * @param {number} o.creditScore
 * @param {string} o.propType
 * @param {string} o.address
 * @param {string} o.coe       close of escrow, as shown
 * @param {number} o.brokerFees
 * @param {{name?:string,nmls?:string,company?:string}} o.lo
 * @param {boolean} o.signoff  false: stop at "Thank you," (the send window adds the signature)
 */
export function flipLenderEmail({ flip, sizing, price, rate, creditScore, propType, address, coe, brokerFees, lo = {}, signoff = true }) {
  const f = normalizeFlip(flip);
  const s = sizing;
  const refi = f.txn === "refi";
  const L = [];
  L.push("Hi,", "");
  L.push(`Please review the Fix & Flip ${refi ? "refinance" : "purchase"} scenario below and send back your best terms.`, "");
  L.push(`LOAN REQUEST · FIX & FLIP ${refi ? "REFINANCE" : "PURCHASE"}`);
  if (refi) {
    L.push(`As-Is Value: ${usd(price)}`);
    L.push(`Original Purchase Price: ${usd(f.origPrice)}${f.acquired ? ` (acquired ${f.acquired})` : ""}`);
    L.push(`Existing Loan Payoff: ${usd(f.payoff ?? 0)}${!(f.payoff > 0) ? " (owned free and clear)" : ""}`);
    if (f.rehabDone > 0) L.push(`Renovation Completed: ${usd(f.rehabDone)}`);
    L.push(`Cash-Out Requested: ${s ? usd(s.cashOut) : usd(f.cashOut)}`);
    L.push(`Base Loan Amount: ${s ? `${usd(s.base)} (${pct1(s.ltv)} of as-is)` : "[ ]"}`);
    L.push(`Remaining Renovation: ${usd(f.rehab)}`);
  } else {
    L.push(`Purchase Price: ${usd(price)}`);
    L.push(`Down Payment: ${s ? `${Math.round(s.downPct * 100) / 100}% (${usd(s.down)})` : f.downReq != null ? `${f.downReq}%` : "[ ]"}`);
    L.push(`Base Loan Amount: ${s ? `${usd(s.base)} (${pct1(s.ltv)} LTV)` : "[ ]"}`);
    L.push(`Renovation Budget: ${usd(f.rehab)}`);
  }
  L.push(`Rehab Funding: ${f.rehabFundPct}%${s ? ` (${usd(s.lenderRehab)} lender-funded, ${usd(s.borrowerRehab)} borrower-funded)` : ""}`);
  L.push(`Total Loan Requested: ${s ? `${usd(s.loan)} (${pct1(s.ltc)} LTC)` : "[ ]"}`);
  L.push(`ARV: ${usd(f.arv)}${s ? ` (${pct1(s.arvLtv)} LTARV, ${pct1(s.ltcArv)} LTCARV)` : ""}`);
  L.push(`Term: ${f.months} months · Interest Reserves: ${f.irMonths ? `${f.irMonths} months` : "None"}`);
  if (rate > 0) L.push(`Rate we're seeing: ${Number(rate).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}%, interest-only`);
  L.push("");

  L.push("BORROWER");
  L.push(`Credit Score: ${creditScore > 0 ? creditScore : "[ ]"}`);
  const e = f.exp;
  const exp = [
    has(e.flips) ? `${e.flips} flip${e.flips === 1 ? "" : "s"}` : null,
    has(e.refiHolds) ? `${e.refiHolds} refi-hold${e.refiHolds === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  L.push(`Experience: ${exp.length ? `${exp.join(", ")} (last 36 months)` : "[ ]"}${has(e.years) ? `, ${e.years} year${e.years === 1 ? "" : "s"} investing` : ""}`);
  if (has(e.groundUp) && e.groundUp > 0) L.push(`Ground-up projects: ${e.groundUp}`);
  if (has(e.rentals)) L.push(`Rentals owned: ${e.rentals}`);
  if (e.team) L.push(`Licenses & team: ${e.team}`);
  if (f.vesting) L.push(`Vesting: ${f.vesting}${f.entity ? ` (${f.entity})` : ""}`);
  const done = f.track.filter((r) => r.address || r.purchase);
  if (done.length) {
    L.push("Track record:");
    for (const r of done) {
      const p = trackProfit(r);
      const parts = [r.kind, r.purchase ? `bought ${usd(r.purchase)}` : null, r.rehab ? `rehab ${usd(r.rehab)}` : null,
        r.sold ? `sold ${usd(r.sold)}` : null, r.months ? `${r.months} mo` : null, p != null ? `profit ${usd(p)}` : null].filter(Boolean);
      L.push(`  • ${r.address || "Address not given"}: ${parts.join(", ")}`);
    }
  }
  L.push("");

  L.push("PROPERTY");
  L.push(`${propType || "[ ]"} · ${address || "[ ]"}${coe ? ` · COE ${coe}` : ""}`);
  const cond = FLIP_CONDITIONS.find((c) => c.value === f.condition);
  if (cond) L.push(`Condition: ${cond.label}${f.stalled ? " (construction started and stopped)" : ""}`);
  else if (f.stalled) L.push("Condition: construction started and stopped");
  if (f.desc.trim()) { L.push(""); L.push("PROJECT"); L.push(f.desc.trim()); }
  L.push("");

  // The scope of work, in the lender's terms: totals, the draws, the summary
  // questions. The line items themselves go as the budget attachment.
  const t = sowTotals(f.sow);
  const sw = f.sow;
  const summary = [
    sw.addSqft ? `Adding sq ft: ${sw.addSqft}${sw.addSqft === "Yes" && sw.sqft ? ` (${sw.sqft.toLocaleString("en-US")} sq ft)` : ""}` : null,
    sw.footprint ? `Footprint change: ${sw.footprint}` : null,
    sw.permits ? `Permits in place: ${sw.permits}` : null,
    sw.gc ? `Third-party GC: ${sw.gc}${sw.gc === "Yes" && sw.gcName ? ` (${sw.gcName})` : ""}` : null,
  ].filter(Boolean);
  if (t.count || summary.length) {
    L.push("SCOPE OF WORK");
    if (t.count) {
      L.push(`${t.count} line item${t.count === 1 ? "" : "s"}: ${usd(t.lines)} + ${t.contPct}% contingency ${usd(t.contingency)} = ${usd(t.total)}`);
      if (t.labor > 0 && t.material > 0) L.push(`Labor ${usd(t.labor)} · Materials ${usd(t.material)}`);
      for (const d of t.byDiv.filter((x) => x.total > 0)) L.push(`  • ${d.label}: ${usd(d.total)}`);
      const draws = flipSchedule({ sizing: s, flip: f });
      if (draws.length) L.push(`Draws: ${draws.map((d) => `${d.n}) ${d.label} ${usd(d.amount)}`).join(", ")}`);
    }
    for (const x of summary) L.push(x);
    L.push("");
  }

  const pts = f.brokerPts;
  if (pts != null || brokerFees > 0) {
    const ptsTxt = pts != null ? `${pts} point${pts === 1 ? "" : "s"}${s ? ` (${usd((s.loan * pts) / 100)})` : ""}` : null;
    L.push(`Broker comp: ${[ptsTxt, brokerFees > 0 ? `${usd(brokerFees)} in fees` : null].filter(Boolean).join(" + ")}`);
    L.push("");
  }
  L.push("Thank you,");
  if (!signoff) return L.join("\n");
  const sig = [lo.name, lo.nmls ? `NMLS #${lo.nmls}` : null, lo.company].filter(Boolean).join(" · ");
  if (sig) L.push(sig);
  return L.join("\n");
}

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const SANS = "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/**
 * The email as it goes out from the loan officer's mailbox: a plain business
 * email, not a designed card (one broker writing to lenders). A line in
 * capitals is a heading. One signature: the Ops signature when there is one,
 * otherwise name / NMLS / company lines.
 */
export function flipLenderEmailHtml({ message = "", signature = "", lo = {} }) {
  const body = String(message).replace(/\s+$/, "").split("\n").map((ln) => {
    if (ln.trim() === "") return '<div style="height:10px;line-height:10px;font-size:10px;">&nbsp;</div>';
    const t = ln.trim();
    const shown = messageLineHtml(esc(t));
    const heading = /^[A-Z0-9 &·/,'-]{4,}$/.test(t) && /[A-Z]{3}/.test(t);
    const indent = /^\s+•/.test(ln);
    return `<div style="${heading ? "font-weight:700;margin-top:4px;" : ""}${indent ? "padding-left:14px;" : ""}">${shown}</div>`;
  }).join("");
  const isHtml = /<[a-z][\s\S]*>/i.test(String(signature || ""));
  const lines = String(signature || "").trim()
    ? String(signature).trim().split("\n")
    : [lo.name, lo.nmls ? `NMLS #${lo.nmls}` : "", lo.company].filter(Boolean);
  const sig = isHtml ? signature
    : `<div style="font-family:${SANS};font-size:13px;line-height:1.6;color:#374151;">${lines.map((ln) => `<div>${esc(ln)}</div>`).join("")}</div>`;
  return `<div style="font-family:${SANS};font-size:14px;line-height:1.55;color:#111827;">${body}</div><div style="height:14px;line-height:14px;font-size:14px;">&nbsp;</div>${sig}`;
}

/** Subject line: the loan, the program and the city. */
export function flipLenderSubject({ flip, sizing, address }) {
  const f = normalizeFlip(flip);
  const parts = String(address || "").split(",").map((x) => x.trim()).filter(Boolean);
  const where = parts.length > 1 ? parts[1] : "";
  const loan = sizing ? `$${Math.round(sizing.loan).toLocaleString("en-US")} ` : "";
  return `${loan}Fix & Flip ${f.txn === "refi" ? "Refinance" : "Purchase"}${where ? ` in ${where}` : ""}: scenario for your terms`;
}
