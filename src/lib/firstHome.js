// A first-time buyer owns no home (Chris 2026-12-07): so "Buying your first
// home?" cannot be Yes alongside "Own other properties?", "Selling a home
// too?" or "California Prop 19?" (a tax base to move means a home was owned).
// One rule: answering Yes to one side answers No to the other. A No never
// changes anything else. Returns the answers that have to change with it.
const OWNED = ["ownsProperties", "hasSellProperty", "showProp19"];

export function firstHomeRule(field, value) {
  if (value !== true) return {};
  if (field === "firstTimeBuyer") return { ownsProperties: false, hasSellProperty: false, showProp19: false };
  if (OWNED.includes(field)) return { firstTimeBuyer: false };
  return {};
}
