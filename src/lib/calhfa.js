// CalHFA down payment assistance (Chris 2026-12-16).
//
// One engine for the Down Payment Assistance section: which CalHFA paths fit
// a California purchase, what each gives, what it does to the first loan's
// rate, the cash left to bring, and what is owed back later. Pure: no React,
// no fetch. Rules read from CalHFA's own documents on 2026-12-11 (summary with
// dates and links: .claude/mockups/dpa-calhfa/CALHFA-RULES.md):
//   MyHome handbook (rev. 2026-10-19), Conventional handbook (June 2026),
//   Government handbook (2025-05-05), matrices (2026), Bulletin 2026-10.
//
// - MyHome: 3% of the lesser of price or appraised value (3.5% with an FHA
//   first), deferred, simple interest at the posted rate (1.000% today), 2nd
//   lien. Down payment and/or closing costs.
// - ZIP: 2% or 3% of the CalPLUS first loan amount, 0%, deferred, 3rd lien.
//   Closing costs and prepaids only, never the down payment.
// - MyAccess: 2.5% of the CalPLUS Access first loan's total loan amount,
//   deferred, simple interest at the posted rate, 3rd lien. Down payment and/or
//   closing costs. MyHome is required with it.
// - None of it pays off debt or gives cash back. All of it is due in full on a
//   sale, transfer, payoff or refinance of the first loan.
// - The help is paid for through a higher rate on the first loan: that trade
//   is the point of the section. Rates come from CalHFA's rate page
//   (parseCalhfaRates, read by api/calhfa-rates.js). Never a remembered rate.
//
// - VA (Chris 2026-12-16, Government handbook 2025-05-05 and its matrix):
//   CalHFA VA, 100% LTV / 105% CLTV, MyHome 3% only (ZIP and MyAccess ride on
//   CalPLUS Conventional / FHA firsts). Score 640, DTI 45% (50% at 700), DU or
//   LPA only, no manufactured homes, loan no more than the FHFA high-cost
//   limit (excluding the financed funding fee). Lender fees: 3% or $3,000, or
//   VA's own maximum fee requirements.
//
// Not built: USDA firsts, Dream For All (closed: vouchers by drawing),
// UC Shared Appreciation, the high balance fee, sales of manufactured homes.

import { CALHFA_INCOME_LIMITS } from "../data/calhfaIncomeLimits.js";

export const CALHFA_RULES = {
  read: "2026-12-11",
  conv: { ltv: 0.97, highBalLtv: 0.95, myHomePct: 0.03, minScore: 680, minScoreLi: 660 },
  fha: { ltv: 0.965, myHomePct: 0.035, minScore: 640, ufmip: 0.0175 },
  va: { ltv: 1, myHomePct: 0.03, minScore: 640 },
  dti: { base: 45, high: 50, highScore: 700 },
  zipPcts: [0.02, 0.03],
  accessPct: 0.025,
  // Lender fees, CalHFA's cap: the greater of 3% of the loan or $3,000.
  feeCapPct: 0.03, feeCapMin: 3000,
  maxCltv: 1.05,
  fees: { myHome: 250, zip: 50, access: 250 },
};

