/**
 * What an owner-occupied home does to the STATE income tax return.
 *
 * Read 2026-12-31 from each state's own forms, instructions or statute (2026
 * where published, else 2025 with no 2026 change found). A state not listed
 * here has no income tax. Refresh each January with STATE_TAX.
 *
 * tax    how property tax counts when itemizing:
 *   full      all of it, no cap
 *   none      not at all
 *   first     up to the federal SALT cap, state income tax left out of the way
 *   prorata   its share of the capped federal total
 *   last      what the federal cap leaves after state income tax
 *   all       the capped total, state income tax included (starts from the
 *             federal deduction, or has one cap over both)
 * cap      the state's own dollar cap in place of the federal one (half for MFS)
 * debt     the loan size interest counts on, when it is not the federal $750,000
 * match    itemizes only when the federal return itemizes
 * total    one dollar cap over property tax and interest together
 * cut      an income limit on itemized deductions (see incomeCut)
 * itemize: false   no itemized deductions; `credit` / `deduct` is what is left
 * also     a benefit this estimate does not count, said in the note
 */
const pease = (rate, s, m, h, p = s, own = false) => ({ rate, at: { s, m, h, p }, own });

export const STATE_HOME = {
 // Not modeled: Social Security and Medicare tax can be itemized too (under $250 of tax either way).
 Alabama: { tax: "first" },
 // One $10,000 cap over state income tax and property tax together (HB 4168, 2026).
 Arizona: { tax: "all", cap: 10000 },
 // The state may still use the older $1,000,000 loan limit; its code could not be opened, so the federal one stands.
 Arkansas: { tax: "full" },
 // 2025 lines are $252,203 / $504,411 / $378,310 (FTB); these are those times FTB's 3.4% indexing, to confirm on the 2026 Schedule CA.
 California: { tax: "full", debt: 1000000, cut: pease(0.06, 260778, 521561, 391173) },
 // The $300,000 limit is dedAddback in STATE_TAX. How the income tax add-back splits under a binding cap is not stated: prorated here.
 Colorado: { tax: "prorata", match: true },
 Connecticut: { itemize: false, credit: { kind: "ct", max: 300, from: { s: 49500, m: 70500, h: 54500, p: 35250 }, step: { s: 10000, m: 10000, h: 10000, p: 5000 } } },
 Delaware: { tax: "first" },
 // The $10,000 is in the 2025 booklet; confirm in the 2026 IT-511. Itemizers also get a flat credit per taxpayer.
 Georgia: { tax: "all", cap: 10000, match: true, itemizerCredit: { s: 300, m: 600, h: 300, p: 300 } },
 Hawaii: { tax: "full", debt: 1000000, cut: pease(0.03, 166800, 166800, 166800, 83400) },
 Idaho: { tax: "first" },
 Illinois: { itemize: false, credit: { kind: "share", rate: 0.05, under: { s: 250000, m: 500000, h: 250000, p: 250000 } } },
 // Renters deduct up to $3,000 of rent, so against renting this is a wash.
 Indiana: { itemize: false, deduct: 2500, renterGets: true },
 // Starts from federal taxable income: the federal deduction carries straight over.
 Iowa: { tax: "all", match: true },
 Kansas: { tax: "full" },
 Kentucky: { tax: "none" },
 Louisiana: { itemize: false },
 // $37,100 and the 2026 income lines (stdPhase in STATE_TAX) are from excerpts: maine.gov refused the lookup.
 Maine: { tax: "full", match: true, total: 37100, cut: { kind: "phase", from: { s: 102250, m: 204550, h: 153400, p: 102250 }, over: { s: 75000, m: 150000, h: 112500, p: 75000 } }, also: { under: 101250, text: "a property tax credit of up to $1,500" } },
 Maryland: { tax: "first", match: true, cut: { ...pease(0.075, 200000, 200000, 200000, 100000), most: 1 } },
 // A renter's rent deduction (about $200 of tax) also stops when they buy.
 Massachusetts: { itemize: false },
 Michigan: { itemize: false, also: { under: 73100, text: "a homestead property tax credit of up to $1,900" } },
 Minnesota: { tax: "first", cap: 10000, cut: { kind: "mn" }, also: { under: 147110, text: "a homestead refund of up to $3,600, claimed on its own form" } },
 Mississippi: { tax: "last" },
 // Not modeled: itemizers also add Social Security and Medicare tax, so this can read low.
 Missouri: { tax: "prorata", match: true },
 Montana: { tax: "first", match: true },
 // Not modeled: the credit for the community college part of the bill.
 Nebraska: { tax: "last", match: true },
 // Renters deduct 18% of rent the same way.
 "New Jersey": { itemize: false, deduct: 15000 },
 "New Mexico": { tax: "prorata", match: true },
 "New York": { tax: "full", debt: 1000000, cut: { ...pease(0.03, 349750, 419700, 384750, 209850, true), then: "ny" } },
 "North Carolina": { tax: "first", total: 20000, totalMfs: 10000 },
 "North Dakota": { tax: "all", match: true },
 Ohio: { itemize: false },
 // How the federal cap splits is not stated: prorated here. The $17,000 almost always decides it.
 Oklahoma: { tax: "prorata", match: true, total: 17000 },
 Oregon: { tax: "first" },
 Pennsylvania: { itemize: false },
 "Rhode Island": { itemize: false },
 "South Carolina": { itemize: false },
 // A credit in place of a deduction: 6% of the federal deduction (state income tax out), less 1.3% of income over the line.
 Utah: { tax: "first", credit: { kind: "ut", rate: 0.06, fade: 0.013, from: { s: 18696, m: 37392, h: 28045, p: 18696 } } },
 Vermont: { itemize: false, also: { under: 115400, text: "a property tax credit that comes off the next tax bill" } },
 Virginia: { tax: "full", match: true, cut: pease(0.03, 340750, 408900, 374800, 204450, true) },
 // Income lines go by people in the home: $46,950 for one, $16,500 more for each.
 "West Virginia": { itemize: false, also: { under: 96450, text: "a credit for property tax above 4% of income, up to $1,000" } },
 // Two credits: 5% of interest over the state standard deduction, and a property tax credit renters get as well.
 Wisconsin: { tax: "none", debt: 1000000, cut: pease(0.03, 340600, 408750, 374650, 204375, true), credit: { kind: "wi", rate: 0.05 }, renterGets: true, schoolCredit: 0.12 },
 // DC's Schedule H credit is for low incomes.
 "District of Columbia": { tax: "full", match: true, cut: { ...pease(0.05, 200000, 200000, 200000, 100000), most: 1 }, also: { under: 67600, text: "a property tax credit of up to $1,475" } },
};

