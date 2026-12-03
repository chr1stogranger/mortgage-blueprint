// How mortgage insurance comes off, by loan type (Chris 2026-12-03). One
// source for the Payment Breakdown's "When it comes off" line and the Side
// Notes mortgage insurance card.
//
// Conventional: the Homeowners Protection Act plus Fannie Mae / Freddie Mac
// servicing rules. FHA: HUD Mortgagee Letter 2013-04 (case numbers assigned on
// or after June 3, 2013). USDA: the annual fee runs the life of the loan.
//
//   kind       "pmi" | "mip" | "usda"
//   ltv        loan to value at closing (0.95)
//   termYears  30
//
// Returns { summary, rules: [{ head, body, common? }] }, or null for no
// monthly MI. `common` marks the way most people actually get rid of it
// (Chris 2026-12-03: refinancing once there is 20% equity).
export function miRemoval({ kind, ltv = 0, termYears = 30 } = {}) {
  const half = Math.round((Number(termYears) || 30) / 2);
  if (kind === "pmi") {
    return {
      summary: "Ends on its own at 78% of the original value (22% equity). You can ask to remove it at 80% (20% equity).",
      rules: [
        { head: "Refinance at 20% equity", common: true, body: "Once the home is worth enough that you have 20% equity, refinancing into a new conventional loan drops PMI: the new loan at 80% of today's value or less has none. Rising values plus the payments you've made often get there years before the schedule does." },
        { head: "Ends on its own at 78%", body: "When the balance reaches 78% of the original value on the regular payment schedule (22% equity), the servicer drops PMI automatically, as long as payments are current." },
        { head: "Ask to remove it at 80%", body: "At 80% of the original value (20% equity) you can ask in writing. The servicer looks for a good payment history (no payment 30 days late in the last year, none 60 days late in the last two), no second loan on the home, and may order an appraisal to show the value hasn't dropped. Extra principal gets you there sooner." },
        { head: "Higher value, after 2 years", body: "If the home has gone up in value, a new appraisal can take it off early: 75% of the new value once the loan is 2 to 5 years old, 80% after 5 years. Improvements you've made can count toward the new value." },
        { head: `Halfway point`, body: `Whatever the balance, PMI ends the month after the loan's midpoint (year ${half} on a ${Number(termYears) || 30}-year loan) if payments are current. It is the Homeowners Protection Act's backstop, and it mostly matters on interest-only or modified loans that are still above 78% by then.` },
      ],
    };
  }
  if (kind === "mip") {
    const life = (Number(ltv) || 0) > 0.90;
    return {
      summary: life
        ? "Under 10% down, FHA mortgage insurance stays for the life of the loan. Refinancing out of FHA is the way to remove it."
        : "With 10% or more down, FHA mortgage insurance comes off after 11 years.",
      rules: [
        { head: "Under 10% down: life of the loan", body: "With a loan over 90% of the value at closing, the annual MIP stays for as long as the FHA loan does. Paying the balance down does not remove it." },
        { head: "10% or more down: 11 years", body: "With a loan at or under 90% of the value at closing, the annual MIP comes off after 11 years of payments." },
        { head: "Refinance at 20% equity", common: true, body: "Refinance into a conventional loan once there is enough equity: at 20% equity the new loan has no PMI at all, and with less it carries PMI that does come off." },
        { head: "Upfront MIP", body: "The 1.75% upfront premium financed into the loan is not refunded on a payoff or sale. Refinance into a new FHA loan within 3 years and part of it is credited." },
        { head: "FHA loans from before June 3, 2013", body: "Older FHA loans follow the old rule: MIP comes off at 78% of the original value once at least 5 years of payments are made." },
      ],
    };
  }
  if (kind === "usda") {
    return {
      summary: "The USDA annual fee stays for the life of the loan. Refinancing into a conventional loan is the way to remove it.",
      rules: [
        { head: "Life of the loan", body: "The annual fee (0.35% a year) stays as long as the USDA loan does; paying it down does not remove it." },
        { head: "Refinance at 20% equity", common: true, body: "Refinance into a conventional loan once there is enough equity: at 20% equity there is no PMI at all." },
        { head: "Upfront guarantee fee", body: "The 1% upfront fee financed into the loan is not refunded." },
      ],
    };
  }
  return null;
}

/** The kind of monthly MI a loan type carries: what miRemoval takes. */
export const miKindOf = (loanType) => (loanType === "Conventional" ? "pmi" : loanType === "FHA" ? "mip" : loanType === "USDA" ? "usda" : "none");
