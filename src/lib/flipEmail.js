// The Flip Deal tab's "Email to lenders" (Kim Silverman's intake form,
// 2026-12-04): the scenario as plain text a loan officer pastes into an
// email to the lenders they shop it with. Built only from the scenario; it
// never names the client. A blank figure prints as "[ ]" so a missing number
// is obvious before it goes out, the way Kim's form does it.

import { normalizeFlip, trackProfit } from "./flip.js";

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
 */
export function flipLenderEmail({ flip, sizing, price, rate, creditScore, propType, address, coe, brokerFees, lo = {} }) {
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
  if (f.desc.trim()) { L.push(""); L.push("PROJECT"); L.push(f.desc.trim()); }
  L.push("");

  const pts = f.brokerPts;
  if (pts != null || brokerFees > 0) {
    const ptsTxt = pts != null ? `${pts} point${pts === 1 ? "" : "s"}${s ? ` (${usd((s.loan * pts) / 100)})` : ""}` : null;
    L.push(`Broker comp: ${[ptsTxt, brokerFees > 0 ? `${usd(brokerFees)} in fees` : null].filter(Boolean).join(" + ")}`);
    L.push("");
  }
  L.push("Thank you,");
  const sig = [lo.name, lo.nmls ? `NMLS #${lo.nmls}` : null, lo.company].filter(Boolean).join(" · ");
  if (sig) L.push(sig);
  return L.join("\n");
}