const keyOf = (married) => ({ MFJ: "m", HOH: "h", MFS: "p" }[married] || "s");

/** Minnesota's income limit, on itemized and standard deductions alike. */
export function minnesotaCut(amount, income, married) {
 const half = married === "MFS" ? 0.5 : 1, from = 244400 * half, next = 337800 * half;
 if (!(income > from)) return 0;
 const most = amount * 0.8;
 return income > 1107750 ? most : Math.min(most, 0.03 * (Math.min(income, next) - from) + 0.1 * Math.max(0, income - next));
}

/** The share of itemized deductions left after the state's income limit. `ownTax` is state income tax inside the test. */
function keptShare(rule, married, income, amount, ownTax) {
 const c = rule.cut, k = keyOf(married);
 if (!c || !(amount > 0)) return 1;
 if (c.kind === "mn") return 1 - minnesotaCut(amount, income, married) / amount;
 if (c.kind === "phase") return 1 - Math.max(0, Math.min(1, (income - c.from[k]) / c.over[k]));
 const all = amount + (c.own ? ownTax : 0);
 let kept = 1 - Math.min(c.most ?? 0.8, (c.rate * Math.max(0, income - c.at[k])) / all);
 if (c.then === "ny") {
  const line = { s: 100000, m: 200000, h: 150000, p: 100000 }[k];
  if (income > 1000000) return 0;
  kept *= 1 - (0.25 * Math.max(0, Math.min(1, (income - line) / 50000)) + 0.25 * Math.max(0, Math.min(1, (income - 475000) / 50000)));
 }
 return kept;
}

