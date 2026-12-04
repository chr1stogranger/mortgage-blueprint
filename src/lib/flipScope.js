// ─── Fix & Flip scope of work and draw schedule (Chris 2026-12-04) ──────────
// The rehab budget as lenders want it: line items by trade, labor and
// materials apart, a contingency line, and the draws the lender pays them out
// in. Pure helpers; the Flip Deal tab's Scope of Work step draws them, the
// engine (lib/flip.js) reads the draws for interest charged only on money
// drawn, and the lender email lists the totals.
//
// Where the shape comes from:
//   • Kiavi's scope-of-work guide (2026): about 20 divisions in build order,
//     each line with a cost, labor and materials split where possible, a
//     contingency line of 5 to 10% of the budget, draws taken from the
//     divisions and paid after an inspection. A lump sum ("Kitchen remodel:
//     $25,000") gets sent back: an inspector can't tell how much of it is done.
//   • Park Place's Exhibit B repair budget (2024): description and total per
//     line, plus a project summary: square footage added, footprint change,
//     permits in place, third-party general contractor, the plan in words.
//   • Nextres (Dec 2026, 299 Franconia): a line-item budget and scope of work
//     are required; soft costs and contingency are each capped at 10% of the
//     budget; a budget of $150K or more needs a feasibility review; no draw
//     before the city inspection for that phase passes.
//   • LendSure (Dec 2026): the holdback is set from the scope of work; draws
//     in-house, inspected by the firm that reviewed it, no receipts.
//
// Nothing here invents a cost. An empty scope is an empty scope, and the
// rehab budget stays whatever was typed until the first line has a figure.

/** Draw phases, in build order. Each division pays out in one of them. */
export const SOW_PHASES = Object.freeze([
  { n: 1, label: "Plans, permits & demo" },
  { n: 2, label: "Structure & rough-ins" },
  { n: 3, label: "Insulation & drywall" },
  { n: 4, label: "Finishes" },
  { n: 5, label: "Exterior & final" },
]);

/**
 * Kiavi's divisions in build order. `soft` lines count toward the soft-cost
 * cap; `spread` lines (general conditions) are paid out across every draw.
 */
export const SOW_DIVISIONS = Object.freeze([
  { key: "plans", label: "Plans & permits", phase: 1, soft: true, hint: "Architect, engineer, permit and inspection fees" },
  { key: "demo", label: "Demolition & abatement", phase: 1, hint: "Interior demo, hazmat, debris haul-off" },
  { key: "general", label: "General conditions", phase: 1, soft: true, spread: true, hint: "Dumpsters, portable toilet, temp power, supervision, final clean" },
  { key: "foundation", label: "Foundation & concrete", phase: 2, hint: "Footings, slab repair, crawlspace" },
  { key: "framing", label: "Framing & structural", phase: 2, hint: "Structural repair, walls, subfloor" },
  { key: "roof", label: "Roofing & gutters", phase: 2, hint: "Tear-off and replace, flashing, gutters" },
  { key: "windows", label: "Windows & exterior doors", phase: 2, hint: "Count and type, e.g. 14 double-hung vinyl" },
  { key: "plumbing", label: "Plumbing", phase: 2, hint: "Rough-in, water heater, fixtures" },
  { key: "electrical", label: "Electrical", phase: 2, hint: "Panel, rough-in wiring, fixtures" },
  { key: "hvac", label: "HVAC", phase: 2, hint: "System, ductwork" },
  { key: "insulation", label: "Insulation", phase: 3, hint: "Walls, attic, crawlspace" },
  { key: "drywall", label: "Drywall", phase: 3, hint: "Hang, tape, texture" },
  { key: "flooring", label: "Flooring", phase: 4, hint: "Square feet and material" },
  { key: "tile", label: "Tile", phase: 4, hint: "Bath tile, kitchen backsplash" },
  { key: "cabinets", label: "Cabinets & millwork", phase: 4, hint: "Cabinets, counters, trim, doors" },
  { key: "finishes", label: "Kitchen & bath finishes", phase: 4, hint: "Fixtures, hardware, appliances" },
  { key: "paint", label: "Interior paint", phase: 4, hint: "Walls, ceilings, trim" },
  { key: "exterior", label: "Exterior paint & siding", phase: 5, hint: "Paint, siding, trim" },
  { key: "site", label: "Landscaping & site work", phase: 5, hint: "Grading, sod, driveway, fencing" },
  { key: "other", label: "Other", phase: 4, hint: "Anything that fits nowhere else" },
]);
const DIV = Object.fromEntries(SOW_DIVISIONS.map((d) => [d.key, d]));
export const sowDivision = (key) => DIV[key] || DIV.other;