// The first loans each path rides on, by the names on CalHFA's rate page.
// `li` is the low-income (at or under 80% of area median) column, where the
// page has one.
export const DPA_PATHS = {
  Conventional: [
    { key: "none", name: "No help", first: "CalHFA Conventional (No CalHFA DPA)", myHome: false, extra: null },
    { key: "mh", name: "MyHome", first: "CalHFA Conventional (with CalHFA DPA)", myHome: true, extra: null },
    { key: "acc", name: "MyHome + MyAccess", first: "CalPLUS Access Conventional", myHome: true, extra: { kind: "access", pct: 0.025 } },
    { key: "z2", name: "MyHome + ZIP 2%", first: "CalPLUS Conventional with 2% Zero Interest Program", myHome: true, extra: { kind: "zip", pct: 0.02 } },
    { key: "z3", name: "MyHome + ZIP 3%", first: "CalPLUS Conventional with 3% Zero Interest Program", myHome: true, extra: { kind: "zip", pct: 0.03 } },
  ],
  FHA: [
    { key: "none", name: "No help", first: "CalHFA FHA", myHome: false, extra: null },
    { key: "mh", name: "MyHome", first: "CalHFA FHA", myHome: true, extra: null },
    { key: "acc", name: "MyHome + MyAccess", first: "CalPLUS Access FHA", myHome: true, extra: { kind: "access", pct: 0.025 } },
    { key: "z2", name: "MyHome + ZIP 2%", first: "CalPLUS FHA with 2% Zero Interest Program", myHome: true, extra: { kind: "zip", pct: 0.02 } },
    { key: "z3", name: "MyHome + ZIP 3%", first: "CalPLUS FHA with 3% Zero Interest Program", myHome: true, extra: { kind: "zip", pct: 0.03 } },
  ],
  VA: [
    { key: "none", name: "No help", first: "CalHFA VA", myHome: false, extra: null },
    { key: "mh", name: "MyHome", first: "CalHFA VA", myHome: true, extra: null },
  ],
};
export const DPA_LOAN_TYPES = ["Conventional", "FHA", "VA"];
export const dpaKind = (loanType) => (DPA_LOAN_TYPES.includes(loanType) ? loanType : "Conventional");
export const myHomePctFor = (loanType) => CALHFA_RULES[loanType === "FHA" ? "fha" : loanType === "VA" ? "va" : "conv"].myHomePct;
export const DPA_KEYS = ["none", "mh", "acc", "z2", "z3"];

// ── CalHFA as a loan type (Chris 2026-12-16) ────────────────────────────
// "CalHFA Conventional / FHA / VA" in the Loan Type menu. The scenario's
// loanType stays the first loan's own type (its mortgage insurance, limits and
// funding fee are that loan's); `dpa.applied` names the CalHFA option, "none"
// being a CalHFA first loan with no help. Null is an ordinary loan.
const CALHFA_PREFIX = "CalHFA ";
export const calhfaTypeName = (loanType) => CALHFA_PREFIX + dpaKind(loanType);
// "CalHFA FHA" -> "FHA"; null for an ordinary loan type.
export const calhfaBaseType = (name) => {
  const t = String(name || "");
  const base = t.startsWith(CALHFA_PREFIX) ? t.slice(CALHFA_PREFIX.length) : "";
  return DPA_LOAN_TYPES.includes(base) ? base : null;
};
// The option in use on this scenario, or null when it isn't a CalHFA loan. An
// option the first loan doesn't have (ZIP on VA) reads as MyHome.
export function calhfaOption({ dpa, loanType, isRefi, state }) {
  if (!dpa?.on || !dpa.applied || isRefi || state !== "California" || !DPA_LOAN_TYPES.includes(loanType)) return null;
  return DPA_PATHS[loanType].some((p) => p.key === dpa.applied) ? dpa.applied : "mh";
}
// What to call the loan on screen: the CalHFA name, or the plain loan type.
export const loanTypeLabel = (s) => (calhfaOption(s) ? calhfaTypeName(s.loanType) : s.loanType);
// CalHFA's posted rate for one option, or null (not loaded, or N/A that day).
export function calhfaRateFor(rates, loanType, key, li = false) {
  const path = DPA_PATHS[dpaKind(loanType)].find((p) => p.key === key);
  const row = path && rates?.ok !== false ? rates?.rates?.[path.first] : null;
  return row ? (li && row.li != null ? row.li : row.std) : null;
}
// The least a CalHFA first loan needs down, in percent. Conventional is 97% of
// the price up to the conforming limit and 95% above it (high balance).
export function calhfaMinDown(loanType, price, confLimit) {
  if (loanType === "VA") return 0;
  if (loanType === "FHA") return 3.5;
  return confLimit > 0 && num(price) * CALHFA_RULES.conv.ltv > confLimit ? round2((1 - CALHFA_RULES.conv.highBalLtv) * 100) : 3;
}
export const calhfaMinScore = (loanType, li) => (loanType === "FHA" ? CALHFA_RULES.fha.minScore : loanType === "VA" ? CALHFA_RULES.va.minScore : li ? CALHFA_RULES.conv.minScoreLi : CALHFA_RULES.conv.minScore);
export const calhfaMaxDti = (score) => (num(score) >= CALHFA_RULES.dti.highScore ? CALHFA_RULES.dti.high : CALHFA_RULES.dti.base);

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = (n) => Math.round(n * 100) / 100;