/**
 * One side of the comparison: renting (no home), the home owned today, or the
 * new one.
 *
 * @param {object} p
 * @param {string} p.state  @param {string} p.married  @param {number} p.income
 * @param {number} p.propTax   the year's property tax on the part lived in
 * @param {number} p.mortInt   the year's interest already limited to the state's loan size
 * @param {number} p.stateTax  the year's state income tax
 * @param {number} p.saltCap   the federal cap at this income
 * @param {boolean} p.fedItemizes  the federal return itemizes on this side
 * @param {number} p.fedStd    the federal standard deduction (Utah)
 * @param {number} p.std       the state standard deduction at this income
 * @param {boolean} p.vsRenting the comparison is against renting
 * @returns {{propTax, ownTax, mortInt, itemized, extra, credit, itemizes, deduction, cutBy, blocked}}
 *   itemized = what counts in all; extra = a deduction on top of the standard
 *   one; credit = taken off the tax; blocked = would count, but the federal
 *   return takes the standard deduction
 */
export function stateHomeSide({ state, married, income = 0, propTax = 0, mortInt = 0, stateTax = 0, saltCap = Infinity, fedItemizes = false, fedStd = 0, std = 0, vsRenting = true }) {
 const rule = STATE_HOME[state], half = married === "MFS" ? 0.5 : 1, k = keyOf(married);
 const none = { propTax: 0, ownTax: 0, mortInt: 0, itemized: 0, extra: 0, credit: 0, itemizes: false, deduction: std, cutBy: 0, blocked: false };
 if (!rule) return none;
 const quiet = rule.renterGets && vsRenting; // renters get the same, so it is no gain from buying
 if (rule.itemize === false) {
  const extra = rule.deduct && !quiet ? Math.min(propTax, rule.deduct * half) : 0;
  let credit = 0;
  const c = rule.credit;
  if (c?.kind === "share") credit = income <= c.under[k] ? propTax * c.rate : 0;
  if (c?.kind === "ct") credit = Math.min(propTax, c.max) * Math.max(0, 1 - 0.15 * Math.ceil(Math.max(0, income - c.from[k]) / c.step[k]));
  return { ...none, propTax: extra, extra, credit, deduction: std + extra };
 }
 const cap = rule.cap ? rule.cap * half : saltCap;
 const both = propTax + stateTax, capped = Math.min(both, cap);
 const ownTax = rule.tax === "all" ? Math.min(stateTax, cap) : 0;
 const prop = { full: propTax, none: 0, first: Math.min(propTax, cap), prorata: both > 0 ? capped * (propTax / both) : 0, last: Math.max(0, capped - stateTax), all: capped - ownTax }[rule.tax];
 const total = rule.total ? (married === "MFS" && rule.totalMfs) || rule.total : Infinity;
 const before = Math.min(total, prop + ownTax + mortInt);
 const kept = keptShare(rule, married, income, before, Math.min(stateTax, state === "Virginia" ? saltCap : Infinity) + (state === "Wisconsin" ? propTax : 0));
 const itemized = before * kept;
 const parts = { propTax: prop, ownTax, mortInt, itemized, extra: 0, cutBy: before - itemized };
 if (rule.credit?.kind === "ut") {
  const c = rule.credit;
  const base = fedItemizes ? Math.max(fedStd, itemized) : fedStd;
  return { ...parts, credit: Math.max(0, c.rate * base - c.fade * Math.max(0, income - c.from[k])), itemizes: false, deduction: std, blocked: !fedItemizes && itemized > 0 };
 }
 if (rule.credit?.kind === "wi") {
  const school = quiet ? 0 : rule.schoolCredit * Math.min(propTax, 2500 * half);
  return { ...parts, credit: rule.credit.rate * Math.max(0, itemized - std) + school, itemizes: false, deduction: std, blocked: false };
 }
 // A filer who itemizes federally is given the larger of the two here. A few
 // of these states hold them to itemizing; the two rarely differ.
 const blocked = !!rule.match && !fedItemizes;
 const itemizes = !blocked && itemized > std;
 return { ...parts, itemizes, credit: itemizes && rule.itemizerCredit ? rule.itemizerCredit[k] : 0, deduction: itemizes ? itemized : std, blocked: blocked && itemized > std };
}

