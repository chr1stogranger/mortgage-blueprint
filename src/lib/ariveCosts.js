// src/lib/ariveCosts.js — what an Arive import does with the cost figures on
// the file (`loan.costs` from Ops; Chris 2027-01-01).
//
// Two kinds, treated differently:
//  · Facts about the file (tax, insurance, HOA, seller credit, earnest money)
//    come over with the import.
//  · Fees the loan officer has a default for (points, credit report) never
//    replace it unless they tick "Use the fees from Arive".
//
// Arive has no itemized fee sheet, so those two are all the fees there are.
// Its broker fee was blank on all 24 files read, so it is not used. A blank or
// zero never reaches here (Ops leaves it out), and nothing here is ever the comp.
import { monthlyFields } from "./settlement.js";
import { feeOnLoan } from "./feeDefaults.js";

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const PRIMARY = ["Purchase Primary", "Refi Rate/Term", "Refi Cash-Out"];

/**
 * The facts, as scenario fields and as a list to show.
 * `state` is the scenario being created (blank page, fee sheet, Arive's loan).
 * With no street address yet, Arive's tax and insurance are a guess made for a
 * pre-approval: taking them would hold one tax rate while the client shops
 * from city to city, so the Blueprint keeps working both out itself.
 */
export function ariveFacts(costs, state = {}) {
  const c = costs || {};
  const refi = state.isRefi === true;
  const fields = {}, list = [];
  const home = refi || state.propertyTBD === false;
  const monthly = [
    home && n(c.tax_monthly) > 0 && { key: "tax", label: "Property tax", amount: n(c.tax_monthly) },
    home && n(c.insurance_monthly) > 0 && { key: "ins", label: "Insurance", amount: n(c.insurance_monthly) },
    n(c.hoa_monthly) > 0 && { key: "hoa", label: "HOA", amount: n(c.hoa_monthly) },
  ].filter(Boolean).map((m) => ({ ...m, use: true }));
  const exemption = PRIMARY.includes(state.loanPurpose) ? 7000 : 0;
  monthly.forEach((m) => {
    const f = monthlyFields({ type: refi ? "refi" : "purchase", monthly: [m] }, state, { exemption });
    if (!Object.keys(f).length) return;
    Object.assign(fields, f);
    list.push({ key: m.key, label: m.label, amount: m.amount, per: "/mo" });
  });
  if (!refi && n(c.seller_credit) > 0) {
    Object.assign(fields, { sellerCredit: n(c.seller_credit), sellerCreditPct: null });
    list.push({ key: "seller", label: "Seller credit", amount: n(c.seller_credit), per: "" });
  }
  // The amount only: Arive does not say whether the deposit has been paid.
  if (!refi && n(c.earnest_money) > 0) {
    Object.assign(fields, { emdFlat: n(c.earnest_money), emdLocked: false });
    list.push({ key: "emd", label: "Earnest money", amount: n(c.earnest_money), per: "" });
  }
  return { fields, list };
}

/**
 * The fees Arive has an amount for, beside the scenario's own. Only the ones
 * that differ: with none, there is nothing to ask. `loan` is what a percent is of.
 */
export function ariveFees(costs, state = {}, loan = 0) {
  const c = costs || {};
  const hidden = Array.isArray(state.hiddenFees) ? state.hiddenFees : [];
  const rows = [];
  if (n(c.discount_points) > 0) {
    const mine = hidden.includes("discountAmt") ? 0 : feeOnLoan(state.discountAmt == null ? n(state.discountPts) : null, state.discountAmt, loan);
    const pct = n(c.discount_points);
    rows.push({
      key: "points", label: "Discount points", mine, arive: feeOnLoan(pct, 0, loan), pct,
      fields: { discountPts: pct, discountAmt: null }, row: "discountAmt",
      same: state.discountAmt == null && !hidden.includes("discountAmt") && n(state.discountPts) === pct,
    });
  }
  if (n(c.credit_report_fee) > 0) {
    const mine = hidden.includes("creditReportFee") ? 0 : n(state.creditReportFee);
    const fee = n(c.credit_report_fee);
    rows.push({ key: "credit", label: "Credit report fee", mine, arive: fee, fields: { creditReportFee: fee }, row: "creditReportFee", same: mine === fee });
  }
  const differ = rows.filter((r) => !r.same);
  const fields = Object.assign({}, ...differ.map((r) => r.fields));
  // A row taken off the sheet comes back when Arive has an amount for it.
  if (differ.some((r) => hidden.includes(r.row))) fields.hiddenFees = hidden.filter((k) => !differ.some((r) => r.row === k));
  return { rows: differ, fields, any: rows.length > 0, change: differ.reduce((t, r) => t + r.arive - r.mine, 0) };
}

/**
 * Arive's cash to close beside ours, on a purchase. Arive has already taken the
 * earnest money off; ours takes it off only once it is marked paid.
 * `ours` is the engine's figure, `emdUnpaid` the deposit still inside it.
 */
export function ariveCashCheck(costs, { ours, emdUnpaid = 0, isRefi = false } = {}) {
  const theirs = n(costs?.cash_to_close);
  if (isRefi || !theirs || !Number.isFinite(ours)) return null;
  const mine = Math.round((ours - emdUnpaid) * 100) / 100;
  return { arive: theirs, mine, apart: Math.round((mine - theirs) * 100) / 100, lessEmd: emdUnpaid > 0 };
}