// ── The rate page ───────────────────────────────────────────────────────
// CalHFA's page (https://www.calhfa.ca.gov/apps/rates/) is plain HTML: each
// program's name, its High Balance fee lines, then one rate (or two: standard
// and low income). Returns null when the page does not look like that, so a
// changed layout reads "rates not available", never a wrong rate.
const RATE_RE = /^(\d{1,2}\.\d{2,3})%$|^N\/A$/;
export function parseCalhfaRates(html) {
  if (typeof html !== "string" || !html) return null;
  const lines = html
    .replace(/<!--[\s\S]*?-->/g, "").replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<(div|tr|td|br|p|li|h\d|span)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ")
    .split("\n").map((x) => x.trim()).filter(Boolean);
  const eff = lines.findIndex((x) => /effective as of/i.test(x));
  const asOf = eff >= 0 ? (lines[eff].replace(/.*effective as of/i, "").trim() || lines[eff + 1] || "") : "";
  const rates = {};
  const names = new Set([...DPA_PATHS.Conventional, ...DPA_PATHS.FHA, ...DPA_PATHS.VA].map((p) => p.first));
  const subs = ["MyHome Assistance Program", "MyAccess Assistance Program"];
  for (let i = 0; i < lines.length; i++) {
    const name = lines[i];
    if (!names.has(name) && !subs.includes(name)) continue;
    const vals = [];
    for (let j = i + 1; j < lines.length && vals.length < 2; j++) {
      const l = lines[j];
      if (/^High Balance/i.test(l)) continue;
      const m = l.match(RATE_RE);
      if (!m) break;
      vals.push(m[1] ? Number(m[1]) : null);
    }
    if (!vals.length || name in rates) continue;
    rates[name] = { std: vals[0], li: vals.length > 1 ? vals[1] : null };
  }
  // Sanity: the core conventional row and MyHome must be there and plausible.
  const core = rates["CalHFA Conventional (No CalHFA DPA)"]?.std;
  const mh = rates["MyHome Assistance Program"]?.std;
  if (!(core > 2 && core < 15) || !(mh >= 0 && mh < 10)) return null;
  return { asOf, rates };
}

// ── Eligibility ─────────────────────────────────────────────────────────
export function calhfaIncomeLimit(county) {
  const k = String(county || "").replace(/\s+county$/i, "").trim().toLowerCase();
  if (!k) return null;
  const hit = Object.entries(CALHFA_INCOME_LIMITS).find(([c]) => c.toLowerCase() === k);
  return hit ? hit[1][0] : null;
}

