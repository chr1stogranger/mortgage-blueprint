// Reserves required (Chris 2026-12-06): the loan officer sets it from what
// the AUS says. DU / LP state reserves as a dollar figure in the findings,
// and some Jumbo programs add months for every other financed home. Until the
// loan officer sets something, the program default stands (Jumbo 12 months,
// DSCR 6, a purchase 3, a refinance none).
//
// Stored on the scenario as `reserveReq` (normalizeReserveReq):
//   mode     "default" | "months" | "aus"
//   months   months of this loan's payment (mode "months")
//   perHome  months more for each other financed home, of that home's own
//            payment (mode "months"; blank = none)
//   amount   the dollar figure from the findings (mode "aus")
//   source   "DU" | "LP" | "Lender" | "" (who said so; mode "aus")

import { isSubjectReo } from "./subjectLiens.js";
import { reoExtra, reoTypedHeloc, reoTypedMortgage } from "./reoDti.js";

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const optNum = (v, max) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(n, max);
};

export const RESERVE_SOURCES = ["DU", "LP", "Lender"];

export function normalizeReserveReq(v) {
  const s = v && typeof v === "object" ? v : {};
  const mode = s.mode === "months" || s.mode === "aus" ? s.mode : "default";
  return {
    mode,
    months: optNum(s.months, 60),
    perHome: optNum(s.perHome, 60),
    amount: optNum(s.amount, 1e8),
    source: RESERVE_SOURCES.includes(s.source) ? s.source : "",
  };
}

// Same rule as lib/reoDti.js: a lien paid at escrow or omitted is gone.
const paidOff = (d) => d.payoff === "Yes - at Escrow" || d.payoff === "Yes - POC" || d.payoff === "Omit";

/**
 * The other homes that still carry a loan after closing, each with its own
 * monthly payment (liens, plus the taxes, insurance and HOA the payment leaves
 * out). A home with no lien is not financed. `skipId` is a home sold before
 * closing: it is gone by then.
 */
export function otherFinancedHomes(reos = [], debts = [], skipId = null) {
  const all = debts || [];
  const out = [];
  (reos || []).forEach((r) => {
    if (!r || isSubjectReo(r)) return;
    if (skipId != null && String(r.id) === String(skipId)) return;
    const linked = all.filter((d) => d.linkedReoId === String(r.id) && (d.type === "Mortgage" || d.type === "HELOC"));
    const liens = linked.filter((d) => !paidOff(d));
    // Liens on the debt list decide it: all paid off at closing = not financed.
    const heloc = reoTypedHeloc(r, all);
    const own = reoTypedMortgage(r, all);
    const typedHeloc = heloc.payment > 0 || heloc.balance > 0;
    const typedLien = typedHeloc || own.payment > 0 || own.balance > 0;
    if (linked.length > 0 && liens.length === 0 && !typedLien) return;
    const lienPmt = liens.reduce((s, d) => s + num(d.monthly), 0) + own.payment;
    if (liens.length === 0 && !typedLien) return;
    const extra = reoExtra(r, all);
    out.push({ id: r.id, name: r.address || r.name || "Property", payment: lienPmt + extra });
  });
  return out;
}

/**
 * What the reserves requirement comes to.
 * defaultMonths: the program's months; payment: this loan's monthly payment.
 * Returns { req, months, perHome, homes, homesPayment, mode, source, defaultMonths, defaultReq }.
 */
export function reservesRequired({ setting, defaultMonths = 0, payment = 0, homes = [] }) {
  const s = normalizeReserveReq(setting);
  const pmt = Math.max(0, num(payment));
  const defaultReq = pmt * defaultMonths;
  const homesPayment = homes.reduce((t, h) => t + num(h.payment), 0);
  const base = { homes, homesPayment, defaultMonths, defaultReq, source: "" };
  if (s.mode === "aus" && s.amount != null) {
    const months = pmt > 0 ? Math.round((s.amount / pmt) * 10) / 10 : 0;
    return { ...base, mode: "aus", req: s.amount, months, perHome: 0, source: s.source };
  }
  if (s.mode === "months" && (s.months != null || s.perHome != null)) {
    const months = s.months != null ? s.months : defaultMonths;
    const perHome = s.perHome || 0;
    return { ...base, mode: "months", req: pmt * months + perHome * homesPayment, months, perHome };
  }
  return { ...base, mode: "default", req: defaultReq, months: defaultMonths, perHome: 0 };
}

/** The row label, e.g. "Reserves Required (6 mo + 6 per home)". */
export function reservesLabel(r) {
  if (!r) return "Reserves Required";
  if (r.mode === "aus") return `Reserves Required (${r.source || "AUS"})`;
  const m = `${fmtMo(r.months)} mo`;
  return r.perHome > 0 && r.homes.length > 0
    ? `Reserves Required (${m} + ${fmtMo(r.perHome)} per home)`
    : `Reserves Required (${m})`;
}

const fmtMo = (n) => (Math.round(num(n) * 10) / 10).toString();