/** A soft-cost or contingency share over this is past Nextres' cap. */
export const SOW_CAP_PCT = 10;
/** One line holding more than this share of the work reads as a lump sum. */
export const SOW_LUMP_SHARE = 0.5;
// "Kitchen remodel: $18,000" (Kiavi's example of a line that comes back).
const VAGUE = /\b(remodel|renovat\w*|rehab|update|upgrade|misc\w*|everything|repairs?)\b/i;
const VAGUE_AT = 10000;
/** Nextres: a budget this size or more needs a feasibility review. */
export const SOW_FEASIBILITY_AT = 150000;

export const SOW_YES_NO = ["Yes", "No"];
export const SOW_PERMITS = ["Yes", "No", "N/A"];

/** Park Place's project summary questions, plus the property's condition. */
export const FLIP_CONDITIONS = Object.freeze([
  { value: "livable", label: "Livable, cosmetic work" },
  { value: "needs", label: "Needs major systems" },
  { value: "gut", label: "Full gut to the studs" },
  { value: "lot", label: "Foundation only, or a vacant lot" },
]);

const money = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const oneOf = (v, list) => (list.includes(v) ? v : "");

let seq = 0;
/** A fresh line id (unique enough within one scenario). */
export const newLineId = () => `l${Date.now().toString(36)}${(seq++).toString(36)}`;

export const SOW_DEFAULTS = Object.freeze({
  lines: Object.freeze([]),  // [{ id, div, desc, labor, material, phase }]
  contPct: 10,               // contingency, % of the line items (Kiavi: 5–10%)
  addSqft: "",               // Park Place: adding square footage? Yes / No
  sqft: null,                // ...how much
  footprint: "",             // change to the building footprint? Yes / No
  permits: "",               // permits in place? Yes / No / N/A
  gc: "",                    // third-party general contractor? Yes / No
  gcName: "",
  gcContact: "",
});

/** Whatever was saved → a complete, safe scope of work. */
export function normalizeSow(v) {
  const s = v && typeof v === "object" ? v : {};
  const lines = Array.isArray(s.lines) ? s.lines.slice(0, 120).map((r, i) => {
    const o = r && typeof r === "object" ? r : {};
    const phase = Math.round(Number(o.phase));
    return {
      id: typeof o.id === "string" && o.id ? o.id.slice(0, 40) : `l${i}`,
      div: DIV[o.div] ? o.div : "other",
      desc: text(o.desc, 300),
      labor: money(o.labor),
      material: money(o.material),
      // A draw picked by hand; blank follows the division.
      phase: phase >= 1 && phase <= SOW_PHASES.length ? phase : null,
    };
  }) : [];
  const cont = Number(s.contPct);
  const sqft = money(s.sqft);
  return {
    lines,
    contPct: s.contPct !== null && s.contPct !== "" && Number.isFinite(cont) && cont >= 0 && cont <= 50 ? cont : SOW_DEFAULTS.contPct,
    addSqft: oneOf(s.addSqft, SOW_YES_NO),
    sqft: sqft == null ? null : Math.round(sqft),
    footprint: oneOf(s.footprint, SOW_YES_NO),
    permits: oneOf(s.permits, SOW_PERMITS),
    gc: oneOf(s.gc, SOW_YES_NO),
    gcName: text(s.gcName, 120),
    gcContact: text(s.gcContact, 160),
  };
}

const usd0 = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
export const lineTotal = (l) => (l.labor || 0) + (l.material || 0);
export const linePhase = (l) => l.phase || sowDivision(l.div).phase;

/**
 * The budget: line items, contingency on top, by division, and what a lender
 * would push back on.
 */