// Each check: { key, label, ok: true | false | null (needs an answer), value }.
// loanLimit: the county's one-unit FHFA limit with high balance (VA: CalHFA's
// cap on the base loan). vaDownNeeded: what part-used entitlement asks for at
// $0 down (lib/vaEntitlement.js), null when it cannot be worked out.
export function calhfaChecks({ state, county, purpose, firstTime, loanType, propType, incomeAnnual, liLimit, score, dti, price, loanLimit, vaDownNeeded }) {
  const limit = calhfaIncomeLimit(county);
  const li = liLimit > 0 && incomeAnnual > 0 && incomeAnnual <= liLimit;
  const minScore = calhfaMinScore(loanType, li);
  const maxDti = calhfaMaxDti(score);
  // One unit; an ADU is allowed (CalHFA handbooks).
  const oneUnit = !/^\d-Unit$/.test(String(propType || ""));
  const va = loanType === "VA";
  const base = va ? num(price) * CALHFA_RULES.va.ltv : 0;
  const fmtD = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
  const vaRows = !va ? [] : [
    { key: "limit", label: "VA loan limit", ok: !(loanLimit > 0) || !(base > 0) ? null : base <= loanLimit, value: !(loanLimit > 0) ? "county not set" : base > 0 ? `${fmtD(base)} of ${fmtD(loanLimit)}` : "add a price", limit: loanLimit },
    ...(vaDownNeeded > 0 ? [{ key: "ent", label: "Entitlement", ok: false, value: `needs ${fmtD(vaDownNeeded)} down` }] : []),
  ];
  return [
    { key: "ca", label: "California home", ok: state === "California" },
    { key: "use", label: "Purchase, lives in it", ok: purpose === "Purchase Primary" },
    { key: "fthb", label: "First-time buyer", ok: firstTime === true ? true : firstTime === false ? false : null, value: firstTime === true ? "Yes" : firstTime === false ? "No" : "Not answered" },
    { key: "loan", label: "Loan type", ok: DPA_LOAN_TYPES.includes(loanType), value: loanType },
    { key: "unit", label: "One unit", ok: oneUnit, value: propType },
    ...vaRows,
    { key: "income", label: "Income", ok: limit == null || !(incomeAnnual > 0) ? null : incomeAnnual <= limit, value: limit == null ? "county not set" : incomeAnnual > 0 ? `$${Math.round(incomeAnnual).toLocaleString("en-US")} of $${limit.toLocaleString("en-US")}` : "add income", limit },
    { key: "score", label: "Score", ok: num(score) > 0 ? num(score) >= minScore : null, value: num(score) > 0 ? `${score} (${minScore} needed)` : "add a score", min: minScore },
    { key: "dti", label: "DTI", ok: num(dti) > 0 ? num(dti) <= maxDti : null, value: num(dti) > 0 ? `${round2(num(dti)).toFixed(1)}% of ${maxDti}%` : "add income and debts", max: maxDti },
  ].map((c) => ({ ...c, li }));
}

// ── The paths ───────────────────────────────────────────────────────────
// otherCosts: closing costs and prepaids WITHOUT the loan officer's comp (the
// comp is worked out on each path's own first loan). compPct (percent of the
// loan) wins over compAmt (dollars). credits: seller, realtor and other
// credits already counted toward closing.
// vaFfRate: the VA funding fee as a fraction (0.0215 first use at $0 down; 0
// when exempt), financed on top of the base loan.
export function firstLoanFor(loanType, price, vaFfRate = 0, confLimit = 0) {
  const p = num(price);
  if (loanType === "VA") { const base = round2(p * CALHFA_RULES.va.ltv); return { base, loan: round2(base * (1 + num(vaFfRate))) }; }
  if (loanType === "FHA") { const base = round2(p * CALHFA_RULES.fha.ltv); return { base, loan: round2(base * (1 + CALHFA_RULES.fha.ufmip)) }; }
  const base = round2(p * (1 - calhfaMinDown("Conventional", p, confLimit) / 100));
  return { base, loan: base };
}

export function pmt(loan, ratePct, months = 360) {
  const i = num(ratePct) / 1200;
  if (!(loan > 0) || !(months > 0)) return 0;
  return i ? loan * i / (1 - (1 + i) ** -months) : loan / months;
}

