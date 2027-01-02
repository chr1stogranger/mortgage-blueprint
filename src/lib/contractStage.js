// Is this file in contract? (Chris 2027-01-01: the settlement statement reader
// "should really only be here when they're actually in contract. Not when
// you're just shopping and preapproved.")
//
//   live      the client's loan in process (`live_loan`, which Ops writes only
//             from Loan Setup on, never for a lead or a pre-approval), for the
//             same kind of loan as the scenario. A funded loan is over: a past
//             client shopping again is shopping.
//   ratified  the contract date typed in Side Notes.
const FUNDED = new Set(["LOAN_FUNDED", "BROKER_CHECK_RECEIVED", "COMMISSION_PAID"]);

export function inContract({ live = null, isRefi = false, ratified = "" } = {}) {
  if (ratified) return true;
  if (!live?.stage || FUNDED.has(live.stage)) return false;
  return !live.purpose || (live.purpose === "refinance") === !!isRefi;
}

/**
 * What the strip on top of Costs shows: "full" (the reader and the switch),
 * "shared" (only the This scenario | All scenarios switch, so sharing that is
 * on can be turned off), or "" (nothing). Fees already read from a statement,
 * and a read under way, keep it whole. The Pricing tab always has the reader.
 */
export function costsStrip({ contract = false, fromStatement = false, busy = false, shared = false } = {}) {
  return contract || fromStatement || busy ? "full" : shared ? "shared" : "";
}