export function sowTotals(sowIn) {
  const sow = normalizeSow(sowIn);
  const priced = sow.lines.filter((l) => lineTotal(l) > 0);
  const lines = priced.reduce((a, l) => a + lineTotal(l), 0);
  const labor = priced.reduce((a, l) => a + (l.labor || 0), 0);
  const material = priced.reduce((a, l) => a + (l.material || 0), 0);
  const soft = priced.filter((l) => sowDivision(l.div).soft).reduce((a, l) => a + lineTotal(l), 0);
  const contingency = (lines * sow.contPct) / 100;
  const total = lines + contingency;
  const byDiv = SOW_DIVISIONS.map((d) => {
    const rows = sow.lines.filter((l) => l.div === d.key);
    return { ...d, rows, total: rows.reduce((a, l) => a + lineTotal(l), 0) };
  }).filter((d) => d.rows.length);
  const flags = [];
  if (priced.length) {
    if (total > 0 && soft / total > SOW_CAP_PCT / 100 + 1e-9) {
      flags.push({ key: "soft", tone: "orange", text: `Soft costs (plans, permits, general conditions) are ${Math.round((soft / total) * 1000) / 10}% of the budget. Nextres caps them at ${SOW_CAP_PCT}%.` });
    }
    if (sow.contPct > SOW_CAP_PCT) {
      flags.push({ key: "cont", tone: "orange", text: `Contingency is ${sow.contPct}%. Most lenders cap it at ${SOW_CAP_PCT}%.` });
    } else if (sow.contPct === 0) {
      flags.push({ key: "nocont", tone: "orange", text: "No contingency line. Lenders expect 5 to 10% for what turns up during demo." });
    }
    const lumps = priced.filter((l) => !sowDivision(l.div).spread
      && ((priced.length > 1 && lineTotal(l) / lines > SOW_LUMP_SHARE) || (VAGUE.test(l.desc) && lineTotal(l) >= VAGUE_AT)));
    for (const l of lumps) {
      flags.push({ key: `lump-${l.id}`, tone: "orange", text: `"${l.desc || sowDivision(l.div).label}" is ${usd0(lineTotal(l))} in one line. Break it into pieces an inspector can walk in and check (cabinets, counters, fixtures), or the draw waits.` });
    }
    const vague = priced.filter((l) => !l.desc.trim());
    if (vague.length) {
      flags.push({ key: "desc", tone: "orange", text: `${vague.length} line${vague.length === 1 ? " has" : "s have"} no description. Say what and how much ("Replace 14 double-hung vinyl windows").` });
    }
    if ((sow.addSqft === "Yes" || sow.footprint === "Yes") && !priced.some((l) => l.div === "plans")) {
      flags.push({ key: "plans", tone: "orange", text: "Adding square footage or changing the footprint needs plans and permits. Add a Plans & permits line." });
    }
    if (total >= SOW_FEASIBILITY_AT) {
      flags.push({ key: "feas", tone: "blue", text: `A budget of $${(SOW_FEASIBILITY_AT / 1000).toFixed(0)}K or more gets a feasibility review at Nextres (budget, plans and permits): order it early.` });
    }
  }
  return { lines, labor, material, soft, contPct: sow.contPct, contingency, total, count: priced.length, byDiv, flags };
}

/**
 * The draws. With line items, one draw per phase that has work in it; general
 * conditions and contingency are spread across them by size. With only a
 * budget, `count` equal draws. Each draw is what the lender pays (its share of
 * the rehab) and the month it is expected, spread evenly over `rehabMonths`.
 */
export function flipDraws({ sow: sowIn, rehab, fundPct = 100, rehabMonths, count = 4 }) {
  const sow = normalizeSow(sowIn);
  const t = sowTotals(sow);
  const share = Math.max(0, Math.min(100, Number(fundPct) || 0)) / 100;
  const span = Math.max(1, Math.round(Number(rehabMonths) || 1));
  let parts;
  if (t.count) {
    const direct = SOW_PHASES.map((p) => ({ ...p, items: [], amount: 0 }));
    let spread = t.contingency;
    for (const l of sow.lines) {
      const amt = lineTotal(l);
      if (!(amt > 0)) continue;
      if (sowDivision(l.div).spread && !l.phase) { spread += amt; continue; }
      const p = direct[linePhase(l) - 1];
      p.amount += amt;
      p.items.push(l.desc || sowDivision(l.div).label);
    }
    const base = direct.reduce((a, p) => a + p.amount, 0);
    parts = direct.filter((p) => p.amount > 0).map((p) => ({
      label: p.label, items: p.items, budget: p.amount + (base > 0 ? (spread * p.amount) / base : 0),
    }));
    if (!parts.length && spread > 0) parts = [{ label: "General conditions", items: [], budget: spread }];
  } else {
    const R = Number(rehab) || 0;
    if (!(R > 0)) return [];
    const n = Math.max(1, Math.min(10, Math.round(count) || 4));
    parts = Array.from({ length: n }, (_, i) => ({ label: `Draw ${i + 1}`, items: [], budget: R / n }));
  }
  const n = parts.length;
  return parts.map((p, i) => ({
    n: i + 1, label: p.label, items: p.items, budget: p.budget,
    amount: p.budget * share,
    month: Math.max(1, Math.round(((i + 1) * span) / n)),
  }));
}

/**
 * Interest month by month when the lender charges only on money drawn: the
 * advance from closing, each draw from the month it funds. Interest-only, so
 * nothing amortizes.
 */
export function drawnInterest({ base, draws, rate, months }) {
  const r = (Number(rate) || 0) / 100 / 12;
  const hold = Math.max(0, Math.round(Number(months) || 0));
  let carried = 0;
  const byMonth = [];
  for (let m = 1; m <= hold; m++) {
    const bal = (Number(base) || 0) + (draws || []).filter((d) => d.month <= m).reduce((a, d) => a + d.amount, 0);
    byMonth.push(bal * r);
    carried += bal * r;
  }
  return { carried, first: byMonth[0] || (Number(base) || 0) * r, byMonth };
}
