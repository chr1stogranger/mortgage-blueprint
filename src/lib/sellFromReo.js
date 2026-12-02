// What Seller Net takes from the REO row of the home being sold.
//
// Picking a property under "Planning to sell a property?" (REO section) or
// "Link to REO Property" (Seller Net) fills the sale from that row: price,
// payoff, whether it is the seller's home, and what they paid for it.
//
// A DEPARTING home is the seller's primary residence (Chris 2026-12-02): the
// Primary Residence switch goes on, so the home-sale exclusion applies once
// Years Owned is 2 or more. The purchase price comes over only when the row
// has one: a blank row never wipes a figure already typed into Seller Net.

const num = (v) => Number(v) || 0;
const isLien = (d) => d.type === "Mortgage" || d.type === "HELOC";

/** The seller lives (or just lived) there: Primary or Departing, not a second home or a rental. */
export const reoIsSellersHome = (r) => {
  if (!r) return false;
  const occ = String(r.occupancy || "");
  if (occ) return occ.startsWith("Primary") || occ === "Departing";
  return r.propUse === "Primary"; // rows saved before occupancy existed
};

/**
 * @returns {{ price:number, payoff:number, primaryRes:boolean, costBasis:number|null }}
 *   costBasis is null when the row has no purchase price (leave Seller Net's alone).
 */
export function sellFillFromReo(reo, debts = []) {
  const linked = (debts || []).filter((d) => d.linkedReoId === String(reo.id) && isLien(d));
  const payoff = linked.length > 0 ? linked.reduce((s, d) => s + num(d.balance), 0) : num(reo.mortgageBalance);
  const paid = num(reo.purchasePrice);
  return { price: num(reo.value), payoff, primaryRes: reoIsSellersHome(reo), costBasis: paid > 0 ? paid : null };
}