/**
 * What the state does with the home, in plain words for one note.
 * `side` is the new home's stateHomeSide, `taxPaid` its property tax for the year.
 * @returns {{label: string, text: string, warn: boolean}|null} null when it all counts
 */
export function stateHomeNote({ state, married, income = 0, taxPaid = 0, side, fmt }) {
 const rule = STATE_HOME[state];
 if (!rule || !side) return null;
 const half = married === "MFS" ? 0.5 : 1;
 const say = (topic, text, warn = false) => ({ label: `${state} · ${topic}`, text: (text + (rule.also && income < rule.also.under ? ` At this income ${state} may also offer ${rule.also.text}. It is not counted here.` : "")).trim(), warn });
 const fedOnly = "so the savings here come from the federal return.";
 if (rule.itemize === false) {
  if (state === "Indiana") return say("small deduction", `${state} has no itemized deductions. An owner can deduct up to ${fmt(rule.deduct * half)} of property tax, about what a renter can deduct in rent, so buying adds little or nothing.`);
  if (rule.deduct) return say("property tax only", `${state} deducts up to ${fmt(rule.deduct * half)} of property tax and no mortgage interest. Renters can deduct 18% of their rent, so someone already doing that saves less than shown.`);
  if (rule.credit?.kind === "share") return say("property tax credit", side.credit > 0 ? `${state} has no itemized deductions. It gives back 5% of the property tax, ${fmt(side.credit)} in a full year of owning.` : `${state} has no itemized deductions, and its property tax credit ends at this income, ${fedOnly}`);
  if (rule.credit) return say("property tax credit", side.credit > 0 ? `${state} has no itemized deductions. It has a property tax credit, ${fmt(side.credit)} at this income, with a car's property tax sharing the same limit.` : `${state} has no itemized deductions, and its property tax credit runs out by this income, ${fedOnly}`);
  return say("no write-off", `Property tax and mortgage interest don't lower ${state} income tax, ${fedOnly}`);
 }
 if (state === "Utah") return say("a credit", `${state} gives a credit in place of deductions: 6% of the federal deduction, shrinking as income rises. ${side.credit > 0 ? "Only the part above the federal standard deduction comes from the home." : "At this income it is gone, so the home saves no state tax."}`);
 if (state === "Wisconsin") return say("a credit", `${state} gives back 5% of mortgage interest above its standard deduction. Property tax has its own small credit, which renters get too.`);
 if (side.blocked) return say("follows federal", `${state} lets you itemize only when you itemize on the federal return. Here the federal standard deduction is larger, so the home saves no state tax.`);
 if (side.cutBy > 1) return say("limited by income", `At this income ${state} trims itemized deductions: ${fmt(side.itemized)} of ${fmt(side.itemized + side.cutBy)} counts.`, true);
 if (rule.tax === "none") return say("interest only", `${state} deducts mortgage interest but not property tax.`);
 const counted = side.propTax + side.ownTax + side.mortInt;
 if (rule.total && counted > side.itemized + 1) return say("capped", `${state} counts ${fmt(side.itemized)} at most for property tax and mortgage interest together.`, true);
 if (rule.cap && side.propTax < taxPaid - 1) return say("capped", rule.tax === "all" ? `${state} caps state income tax and property tax at ${fmt(rule.cap * half)} together.` : `${state} counts up to ${fmt(rule.cap * half)} of property tax.`, true);
 return rule.also && income < rule.also.under ? say("a credit too", "") : null;
}
