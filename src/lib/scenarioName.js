// Automatic scenario names (Chris 2026-12-04).
//
// A scenario is named after what it is: "Conv. - 20%" (the down
// payment) on a purchase, "FHA - 80% LTV" on a refinance (Chris: no "Loan -"
// in front, the loan type already says it), then the street once there is
// an address: "Conv. - 20% - 2034 Beach Street". The
// name follows the loan type and down payment until someone types their own;
// a typed name stays put until "Use automatic name" puts it back.
//
// There is no flag for it: a name is automatic when it looks like one this
// file makes, or like the old defaults ("Scenario 1", "New Scenario 2", a
// " Copy 2" of either). Anything else was typed by a person. The name is
// still the scenario's key (storage, cloud row, the sidebar), so following
// it is a real rename, done by `renameScenario` in MortgageBlueprint.jsx.

const pct = (n) => {
  const v = Math.round(Number(n) * 100) / 100;
  return Number.isFinite(v) ? String(v) : "0";
};

// The street line of an address: "2034 Beach Street, San Francisco, CA
// 94123" -> "2034 Beach Street". City, state and ZIP don't go in a name.
export function streetLine(address) {
  return String(address || "").split(",")[0].replace(/\s+/g, " ").trim();
}

// Short forms in a name (Chris 2026-12-04: "Conv." for Conventional).
const SHORT = { Conventional: "Conv.", "CalHFA Conventional": "CalHFA Conv." };

export function autoScenarioName({ loanType, downPct, isRefi, ltvPct, address } = {}) {
  const full = String(loanType || "Conventional").trim() || "Conventional";
  const type = SHORT[full] || full;
  const base = isRefi
    ? `${type} - ${pct(Math.max(0, ltvPct || 0))}% LTV`
    : `${type} - ${pct(Math.max(0, downPct || 0))}%`;
  const street = streetLine(address);
  return street ? `${base} - ${street}` : base;
}

// Only real loan types count, so a typed "Option A - 5%" stays the person's.
// "Conventional" stays on the list for names made before "Conv.".
const TYPES = ["CalHFA Conv.", "CalHFA FHA", "CalHFA VA", "Conv.", "Conventional", "FHA", "VA", "Jumbo", "USDA", "Non-QM", "DSCR", "Fix & Flip", "Asset Qualifier", "HELOC", "All In One"]
  .map((t) => t.replace(/[.&]/g, "\\$&")).join("|");
const SUFFIX = String.raw`(?: Copy(?: \d+)?)*(?: \(\d+\))?`;
const AUTO_RE = [
  new RegExp(String.raw`^Scenario \d+` + SUFFIX + "$"),
  new RegExp(String.raw`^New Scenario(?: \d+)?` + SUFFIX + "$"),
  new RegExp(String.raw`^(?:` + TYPES + String.raw`) - \d+(?:\.\d+)?%(?: LTV)?(?: - [^,]+?)?` + SUFFIX + "$"),
];

export function isAutoScenarioName(name) {
  const s = String(name || "").trim();
  if (!s) return true;
  return AUTO_RE.some((re) => re.test(s));
}

// `base`, or `base (2)`, `base (3)` ... whichever no other scenario has.
// `current` is the scenario being named: its own name never counts as taken.
export function uniqueScenarioName(base, taken = [], current = null) {
  const others = new Set((taken || []).filter((n) => n !== current));
  if (!others.has(base)) return base;
  let i = 2;
  while (others.has(`${base} (${i})`)) i++;
  return `${base} (${i})`;
}
