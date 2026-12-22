// Automatic scenario names (Chris 2026-12-04).
//
// A scenario is named after what it is: "Conv. - 20%" (the down
// payment) on a purchase, "FHA - 80% LTV" on a refinance (Chris: no "Loan -"
// in front, the loan type already says it), then the house number and street
// name once there is an address: "Conv. - 20% - 2034 Beach". Never the kind of
// street (Street, Court, Lane ...) or the unit (Chris 2026-12-21). The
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

// The kinds of street left off a name. Words that are usually part of the name
// itself (Vista, View, Hill, Park, Grove) are not here on purpose.
const STREET_KINDS = new Set(("street st str avenue ave av boulevard blvd road rd drive dr lane ln court ct "
  + "place pl way wy circle cir terrace ter terr parkway pkwy highway hwy freeway fwy expressway expy "
  + "alley aly trail trl loop square sq plaza plz crescent cres cove cv crossing xing landing lndg "
  + "point pt path row walk mews close common commons run trace pass turnpike tpke causeway cswy esplanade").split(" "));
const DIRECTIONS = new Set("n s e w ne nw se sw north south east west northeast northwest southeast southwest".split(" "));
const UNIT_RE = /\s+(?:#\s*\S+|(?:apt|apartment|unit|ste|suite)\b\.?\s*#?\s*\S+).*$/i;

// The house number and street name: "2034 Beach Street, San Francisco, CA
// 94123" -> "2034 Beach". One kind-of-street word goes, so "12 Park Place Dr"
// is "12 Park Place", and it stays when nothing else would name the street
// ("55 The Plaza", "100 Avenue E"). A direction after it is kept ("9 Oak NW").
export function streetLine(address) {
  const line = String(address || "").split(",")[0].replace(/\s+/g, " ").trim().replace(UNIT_RE, "");
  const words = line.split(" ");
  const key = (w) => String(w || "").toLowerCase().replace(/\.$/, "");
  let at = words.length - 1;
  if (at > 0 && DIRECTIONS.has(key(words[at])) && STREET_KINDS.has(key(words[at - 1]))) at -= 1;
  if (!STREET_KINDS.has(key(words[at]))) return line;
  const named = words.slice(/^\d+(?!\d*(?:st|nd|rd|th)$)/i.test(words[0]) ? 1 : 0, at);
  if (!named.some((w) => key(w) !== "the")) return line;
  return words.filter((_, i) => i !== at).join(" ");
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

// An automatic name made before the kind of street was dropped, brought up to
// date from the name alone: "Conv. - 15% - 9 Elm Court (2)" -> "Conv. - 15% -
// 9 Elm (2)". A typed name, or one that is already right, comes back as it is.
const STREET_RE = new RegExp(String.raw`^((?:` + TYPES + String.raw`) - \d+(?:\.\d+)?%(?: LTV)? - )([^,]+?)(` + SUFFIX + ")$");
export function currentAutoName(name) {
  const m = STREET_RE.exec(String(name || ""));
  return m ? m[1] + streetLine(m[2]) + m[3] : name;
}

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
