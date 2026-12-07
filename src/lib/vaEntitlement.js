// src/lib/vaEntitlement.js
//
// VA entitlement: how much a veteran can borrow with nothing down, and what a
// price above that needs as a down payment (Chris 2026-12-06). Rules read
// from va.gov on 2026-12-06 (eligibility page updated 2026-09-22, loan limits
// page updated 2025-08-12); spec in .claude/mockups/va-entitlement-residual-SPEC.md.
//
//   Full entitlement (never used, or the old VA loan paid off and the home
//   sold, or restored): no VA loan limit, $0 down at any price the lender
//   approves.
//
//   Part in use (old VA loan still open, paid off but home kept and not
//   restored, a foreclosure / short sale VA lost money on, or assumed by a
//   non-veteran):
//     most VA stands behind = 25% × the county's ONE-UNIT conforming limit
//     entitlement left      = that − "Entitlement Charged" on the COE (≥ 0)
//     most with $0 down     = entitlement left × 4
//     down needed at price  = max(0, 25% × price − entitlement left)
//   The last line is what most lenders (the investors) want: guaranty plus
//   down payment covering 25%. It is not VA's own rule.
//
// Loans of $144,000 or less use the $36,000 basic entitlement and another
// guaranty schedule: out of scope, reported as `smallLoan` with no figure.
//
// Pure: no React, no DOM. Never a guess: nothing typed gives no figure.

export const VA_GUARANTY_PCT = 0.25;
export const VA_SMALL_LOAN_MAX = 144000;

export const VA_ELIG_REASONS = Object.freeze(["open", "kept", "loss", "assumed"]);
export const VA_SERVICE_WHO = Object.freeze(["active", "veteran", "guard", "reserve", "spouse"]);

export const DEFAULT_VA_ELIG = Object.freeze({
  status: "full",        // "full" | "partial"
  reason: "",            // "" | "open" | "kept" | "loss" | "assumed"
  charged: null,         // $ "Entitlement Charged" from the COE; null = not typed
  priorLoan: null,       // original amount of the old VA loan, for the estimate
  restoreOnSale: false,  // what-if only, never changes the loan
  coe: "",               // "" | "ordered" | "have"
  service: Object.freeze({ who: "", era: "", months: null, days: null, exception: "" }),
});

const numOrNull = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Merge a persisted object onto the defaults; drops values it does not know. */
export function normalizeVaElig(v) {
  const o = v && typeof v === "object" ? v : {};
  const s = o.service && typeof o.service === "object" ? o.service : {};
  return {
    status: o.status === "partial" ? "partial" : "full",
    reason: VA_ELIG_REASONS.includes(o.reason) ? o.reason : "",
    charged: numOrNull(o.charged),
    priorLoan: numOrNull(o.priorLoan),
    restoreOnSale: !!o.restoreOnSale,
    coe: o.coe === "ordered" || o.coe === "have" ? o.coe : "",
    service: {
      who: VA_SERVICE_WHO.includes(s.who) ? s.who : "",
      era: VA_ERAS.some((e) => e.key === s.era) ? s.era : "",
      months: numOrNull(s.months),
      days: numOrNull(s.days),
      exception: typeof s.exception === "string" ? s.exception : "",
    },
  };
}

/**
 * @param {object} p
 * @param {"full"|"partial"} p.status
 * @param {number|null} p.charged          COE "Entitlement Charged"
 * @param {number|null} p.priorLoan        old VA loan's original amount (estimate only)
 * @param {number|null} p.countyLimit1Unit the county's one-unit conforming limit; null = county not set
 * @param {number} p.price
 * @param {number} p.loanWithFee           base loan + funding fee
 */
export function vaEntitlement({ status, charged, priorLoan, countyLimit1Unit, price, loanWithFee } = {}) {
  const P = Math.max(0, Number(price) || 0);
  if (status !== "partial") {
    return { full: true, maxGuaranty: null, charged: null, chargedIsEstimate: false, left: null, zeroDownMax: null,
      downNeeded: 0, downNeededPct: 0, smallLoan: false, needsCharged: false, needsCounty: false };
  }
  const typed = numOrNull(charged);
  const prior = numOrNull(priorLoan);
  const used = typed !== null ? typed : prior !== null && prior > 0 ? prior * VA_GUARANTY_PCT : null;
  const chargedIsEstimate = typed === null && used !== null;
  const limit = numOrNull(countyLimit1Unit);
  const needsCounty = !(limit > 0);
  const needsCharged = used === null;
  const smallLoan = (Number(loanWithFee) || 0) > 0 && Number(loanWithFee) <= VA_SMALL_LOAN_MAX;
  const maxGuaranty = needsCounty ? null : limit * VA_GUARANTY_PCT;
  const left = maxGuaranty === null || needsCharged ? null : Math.max(0, maxGuaranty - used);
  const zeroDownMax = left === null ? null : left * 4;
  const known = left !== null && !smallLoan;
  const downNeeded = known && P > 0 ? Math.max(0, P * VA_GUARANTY_PCT - left) : null;
  const downNeededPct = downNeeded === null ? null : P > 0 ? (downNeeded / P) * 100 : 0;
  return { full: false, maxGuaranty, charged: used, chargedIsEstimate, left, zeroDownMax,
    downNeeded, downNeededPct, smallLoan, needsCharged, needsCounty };
}

