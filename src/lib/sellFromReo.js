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

import { reoTypedHeloc, reoTypedMortgage } from "./reoDti.js";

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
  const payoff = linked.reduce((s, d) => s + num(d.balance), 0) + reoTypedMortgage(reo, debts).balance + reoTypedHeloc(reo, debts).balance;
  const paid = num(reo.purchasePrice);
  return { price: num(reo.value), payoff, primaryRes: reoIsSellersHome(reo), costBasis: paid > 0 ? paid : null };
}

const clean = (v) => String(v || "").trim();

/**
 * A property's address as one line: "123 Sample Way, San Jose, CA".
 * City and state are added only when the row has them and the street does not
 * already end with them (an address typed out in full).
 */
export function reoAddressLine(reo) {
  const street = clean(reo?.address);
  const city = clean(reo?.city);
  const state = clean(reo?.state);
  if (!street) return "";
  if (!city || street.toLowerCase().includes(city.toLowerCase())) return street;
  return [street, city, state].filter(Boolean).join(", ");
}

/**
 * The transfer tax city for a sale of this property (Chris 2026-12-07: a home
 * in San Jose pays San Jose's transfer tax, never the default city's).
 *
 * @param reo        the linked REO row (city / state come from the address pick)
 * @param cities     TRANSFER_TAX_CITIES
 * @param stateNames { CA: "California", ... } so a two-letter state matches the table
 * @returns the table's city name, "Not listed" for a city with no tax of its
 *   own, or null when the row has no city (nothing to go on: leave the pick alone).
 */
export function sellTTCityFromReo(reo, cities = [], stateNames = {}) {
  const city = clean(reo?.city).toLowerCase();
  if (!city) return null;
  const st = clean(reo?.state);
  const state = (stateNames[st.toUpperCase()] || st).toLowerCase();
  const hit = cities.find((t) => t.state !== "*" && t.city.toLowerCase() === city
    && (!state || String(t.state).toLowerCase() === state));
  return hit ? hit.city : "Not listed";
}
