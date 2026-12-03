// Home insurance by area (California): one place for the rules the Payment
// Breakdown line, the Side Notes card and the public map all read.
//
// The figures come from src/data/caHomeInsurance.js (the Department of
// Insurance's ZIP report, loaded on demand: it is ~130 KB) and the fire zone
// from /api/fire-zone (CAL FIRE's Fire Hazard Severity Zones at the address).

/** CAL FIRE hazard classes: 0 = not in a zone. */
export const FIRE_ZONES = { 0: "Not in a zone", 1: "Moderate", 2: "High", 3: "Very High" };

/** Share of the ZIP's homes the insurers themselves score high or extreme wildfire risk. */
export function highRiskPct(ins) {
  const r = ins?.risk;
  return r ? r[3] + r[4] : null;
}

/**
 * Plain verdict for how hard the home is likely to be to insure.
 * Hard: a Very High zone, or a quarter of the ZIP's homes high / extreme.
 * Shop early: a High or Moderate zone, or a tenth of the ZIP high / extreme.
 * zone is null when it is not known (no street address yet).
 */
export function insuranceVerdict(zone, ins) {
  const hi = highRiskPct(ins) ?? 0;
  if (zone === 3 || hi >= 25) return { level: "hard", label: "Hard to insure",
    text: "Get quotes in the first week of escrow, before removing the contingency. If no insurer will write it, the FAIR Plan plus a wrap policy is the fallback. It costs more and covers less." };
  if (zone === 1 || zone === 2 || hi >= 10) return { level: "shop", label: "Shop early",
    text: "Most insurers still write here, but some won't, and quotes vary. Get two or three quotes early in escrow." };
  if (!ins) return null;
  return { level: "easy", label: "Usually straightforward",
    text: "Insurers rate almost every home here negligible or low wildfire risk. A normal quote during escrow should do." };
}

/** The ZIP's cost per $1,000 of dwelling coverage, applied to this home's coverage. */
export function estimateForCoverage(ins, coverage) {
  const c = Number(coverage);
  if (!ins?.per1k || !(c > 0)) return null;
  return Math.round((ins.per1k * c) / 1000);
}

/** Percent the ZIP's average rose from its first year on file to its last. */
export function insuranceTrendPct(ins) {
  const ys = Object.keys(ins?.byYear || {}).map(Number).sort((a, b) => a - b);
  if (ys.length < 2) return null;
  const first = ins.byYear[ys[0]], last = ins.byYear[ys[ys.length - 1]];
  return first > 0 ? { pct: Math.round((last / first - 1) * 100), from: ys[0], to: ys[ys.length - 1] } : null;
}

/** California, by the scenario's state field (name or code). */
export function isCalifornia(state) {
  const s = String(state || "").trim().toLowerCase();
  return s === "california" || s === "ca";
}

let dataPromise = null;
/** Loads the ZIP table once (its own chunk). */
export function loadInsuranceData() {
  if (!dataPromise) dataPromise = import("../data/caHomeInsurance.js").catch((e) => { dataPromise = null; throw e; });
  return dataPromise;
}

const zoneCache = new Map();
/**
 * CAL FIRE zone for a street address, through our own API (the visitor's IP
 * never reaches the state's servers). Resolves { zone, label, area } or null
 * when the address can't be placed.
 */
export function fetchFireZone(address) {
  const key = String(address || "").trim().toLowerCase();
  if (key.length < 8) return Promise.resolve(null);
  if (!zoneCache.has(key)) {
    zoneCache.set(key, fetch("/api/fire-zone", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address }),
    }).then((r) => (r.ok ? r.json() : null)).then((j) => (j && Number.isInteger(j.zone) ? j : null))
      .catch(() => { zoneCache.delete(key); return null; }));
  }
  return zoneCache.get(key);
}