/**
 * The minimum down percent the Blueprint enforces on a VA purchase: the
 * entitlement's figure, rounded up to two places, or 0 when there is none
 * (full entitlement, or not enough typed in to say).
 */
export function vaMinDownPct(ent) {
  if (!ent || ent.full || !(ent.downNeededPct > 0)) return 0;
  return Math.ceil(ent.downNeededPct * 100 - 1e-6) / 100;
}

/* ─── Service check (va.gov eligibility table, read 2026-12-06) ─── */
// Veteran eras, newest first. `need` is days of active service in a row;
// `callUp` is the alternative "full period you were called or ordered to
// active duty" of at least that many days (from 1980 on).
export const VA_ERAS = Object.freeze([
  { key: "1990", label: "Aug 2, 1990 to today", need: 730, needLabel: "24 months in a row", callUp: 90 },
  { key: "1980", label: "Sep 8, 1980 to Aug 1, 1990", need: 730, needLabel: "24 months in a row", callUp: 181 },
  { key: "1975", label: "May 8, 1975 to Sep 7, 1980", need: 181, needLabel: "181 days in a row" },
  { key: "1964", label: "Aug 5, 1964 to May 7, 1975", need: 90, needLabel: "90 days" },
  { key: "1955", label: "Feb 1, 1955 to Aug 4, 1964", need: 181, needLabel: "181 days" },
  { key: "1950", label: "Jun 27, 1950 to Jan 31, 1955", need: 90, needLabel: "90 days" },
  { key: "1947", label: "Jul 26, 1947 to Jun 26, 1950", need: 181, needLabel: "181 days in a row" },
  { key: "1940", label: "Sep 16, 1940 to Jul 25, 1947", need: 90, needLabel: "90 days" },
]);

// Shorter service still counts with one of these discharges.
export const VA_SERVICE_EXCEPTIONS = Object.freeze([
  { key: "hardship", label: "Hardship" },
  { key: "convenience", label: "Convenience of the government" },
  { key: "early", label: "Early out" },
  { key: "rif", label: "Reduction in force" },
  { key: "medical", label: "Medical condition" },
  { key: "disability", label: "Service-connected disability" },
  { key: "oth", label: "Other than honorable" },
]);

const COE_LINE = "The Certificate of Eligibility is what counts.";

/** Total days served: months count as 365 / 12 days, plus any extra days. */
function daysOf(s) {
  const m = numOrNull(s.months), d = numOrNull(s.days);
  if (m === null && d === null) return null;
  return Math.floor((m || 0) * (365 / 12) + (d || 0) + 1e-9);
}

/**
 * @param {{ who, era, months, days, exception }} service
 * @returns {{ key: "meets"|"short"|"exception"|"ask", rule: string, waiting: boolean }}
 *   "ask" with `waiting` means not enough is typed in to say yet.
 */
export function vaServiceCheck(service) {
  const s = service && typeof service === "object" ? service : {};
  const days = daysOf(s);
  // `waiting`: an "ask" only because not enough is typed in yet.
  const out = (key, rule, waiting = false) => ({ key, rule: `${rule} ${COE_LINE}`, waiting });
  if (s.who === "spouse") {
    return out("ask", "A surviving spouse qualifies when receiving DIC, or when the spouse is missing in action or a prisoner of war. VA decides each case.");
  }
  if (s.exception === "oth") {
    return out("ask", "With an other than honorable discharge, VA reviews the service before deciding.");
  }
  let need = null, rule = "", alt = null;
  if (s.who === "active") { need = 90; rule = "Active duty now needs 90 days in a row."; }
  else if (s.who === "guard") { need = 90; rule = "The Guard needs 90 days of active duty (Title 10, or Title 32 with 30 in a row), or 6 creditable years."; alt = 6 * 365; }
  else if (s.who === "reserve") { need = 90; rule = "The Reserve needs 90 days of active duty, or 6 years in the Selected Reserve."; alt = 6 * 365; }
  else if (s.who === "veteran") {
    const era = VA_ERAS.find((e) => e.key === s.era);
    if (!era) return out("ask", "Pick when they served to see the rule.", true);
    need = era.need; alt = null;
    if (era.callUp) {
      const d = daysOf(s);
      if (d !== null && d < need && d >= era.callUp && !s.exception) {
        return out("ask", `Service from ${era.label} needs ${era.needLabel}. Shorter service counts if it was the full period of a call-up of at least ${era.callUp} days.`);
      }
    }
    rule = era.callUp
      ? `Service from ${era.label} needs ${era.needLabel}, or the full call-up of at least ${era.callUp} days.`
      : `Service from ${era.label} needs ${era.needLabel}.`;
  } else {
    return out("ask", "Pick who served to see the rule.", true);
  }
  if (days === null) return out("ask", rule, true);
  // Guard and Reserve: six years also meets it.
  if (days >= need || (alt !== null && days >= alt)) return out("meets", rule);
  if (s.exception && s.exception !== "oth") {
    return out("exception", `${rule} Shorter service can count with this discharge.`);
  }
  return out("short", rule);
}

/** Full | Part in use. Picking Part in use while the fee row says First use
 *  moves the fee to Used before; Exempt is never touched. */
export function pickVaStatus(status, { vaElig, setVaElig, vaUsage, setVaUsage }) {
  setVaElig({ ...normalizeVaElig(vaElig), status });
  if (status === "partial" && vaUsage === "First Use" && setVaUsage) setVaUsage("Subsequent");
}
