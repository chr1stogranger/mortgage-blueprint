// Access levels for people on a Blueprint's guest list (Chris 2026-12-07).
//
//   full     the borrower, a co-borrower, a spouse: sees and edits everything
//   view     sees everything, changes nothing
//   realtor  sees the home and the loan, never income, assets, debts, credit
//            or other properties, and changes nothing
//
// Ops decides the level and strips the data to match (loan-pipeline
// `api/helpers/_guestView.js`; row security in migration 032 keeps anyone
// below full out of the rows themselves). This file is only what the page
// shows: the words in People with access, and which parts of the Blueprint a
// realtor's page leaves out. The page never receives what it hides, so a
// section missed here shows empty, never someone's income.

export const GUEST_LEVELS = ["full", "view", "realtor"];

export const LEVEL_LABEL = { full: "Full access", view: "View only", realtor: "Realtor" };

// One plain line under the picker: what this person will and will not get.
export const LEVEL_SAYS = {
  full: "Sees everything and can change it. For a co-borrower, a spouse or a partner.",
  view: "Sees everything, including income, assets and debts. Cannot change anything.",
  realtor: "Sees the home and the loan: price, down payment, payment, costs and cash to close. Never income, assets, debts or credit. Cannot change anything. Purchases only.",
};

export function normLevel(v) {
  const s = String(v || "").trim().toLowerCase();
  return GUEST_LEVELS.includes(s) ? s : "full";
}

/** What the page needs to know about the person looking at a shared Blueprint. */
export function guestFlags(level) {
  const l = normLevel(level);
  return {
    level: l,
    restricted: l !== "full",   // read-only, and fed by Ops alone (no live row)
    realtor: l === "realtor",   // the qualifying side is not on this page
  };
}

// Overview sections a realtor's page leaves out: everything that is, or is
// worked out from, income, assets, debts, credit or other properties.
// Quick Start goes too (it holds the credit score, and nothing on it can be
// changed at this level), and so do the add-on switches. Seller Net and
// Prop 19 are the home being sold (payoff, cost basis, gain tax, old taxable
// value): other-property data, so they go too.
export const REALTOR_HIDDEN_SECTIONS = new Set([
  "overview-setup", "overview-qualification", "overview-modules",
  "overview-assets", "overview-credit", "overview-debts", "overview-reo",
  "overview-income", "overview-varesidual", "overview-vaelig", "overview-dti",
  "overview-afford", "overview-tax", "overview-downopt", "overview-dpa",
  "overview-seller", "overview-prop19",
]);

// Tabs a realtor's page leaves out, by the same rule.
export const REALTOR_HIDDEN_TABS = new Set([
  "setup", "income", "debts", "assets", "qualify", "tax", "reo", "notes",
  "flipdeal", "aio", "timeline", "workspace", "changes", "pipeline",
  "sell", "prop19",
]);

export const realtorHidesSection = (id) => REALTOR_HIDDEN_SECTIONS.has(id);
export const realtorHidesTab = (key) => REALTOR_HIDDEN_TABS.has(key);
