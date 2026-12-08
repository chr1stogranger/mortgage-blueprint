// How a property the borrower already owns counts in DTI.
//
// Two treatments:
//   - A RENTAL nets 75% of its gross rent against its full payment. A positive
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

const num = (v) => Number(v) || 0;

export const reoNetsRent = (r) =>
  !!r && (r.propUse === "Investment" || (r.occupancy === "Departing" && num(r.rentalIncome) > 0));

/**
 * What the mortgage payment on a property already covers (Chris 2026-12-07).
 * Taxes and insurance each have their own switch: a payment can carry both,
 * one or neither. HOA dues are never in a mortgage payment, so they are always
 * added. A row saved before the two switches existed has one flag
 * (`includesTI`) that meant both.
 */
export const reoPayIncludes = (r) => ({
  tax: r?.payIncludesTax != null ? !!r.payIncludesTax : !!r?.includesTI,
  ins: r?.payIncludesIns != null ? !!r.payIncludesIns : !!r?.includesTI,
});

/** Taxes, insurance and HOA paid on top of the mortgage payment, per month. */
export const reoExtra = (r) => {
  if (!r) return 0;
  const inc = reoPayIncludes(r);
  return (inc.tax ? 0 : num(r.reoTax)) + (inc.ins ? 0 : num(r.reoIns)) + num(r.reoHoa);
};

/** The share of gross rent a lender counts. */
export const RENT_FACTOR = 0.75;

/**
 * One property, worked out for the REO row: the pieces of its payment, the
 * total (PITIA, plus any linked HELOC), the rent that counts and what the row
 * adds to DTI. Liens come from linked Mortgage / HELOC debts when there are
 * any, else from the row's own balance and payment.
 */
export function reoRow(r, debts = []) {
  const linked = (debts || []).filter((d) => d.linkedReoId === String(r.id) && (d.type === "Mortgage" || d.type === "HELOC"));
  const mort = linked.filter((d) => d.type === "Mortgage");
  const heloc = linked.filter((d) => d.type === "HELOC");
  const sum = (list, k) => list.reduce((s, d) => s + num(d[k]), 0);
  const hasLinked = mort.length > 0;
  const helocPmt = sum(heloc, "monthly");
  const helocBal = sum(heloc, "balance");
  const liens = (hasLinked ? sum(mort, "balance") : num(r.mortgageBalance)) + helocBal;
  const value = num(r.value);
  const pi = hasLinked ? sum(mort, "monthly") : num(r.payment);
  const inc = reoPayIncludes(r);
  const tax = inc.tax ? 0 : num(r.reoTax);
  const ins = inc.ins ? 0 : num(r.reoIns);
  const hoa = num(r.reoHoa);
  const pitia = pi + tax + ins + hoa;
  const expenses = pitia + helocPmt;
  const rent = num(r.rentalIncome);
  const isSubject = isSubjectReo(r);
  // A row with no propUse yet (just added) is an investment property.
  const netsRent = reoNetsRent(r) || (r.propUse || "Investment") === "Investment" || String(r.occupancy || "").startsWith("Invest");
  const rentCounted = netsRent ? rent * RENT_FACTOR : 0;
  const dti = isSubject ? 0 : rentCounted - expenses;
  return {
    linked, mortLinked: mort, helocLinked: heloc, hasLinked,
    liens, value, equity: value - liens, ltv: value > 0 ? (liens / value) * 100 : 0,
    pi, tax, ins, hoa, taxIn: inc.tax, insIn: inc.ins, helocPmt, helocBal,
    pitia, expenses, rent, rentCounted, netsRent, isSubject,
    cashFlow: rent - expenses, dti,
  };
}

const paidOff = (d) => d.payoff === "Yes - at Escrow" || d.payoff === "Yes - POC" || d.payoff === "Omit";

/**
 * The live engine's REO terms.
 *   reoLinkedDebtIds  liens netted through a rental (drop them from ordinary debts)
 *   reoInvestmentNet  all rentals together: 75% of rent minus payments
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
  const extraTI = reoExtra;
  const linkedTo = (r) => live.filter((d) => d.linkedReoId === String(r.id));

  let reoInvestmentNet = 0;
  let reoPrimaryDebt = 0;
  rows.forEach((r) => {
    const linked = linkedTo(r);
    if (reoNetsRent(r)) {
      const payment = linked.length > 0 ? linked.reduce((s, d) => s + num(d.monthly), 0) : num(r.payment);
      reoInvestmentNet += num(r.rentalIncome) * 0.75 - (payment + extraTI(r));
    } else {
      // Linked debts are already in the ordinary debt list: add only the
      // taxes, insurance and HOA the payment leaves out.
      reoPrimaryDebt += (linked.length > 0 ? 0 : num(r.payment)) + extraTI(r);
    }
  });
  return { reoLinkedDebtIds, reoInvestmentNet, reoPrimaryDebt };
}
