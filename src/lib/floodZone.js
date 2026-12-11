// FEMA's flood zone at the property: one place for what a zone means, read by
// /api/flood-zone, Payment Breakdown's Insurance line and the Side Notes card.
// The zones are FEMA's National Flood Hazard Layer.
//
// The address is placed on its street, not on the building, and flood lines
// are drawn a few feet wide: a beach house can read "minimal" from the road.
// So the lookup also asks what lies within NEAR_M of the point, and a high
// risk zone that close is said out loud ("near").

export const NEAR_M = 50; // meters, about 160 feet

const isHigh = (f) => f?.SFHA_TF === "T";
const isCoastal = (f) => /^V/i.test(f?.FLD_ZONE || "");
const code = (f) => String(f?.FLD_ZONE || "").trim().toUpperCase();

/**
 * at / around: FEMA's attributes ({ FLD_ZONE, ZONE_SUBTY, SFHA_TF }) for the
 * areas at the point and within NEAR_M of it.
 * -> { kind, zone, near }, kind one of coastal | high | near | levee |
 * moderate | minimal | unstudied | unmapped.
 */
export function classifyFlood(at, around = []) {
  const here = (at || []).filter((f) => code(f));
  const worst = (list) => list.find((f) => isHigh(f) && isCoastal(f)) || list.find(isHigh) || null;
  const high = worst(here);
  if (high) return { kind: isCoastal(high) ? "coastal" : "high", zone: code(high), near: null };
  const close = worst(around || []);
  const f = here[0];
  const zone = f ? code(f) : null;
  if (close) return { kind: "near", zone, near: code(close) };
  if (!f) return { kind: "unmapped", zone: null, near: null };
  if (zone === "D") return { kind: "unstudied", zone, near: null };
  if (zone !== "X") return { kind: "unmapped", zone: null, near: null }; // open water, area not included
  const sub = here.map((x) => String(x.ZONE_SUBTY || "").toUpperCase()).join(" | ");
  if (/LEVEE/.test(sub)) return { kind: "levee", zone, near: null };
  if (/PCT/.test(sub)) return { kind: "moderate", zone, near: null };
  return { kind: "minimal", zone, near: null };
}

const NOT_COVERED = "Homeowner's insurance does not cover flood.";
/**
 * What the app says for a lookup answer. tone: high | watch | none | unknown.
 * chip is the few words on the closed Insurance row (only where a lender is
 * likely to ask for a policy), label the pill, text the sentence under it.
 */
export function floodSummary(flood) {
  switch (flood?.kind) {
    case "coastal": return { tone: "high", chip: "Flood zone", label: `${flood.zone} · coastal high risk`,
      text: "Most mortgages require flood insurance here. It is a separate policy, not in the figures above. Get a flood quote early in escrow." };
    case "high": return { tone: "high", chip: "Flood zone", label: `${flood.zone} · high risk`,
      text: "Most mortgages require flood insurance here. It is a separate policy, not in the figures above. Get a flood quote early in escrow." };
    case "near": return { tone: "watch", chip: "Check flood", label: `Next to zone ${flood.near}`,
      text: `A high risk flood zone (${flood.near}) starts within about 160 feet of where this address is placed. If the building is in it, most mortgages require flood insurance, a separate policy. The lender's flood determination decides.` };
    case "levee": return { tone: "watch", chip: null, label: "Behind a levee",
      text: `A levee lowers the risk here, so lenders don't usually require flood insurance. ${NOT_COVERED}` };
    case "moderate": return { tone: "watch", chip: null, label: "Moderate risk",
      text: `Outside the high risk zones, so lenders don't usually require flood insurance. ${NOT_COVERED}` };
    case "minimal": return { tone: "none", chip: null, label: "Minimal risk", text: null };
    case "unstudied": return { tone: "unknown", chip: null, label: "Zone D · not studied", text: null };
    case "unmapped": return { tone: "unknown", chip: null, label: "Not on FEMA's map", text: null };
    default: return null;
  }
}

const cache = new Map();
/**
 * Flood zone for a street address, through our own API (the visitor's IP never
 * reaches FEMA). Resolves { kind, zone, near }, { error: "not_found" } when
 * the address can't be placed, or { error: "no_answer" } when FEMA doesn't
 * answer (not kept, so the next look tries again).
 */
export function fetchFloodZone(address) {
  const key = String(address || "").trim().toLowerCase();
  if (key.length < 8) return Promise.resolve(null);
  if (!cache.has(key)) {
    const miss = () => { cache.delete(key); return { error: "no_answer" }; };
    cache.set(key, fetch("/api/flood-zone", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address }),
    }).then((r) => (r.ok ? r.json() : null))
      .then((j) => (j?.kind ? j : j?.error === "not_found" ? { error: "not_found" } : miss()))
      .catch(miss));
  }
  return cache.get(key);
}
