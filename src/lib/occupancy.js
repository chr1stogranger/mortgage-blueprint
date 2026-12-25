// src/lib/occupancy.js: who lives in the home, off `loanPurpose`.
//
// A refinance's loanPurpose was only ever "Refi Rate/Term" or "Refi Cash-Out",
// both a primary home (Chris 2026-12-24: a second home's prebuilt refinance read
// "Primary (R/T)"). A second home or a rental has its own value; refiPurpose
// still says rate and term or cash-out.

export const REFI_SECOND = "Refi 2nd Home";
export const REFI_INVESTMENT = "Refi Investment";

/** A refinance's occupancy: "primary" | "second" | "investment". */
export const refiOccupancyOf = (loanPurpose) => (loanPurpose === REFI_SECOND ? "second" : loanPurpose === REFI_INVESTMENT ? "investment" : "primary");
/** The loanPurpose of a rate and term refinance on a home used this way. */
export const refiPurposeFor = (occupancy) => (occupancy === "second" ? REFI_SECOND : occupancy === "investment" ? REFI_INVESTMENT : "Refi Rate/Term");
export const isInvestmentPurpose = (loanPurpose) => loanPurpose === "Purchase Investment" || loanPurpose === REFI_INVESTMENT;
/** "second", "investment" or "" (primary, or it does not say), out of a file's own words. */
export const occupancyIn = (text) => (/invest|rental|non[\s_-]*owner/i.test(text || "") ? "investment" : /2nd|second|vacation/i.test(text || "") ? "second" : "");
/** Any loanPurpose that says a primary home, or nothing. */
export const isPrimaryPurpose = (loanPurpose) => !occupancyIn(loanPurpose);
/** The same home on a purchase, for a scenario switched from refinance to purchase. */
export const purchasePurposeOf = (loanPurpose) => (loanPurpose === REFI_SECOND ? "Purchase 2nd Home" : loanPurpose === REFI_INVESTMENT ? "Purchase Investment" : loanPurpose);
