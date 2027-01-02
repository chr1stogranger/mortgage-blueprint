// How a property the borrower already owns counts in DTI.
//
// Two treatments:
//   - A RENTAL nets 75% of its gross rent (or its Schedule E figure,
//     lib/schedE.js) against its full payment. A positive
//     result is qualifying income, a negative one is debt. Its linked mortgage
//     and HELOC leave the ordinary debt list so the payment isn't counted twice.
//   - Everything else (a primary, a second home) counts its full payment as
//     debt, with no rent offset.
//
// A rental is an investment property, or a DEPARTING home with rent typed in
// (Chris 2026-12-02): someone moving out and keeping the old house as a rental
// gets the rent. A departing home with no rent is still a full payment; one
// being sold is handled by paying its loans off, not here.
//
// `propUse` stays "Primary" for a departing home on purpose: Seller Net reads
// it for the home-sale exclusion.

import { isSubjectReo } from "./subjectLiens.js";
import { schedEOf } from "./schedE.js";

const num = (v) => Number(v) || 0;

export const reoNetsRent = (r) =>
  !!r && (r.propUse === "Investment" || (r.occupancy === "Departing" && num(r.rentalIncome) > 0));

/**
 * What the mortgage payment on a property already covers (Chris 2026-12-07).
 * Taxes and insurance each have their own switch: a payment can carry both,
 * one or neither. HOA dues are never in a mortgage payment, so they are always
 * added. A row saved before the two switches existed has one flag
 * (`includesTI`) that meant both.
 *
 * Only a mortgage can carry them (Chris 2027-01-01). With no loan on the
 * property nothing is in the payment, whatever the row says. And it is assumed
 * only for a mortgage LINKED from Debts: a payment typed on the row carries
 * them when someone switched it on, or (an older row) typed the amount and
 * then marked it as included.
 */
export function reoPayIncludes(r, debts = []) {
  const linked = reoLinkedLiens(r, debts).some((d) => d.type === "Mortgage");
  const own = reoTypedMortgage(r, debts);
  const typed = own.payment > 0 || own.balance > 0;
  const one = (pick, amount) => {
    if (!linked && !typed) return false;
    if (pick != null) return !!pick;
    return !!r?.includesTI && (linked || num(amount) > 0);
  };
  return { tax: one(r?.payIncludesTax, r?.reoTax), ins: one(r?.payIncludesIns, r?.reoIns) };
}

/** The Mortgage and HELOC debts linked to a property. */
const reoLinkedLiens = (r, debts) =>
  (debts || []).filter((d) => r && d.linkedReoId === String(r.id) && (d.type === "Mortgage" || d.type === "HELOC"));

/**
 * The first mortgage typed on the row. One linked from Debts takes its place.
 * Beside a linked HELOC it still counts (Chris 2027-01-01: DTI left it out),
 * except where the row only holds a copy of that HELOC, which linking from
 * Debts used to write there.
 */
export function reoTypedMortgage(r, debts = []) {
  const liens = reoLinkedLiens(r, debts);
  if (!r || liens.some((d) => d.type === "Mortgage")) return { payment: 0, balance: 0 };
  const own = (v, k) => (liens.length > 0 && num(v) === liens.reduce((s, d) => s + num(d[k]), 0) ? 0 : num(v));
  return { payment: own(r.payment, "monthly"), balance: own(r.mortgageBalance, "balance") };
}

/**
 * The row's payment and balance after its linked liens change from `before` to
 * `after`. They mirror the linked liens, but never write over a mortgage typed
 * on the row while only a HELOC is linked.
 */
export function reoMirrorLiens(r, before = [], after = []) {
  const now = reoLinkedLiens(r, after);
  const sum = (k) => now.reduce((s, d) => s + num(d[k]), 0);
  if (now.some((d) => d.type === "Mortgage")) return { ...r, payment: sum("monthly"), mortgageBalance: sum("balance") };
  const own = reoTypedMortgage(r, before);
  return { ...r, payment: own.payment, mortgageBalance: own.balance };
}

/**
 * The HELOC typed on the row itself (Chris 2027-01-01: every property has a
 * HELOC line). One linked from Debts is the real record and takes its place.
 */
export function reoTypedHeloc(r, debts = []) {
  if (!r || reoLinkedLiens(r, debts).some((d) => d.type === "HELOC")) return { payment: 0, balance: 0 };
  return { payment: num(r.helocPayment), balance: num(r.helocBalance) };
}

/**
 * What is paid on top of the mortgage payment, per month: taxes, insurance and
 * HOA it leaves out, and a HELOC typed on the row (a linked one is a debt).
 */
export const reoExtra = (r, debts = []) => {
  if (!r) return 0;
  const inc = reoPayIncludes(r, debts);
  return (inc.tax ? 0 : num(r.reoTax)) + (inc.ins ? 0 : num(r.reoIns)) + num(r.reoHoa) + reoTypedHeloc(r, debts).payment;
};

/** The share of gross rent a lender counts. */
export const RENT_FACTOR = 0.75;

/**
 * What a rental brings in a month before its PITIA: the Schedule E figure when
 * the property has one (it can be negative), else 75% of gross rent. Every
 * place that nets a rental reads this; never multiply rent by 0.75 elsewhere.
 */
