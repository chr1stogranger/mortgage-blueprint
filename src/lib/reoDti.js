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
  const extraTI = (r) => (r.includesTI ? 0 : num(r.reoTax) + num(r.reoIns) + num(r.reoHoa));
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