export function dpaPaths({ loanType, price, otherCosts, compPct, compAmt, credits = 0, rates, li = false, loanActual, downActual, vaFfRate = 0, confLimit = 0, prepaidInt = 0, prepaidRate = 0 }) {
  const kind = dpaKind(loanType);
  const p = num(price);
  if (!(p > 0)) return [];
  // loanActual / downActual: the Blueprint's own loan and down payment, once
  // a path is applied (the live engine's credit). Otherwise CalHFA's maximum.
  const fl = firstLoanFor(kind, p, vaFfRate, confLimit);
  const loan = loanActual > 0 ? round2(loanActual) : fl.loan;
  const base = loanActual > 0 ? round2(kind === "VA" ? loanActual / (1 + num(vaFfRate)) : kind === "FHA" ? loanActual / (1 + CALHFA_RULES.fha.ufmip) : loanActual) : fl.base;
  const down = downActual != null && downActual >= 0 ? round2(downActual) : round2(p - fl.base);
  const comp = compPct != null && compPct !== "" ? round2(loan * num(compPct) / 100) : num(compAmt);
  const mhPct = myHomePctFor(kind);
  const subRate = (n) => rates?.rates?.[n]?.std;
  const mhRate = subRate("MyHome Assistance Program");
  const accRate = subRate("MyAccess Assistance Program");
  return DPA_PATHS[kind].map((path) => {
    const row = rates?.rates?.[path.first];
    const useLi = li && row?.li != null;
    const rate = row ? (useLi ? row.li : row.std) : null;
    // otherCosts holds the prepaid interest at the rate in use; each option
    // prepays at its own, so cash to close is what the option will really show.
    const costs = num(otherCosts) + comp + (rate != null && num(prepaidRate) > 0 ? num(prepaidInt) * (rate / num(prepaidRate) - 1) : 0);
    const need = Math.max(0, down + costs - num(credits));
    const mhAmt = path.myHome ? round2(p * mhPct) : 0;
    // MyHome goes to the down payment first, then closing costs.
    const mhUsed = Math.min(mhAmt, need);
    let left = need - mhUsed;
    let xAmt = 0, xUsed = 0;
    if (path.extra) {
      xAmt = round2(loan * path.extra.pct);
      // ZIP pays closing costs and prepaids only; MyAccess anything left.
      const room = path.extra.kind === "zip" ? Math.max(0, Math.min(left, costs - num(credits) - Math.max(0, mhUsed - down))) : left;
      xUsed = Math.min(xAmt, room);
      left -= xUsed;
    }
    const payment = rate != null ? pmt(loan, rate) : null;
    return {
      key: path.key, name: path.name, first: path.first, kind, extra: path.extra,
      rate, li: useLi, available: rate != null, payment,
      loan, base, price: p, down, comp, costs, credits: num(credits),
      myHome: { amount: mhAmt, used: mhUsed, rate: mhRate ?? null },
      extraLoan: path.extra ? { kind: path.extra.kind, pct: path.extra.pct, amount: xAmt, used: xUsed, unused: xAmt - xUsed, rate: path.extra.kind === "zip" ? 0 : (accRate ?? null) } : null,
      help: mhUsed + xUsed,
      cash: Math.max(0, left),
      // VA: CalHFA's limits leave out the financed funding fee.
      cltv: ((kind === "VA" ? base : loan) + mhAmt + xAmt) / p,
    };
  });
}

// What is owed back after `years` (simple interest, deferred). A loan whose
// posted rate is not known yet owes null, never principal at a guessed 0%.
export function dpaOwedAt(path, years) {
  const y = Math.max(0, num(years));
  const owe = (used, rate) => (!(used > 0) ? 0 : rate == null ? null : used * (1 + num(rate) / 100 * y));
  const mh = owe(path.myHome.used, path.myHome.rate);
  const x = path.extraLoan ? owe(path.extraLoan.used, path.extraLoan.rate) : 0;
  return { myHome: mh, extra: x, total: mh == null || x == null ? null : mh + x };
}

// The loan officer's comp against CalHFA's cap on lender fees.
export function calhfaFeeCap(loan, comp) {
  const cap = Math.max(num(loan) * CALHFA_RULES.feeCapPct, CALHFA_RULES.feeCapMin);
  return { cap, comp: num(comp), left: cap - num(comp), over: num(comp) > cap };
}

// The applied path, as a credit toward closing (the live engine adds it to
// the credits). Help depends only on price, the loan and the costs, never on
// the rate, so cash to close is right before rates load.
export function dpaCredit(dpa, input) {
  if (!dpa?.on || !dpa.applied || dpa.applied === "none") return null;
  const path = dpaPaths({ ...input, rates: null }).find((p) => p.key === dpa.applied);
  if (!path) return null;
  return { key: path.key, name: path.name, myHome: path.myHome.used, extra: path.extraLoan?.used || 0, extraKind: path.extraLoan?.kind || null, total: path.help };
}

export function normalizeDpa(d) {
  const o = d && typeof d === "object" ? d : {};
  return {
    on: !!o.on,
    pick: DPA_KEYS.includes(o.pick) ? o.pick : null,
    applied: DPA_KEYS.includes(o.applied) ? o.applied : null,
    years: Number.isFinite(Number(o.years)) && Number(o.years) >= 1 && Number(o.years) <= 30 ? Math.round(Number(o.years)) : 7,
  };
}