export const reoRentCounted = (r) => {
  const e = schedEOf(r);
  return e.on ? e.monthly : num(r?.rentalIncome) * RENT_FACTOR;
};

/**
 * One property, worked out for the REO row: the pieces of its payment, the
 * total (PITIA, plus any linked HELOC), the rent that counts and what the row
 * adds to DTI. Liens come from linked Mortgage / HELOC debts when there are
 * any, else from the row's own balance and payment.
 */
export function reoRow(r, debts = []) {
  const linked = reoLinkedLiens(r, debts);
  const mort = linked.filter((d) => d.type === "Mortgage");
  const heloc = linked.filter((d) => d.type === "HELOC");
  const sum = (list, k) => list.reduce((s, d) => s + num(d[k]), 0);
  const hasLinked = mort.length > 0;
  const own = reoTypedMortgage(r, debts), ownHeloc = reoTypedHeloc(r, debts);
  const helocPmt = sum(heloc, "monthly") + ownHeloc.payment;
  const helocBal = sum(heloc, "balance") + ownHeloc.balance;
  const liens = (hasLinked ? sum(mort, "balance") : own.balance) + helocBal;
  const value = num(r.value);
  const pi = hasLinked ? sum(mort, "monthly") : own.payment;
  const inc = reoPayIncludes(r, debts);
  // No loan on it at all: nothing linked, nothing typed. Marked free and clear
  // (`freeClear`) it says so; a loan linked or typed later outranks the mark.
  // `noMortgage` allows a HELOC, which never carries taxes or insurance.
  const noMortgage = !hasLinked && !(own.payment > 0) && !(own.balance > 0);
  const noLien = noMortgage && heloc.length === 0 && !(helocPmt > 0) && !(helocBal > 0);
  const tax = inc.tax ? 0 : num(r.reoTax);
  const ins = inc.ins ? 0 : num(r.reoIns);
  const hoa = num(r.reoHoa);
  const pitia = pi + tax + ins + hoa;
  const expenses = pitia + helocPmt;
  const rent = num(r.rentalIncome);
  const isSubject = isSubjectReo(r);
  // A row with no propUse yet (just added) is an investment property.
  const netsRent = reoNetsRent(r) || (r.propUse || "Investment") === "Investment" || String(r.occupancy || "").startsWith("Invest");
  // Paid separately and still blank: the PITIA is short until they are typed.
  const missing = isSubject ? [] : [!inc.tax && !(tax > 0) && "tax", !inc.ins && !(ins > 0) && "insurance"].filter(Boolean);
  const schedE = schedEOf(r);
  const rentCounted = netsRent ? reoRentCounted(r) : 0;
  const dti = isSubject ? 0 : rentCounted - expenses;
  return {
    linked, mortLinked: mort, helocLinked: heloc, hasLinked,
    liens, value, equity: value - liens, ltv: value > 0 ? (liens / value) * 100 : 0,
    pi, tax, ins, hoa, taxIn: inc.tax, insIn: inc.ins, noMortgage, noLien, freeClear: noLien && !!r.freeClear, missing, helocPmt, helocBal,
    pitia, expenses, rent, rentCounted, netsRent, isSubject, schedE,
    cashFlow: rent - expenses, dti,
  };
}

const paidOff = (d) => d.payoff === "Yes - at Escrow" || d.payoff === "Yes - POC" || d.payoff === "Omit";

/**
 * The live engine's REO terms.
 *   reoLinkedDebtIds  liens netted through a rental (drop them from ordinary debts)
 *   reoInvestmentNet  all rentals together: rent counted (75%, or Schedule E) minus payments
 *   reoPrimaryDebt    payments on the homes that get no rent offset
 * The subject property's own REO row is skipped: its new payment is the
 * housing payment.
 */
export function reoDti(reos = [], debts = []) {
  const rows = (reos || []).filter((r) => !isSubjectReo(r));
  const live = (debts || []).filter((d) => !paidOff(d));
  const rentalIds = new Set(rows.filter(reoNetsRent).map((r) => String(r.id)));
  const reoLinkedDebtIds = new Set(
    live
      .filter((d) => d.linkedReoId && rentalIds.has(d.linkedReoId) && (d.type === "Mortgage" || d.type === "HELOC"))
      .map((d) => d.id),
  );
  const extraTI = (r) => reoExtra(r, debts);
  const linkedTo = (r) => live.filter((d) => d.linkedReoId === String(r.id));

  let reoInvestmentNet = 0;
  let reoPrimaryDebt = 0;
  rows.forEach((r) => {
    const linked = linkedTo(r);
    if (reoNetsRent(r)) {
      const payment = linked.length > 0 ? linked.reduce((s, d) => s + num(d.monthly), 0) + reoTypedMortgage(r, debts).payment : num(r.payment);
      reoInvestmentNet += reoRentCounted(r) - (payment + extraTI(r));
    } else {
      // Linked debts are already in the ordinary debt list: add only what is
      // typed on the row, and the taxes, insurance and HOA left out.
      reoPrimaryDebt += (linked.length > 0 ? reoTypedMortgage(r, debts).payment : num(r.payment)) + extraTI(r);
    }
  });
  return { reoLinkedDebtIds, reoInvestmentNet, reoPrimaryDebt };
}
