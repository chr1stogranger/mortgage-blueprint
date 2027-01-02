// Buy first, sell after closing, then put the sale proceeds on the new loan.
//
// The old Workspace tab's "Buy → Sell → Refi" layout, on the real engine
// (Chris 2026-12-04). Seller Net asks when the old home sells; when the answer
// is "after closing" the proceeds no longer count toward cash to close (they
// are not there yet) and this file works out what the new loan looks like once
// they arrive: a refinance at today's rate, or a recast of the loan they have.
//
// Views, not copies: every input is a figure the Blueprint already calculates
// (loan, rate, payment, taxes, insurance, mortgage insurance, Seller Net's net
// after tax). The only stored inputs are the scenario's `saleAfter`.
//
// Nothing here is a made-up default: months to the sale, the refinance costs
// and the recast fee stay blank until someone types them, and a blank cost
// is shown as "not entered", never as $0.

import { reoExtra, reoTypedMortgage } from "./reoDti.js";

const num = (v) => Number(v) || 0;

// What is stored on the scenario as `saleAfter`:
//   when: "before" by default; "before" closing (proceeds are down payment) | "after" closing
//   months: null by default; months after closing the old home sells
//   mode: "all" by default; "all" | "hold" (keep some back) | "extra" (add savings)
//   amount: 0 by default; dollars held back or added
//   rate: null by default; refinance rate typed in; null follows today's rate
//   costs: null by default; refinance closing costs, rolled into the new loan
//   recastFee: null by default; the servicer's recast fee

const optNum = (v, max) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : null;
};

export function normalizeSaleAfter(v) {
  const s = v && typeof v === "object" ? v : {};
  return {
    when: s.when === "after" ? "after" : "before",
    months: Math.round(optNum(s.months, 120) || 0) || null,
    mode: s.mode === "hold" || s.mode === "extra" ? s.mode : "all",
    amount: Math.max(0, Math.round(num(s.amount))),
    rate: optNum(s.rate, 25) || null,
    costs: optNum(s.costs, 1e7) || null,       // 0 is "not entered", never a free refinance
    recastFee: optNum(s.recastFee, 1e6) || null,
  };
}

/** A servicer will recast a conventional or jumbo loan. FHA, VA and USDA loans cannot be recast. */
export const recastAllowed = (loanType) => loanType === "Conventional" || loanType === "Jumbo";

/** Loan types the after-sale view covers: an ordinary amortizing purchase loan. */
export const saleAfterApplies = (loanType) => ["Conventional", "Jumbo", "FHA", "VA", "USDA", "Non-QM"].includes(loanType);

/**
 * What the old home costs each month until it sells: its liens (the linked
 * debts, or the row's own payment) plus the taxes, insurance and HOA the
 * payment leaves out. null when no REO row is linked: never a guess.
 */
export function oldHomePayment(reo, debts = []) {
  if (!reo) return null;
  const gone = (d) => d.payoff === "Yes - at Escrow" || d.payoff === "Yes - POC" || d.payoff === "Omit";
  const linked = (debts || []).filter((d) => d.linkedReoId === String(reo.id) && (d.type === "Mortgage" || d.type === "HELOC") && !gone(d));
  const liens = linked.length > 0 ? linked.reduce((t, d) => t + num(d.monthly), 0) + reoTypedMortgage(reo, debts).payment : num(reo.payment);
  const extra = reoExtra(reo, debts);
  return liens + extra > 0 ? liens + extra : null;
}

const payment = (loan, rate, months) => {
  if (loan <= 0 || months <= 0) return 0;
  const r = rate / 1200;
  return r === 0 ? loan / months : (loan * r) / (1 - Math.pow(1 + r, -months));
};

/** Where the proceeds go: to the loan, kept, or topped up from savings. */
export function allocateProceeds({ net, mode, amount }) {
  const n = Math.max(0, num(net)), a = Math.max(0, num(amount));
  if (mode === "hold") { const keep = Math.min(a, n); return { apply: n - keep, keep, extra: 0 }; }
  if (mode === "extra") return { apply: n + a, keep: 0, extra: a };
  return { apply: n, keep: 0, extra: 0 };
}

/**
 * @param {object} p
 *   loan, rate, termYears, pi        the purchase loan as the engine has it
 *   other                            taxes + insurance + HOA each month
 *   mi, loanType, value              mortgage insurance today, and the price
 *   net                              Seller Net's net after tax
 *   oldPayment                       the old home's payment until it sells (null when unknown)
 *   marketRate                       today's published rate for this loan, or null
 *   saleAfter                        the scenario's stored inputs
 * @returns null when there is nothing to show
 */
