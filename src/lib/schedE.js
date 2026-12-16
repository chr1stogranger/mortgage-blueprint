// Rental income off Schedule E, one property at a time (Chris 2026-12-15).
//
// Fannie Mae Selling Guide B3-3.8-04 (09/02/2026), read 2026-12-15: for a
// rental on the tax return, the lender takes the net on Schedule E, adds back
// depreciation, interest, HOA dues, taxes and insurance (and a documented
// non-recurring expense), averages it over the months, and subtracts the full
// PITIA. A positive result is income, a negative one is debt. It replaces 75%
// of rent; the two are never mixed.
//
// Months: 12, unless the property was bought, placed in service or taken out of
// service for repairs during the year. Then it is Fair Rental Days ÷ 30, and
// the lender needs the paper for it (`short`).
//
// Years: Fannie asks for the most recent return. The 2-year average is ours
// (Chris): never on a declining file, where the most recent year is the figure.
//
// On the REO row: schedE = { year, use, method, years: [latest, prior] }, each
// year { rents, total, ins, interest, taxes, dep, hoa, oneTime, days, short }.

const num = (v) => Number(v) || 0;

export const SCHED_E_ADDBACKS = ["ins", "interest", "taxes", "dep", "hoa", "oneTime"];

/** The newest return most people have filed: last year's from April 15 on. */
export const latestTaxYear = (d = new Date()) =>
  d.getFullYear() - (d.getMonth() > 3 || (d.getMonth() === 3 && d.getDate() >= 15) ? 1 : 2);

/** Only a rental that is an investment property: a departing home is not on Schedule E yet. */
export const schedEApplies = (r) => {
  const occ = String(r?.occupancy || "");
  return !!r && !occ.includes("Subj") && occ !== "Departing"
    && ((r.propUse || "Investment") === "Investment" || occ.startsWith("Invest"));
};

/** One year. `ready` is false until it can be trusted; `problem` says why. */
export function schedEYear(y) {
  const rents = num(y?.rents), total = num(y?.total);
  const addBacks = SCHED_E_ADDBACKS.reduce((s, k) => s + num(y?.[k]), 0);
  const entered = rents > 0 || total > 0 || addBacks > 0;
  const days = num(y?.days);
  const partYear = days > 0 && days < 360;
  const months = partYear && y?.short ? days / 30 : 12;
  const problem = !entered ? null
    : total <= 0 ? "total"            // add-backs with nothing to add them back to
    : addBacks > total + 0.5 ? "over" // more added back than was deducted
    : null;
  const net = rents - total;
  const adjusted = net + addBacks;
  return { entered, ready: entered && !problem, problem, rents, total, addBacks, net, adjusted, days, partYear, months, monthly: adjusted / months };
}

/**
 * The property's Schedule E figure. `on` means it is what counts in DTI: there
 * is a year worked out and "75% of rent" was not picked instead.
 */
export function schedEOf(r) {
  const s = r?.schedE || {};
  const applies = schedEApplies(r);
  const years = [schedEYear(s.years?.[0]), schedEYear(s.years?.[1])];
  const [a, b] = years;
  const year = num(s.year) || latestTaxYear();
  const two = a.ready && b.ready;
  const declining = two && a.monthly < b.monthly - 0.005;
  const oneYr = a.ready ? a.monthly : null;
  // Dollars over months, so a short year never weighs as much as a full one.
  const twoYr = two ? (a.adjusted + b.adjusted) / (a.months + b.months) : null;
  const method = two && !declining && s.method === "2yr" ? "2yr" : "1yr";
  const ready = applies && a.ready;
  return {
    applies, ready, on: ready && s.use !== "rent", year, years, declining, oneYr, twoYr, method,
    monthly: ready ? (method === "2yr" ? twoYr : oneYr) : 0,
  };
}