export function afterSale(p) {
  const s = normalizeSaleAfter(p.saleAfter);
  const loan = num(p.loan), rate = num(p.rate), term = Math.round(num(p.termYears) * 12);
  const net = num(p.net), value = num(p.value);
  if (s.when !== "after" || loan <= 0 || term <= 0 || net <= 0) return null;

  const pi0 = num(p.pi) > 0 ? num(p.pi) : payment(loan, rate, term);
  const other = num(p.other), mi0 = num(p.mi), old = p.oldPayment == null ? null : num(p.oldPayment);
  const months = Math.min(s.months || 0, term - 1);

  // The balance in the month of the sale. An interest-only payment leaves it where it started.
  let balance = loan;
  for (let i = 0; i < months; i++) balance -= Math.max(0, pi0 - (balance * rate) / 1200);

  const { apply, keep, extra } = allocateProceeds({ net, mode: s.mode, amount: s.amount });
  const paidOff = apply >= balance;
  const leftover = paidOff ? apply - balance : 0;
  const ltvOf = (l) => (value > 0 ? l / value : 0);
  const conventional = p.loanType === "Conventional";

  const column = (o) => ({ ...o, home: o.pi + o.mi + other, total: o.pi + o.mi + other, ltv: ltvOf(o.loan) });
  const closing = column({ loan, rate, pi: pi0, mi: mi0 });
  closing.total = closing.home + (old || 0);
  closing.old = old;

  // Refinance: what is left of the balance plus the costs, on a new loan of the same length.
  const refiRate = s.rate || num(p.marketRate) || rate;
  const refiLoan = paidOff ? 0 : balance - apply + (s.costs || 0);
  const refi = column({
    loan: refiLoan, rate: refiRate, pi: payment(refiLoan, refiRate, term),
    mi: paidOff || (conventional && ltvOf(refiLoan) <= 0.8) ? 0 : (mi0 * refiLoan) / loan,
  });
  refi.rateFrom = s.rate ? "typed" : num(p.marketRate) ? "market" : "same";
  refi.cost = s.costs; // null = not entered
  refi.termMonths = term;

  // Recast: the same loan, rate and payoff date, re-amortized over what is left of the term.
  let recast = null;
  if (recastAllowed(p.loanType)) {
    const rLoan = paidOff ? 0 : balance - apply;
    recast = column({
      loan: rLoan, rate, pi: payment(rLoan, rate, term - months),
      mi: paidOff || ltvOf(rLoan) <= 0.8 ? 0 : mi0,
    });
    recast.cost = s.recastFee;
    recast.termMonths = term - months;
  }

  // Which "after" is the lower payment, and how long the dearer one takes to pay for itself.
  let better = "refi", gap = 0, breakeven = null;
  if (recast && !paidOff) {
    gap = recast.total - refi.total; // > 0: the refinance is lower
    better = gap >= 0 ? "refi" : "recast";
    const costGap = (refi.cost || 0) - (recast.cost || 0);
    if (gap > 0.5 && refi.cost != null && costGap > 0) breakeven = Math.ceil(costGap / gap);
  }

  return {
    months, monthsSet: s.months != null, balance, net, apply, keep, extra, paidOff, leftover,
    mode: s.mode, other, closing, refi, recast, better, gap: Math.abs(gap), breakeven,
    miDrops: mi0 > 0 && !paidOff && refi.mi === 0,
  };
}

/**
 * "The short version" for the after-sale card, as Compare's sentence parts:
 * { t: text, b: bold, c: theme color key }.
 */
export function afterSaleSentence(v, fmt) {
  if (!v) return [];
  const T = (t) => ({ t }), B = (t) => ({ t, b: true }), G = (t) => ({ t, c: "green" });
  if (v.paidOff) {
    return [T("Selling the old home pays the new loan off"), ...(v.leftover > 0 ? [T(", with "), G(fmt(v.leftover)), T(" left over")] : []),
      T(`. The payment drops to taxes${v.other > 0 ? " and insurance, " + fmt(v.other) + " a month" : " and insurance"}.`)];
  }
  const best = v.better === "recast" && v.recast ? v.recast : v.refi;
  const out = [T("Selling the old home puts "), B(fmt(v.apply)), T(" on the new loan")];
  if (v.keep > 0) out.push(T(" and leaves "), B(fmt(v.keep)), T(" in the bank"));
  out.push(T(". The monthly total goes from "), T(fmt(v.closing.total)), T(v.closing.old ? " with both homes to " : " to "), G(fmt(best.total)), T("."));
  if (v.recast) {
    const rate = `${v.refi.rate.toFixed(3).replace(/0$/, "")}%`;
    if (v.better === "refi" && v.gap >= 1) {
      out.push(T(` Refinancing at ${rate} is `), G(`${fmt(v.gap)} a month lower`), T(" than a recast"));
      if (v.breakeven) out.push(T(` and costs ${fmt((v.refi.cost || 0) - (v.recast.cost || 0))} more: even in ${v.breakeven} months`));
      out.push(T(". It also restarts the loan's full term."));
    } else if (v.better === "recast" && v.gap >= 1) {
      out.push(T(" A recast is "), G(`${fmt(v.gap)} a month lower`), T(` than refinancing at ${rate} and keeps the payoff date.`));
    }
  }
  return out;
}
