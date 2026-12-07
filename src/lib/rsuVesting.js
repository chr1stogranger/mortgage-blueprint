// Stock vesting (RSU) rows: how the grant vests and how far ahead the vesting
// schedule runs (Chris 2026-12-06). Neither changes the qualifying figure;
// they decide whether the income can be used at all, and with which investor.
//
// Rules are Fannie Mae Selling Guide B3-3.3-07 (updated 2026-10-07):
//   - Time-based: at least 12 months of history from the current employer. A
//     one-time grant must show vesting continuing at least 3 years from the
//     application; recurring grants need no continuance shown.
//   - Performance-based: 2 years of history recommended; 12 to 24 months can
//     work with offsetting factors (future vesting at or above past vesting
//     for 24+ months, or 5 years of stock income from any employer).
// Jumbo investors write their own rules on both questions: never state one
// here as if it were theirs.

export const RSU_VEST_OPTIONS = [
  { value: "time", label: "Time-based" },
  { value: "performance", label: "Performance-based" },
];

export const RSU_GRANT_OPTIONS = [
  { value: "one-time", label: "One-time" },
  { value: "recurring", label: "Recurring" },
];

/** Years of vesting left on the schedule; 4 means four or more. */
export const RSU_YEARS_LEFT = [1, 2, 3, 4];

export const rsuYearsLabel = (n) => (n >= 4 ? "4+ yrs" : n === 1 ? "1 yr" : `${n} yrs`);

/** Short tag for the employer row ("time-based · one-time · 3 yrs left"), or "". */
export function rsuTag({ rsuVest, rsuGrant, rsuYearsLeft } = {}) {
  const parts = [];
  if (rsuVest === "time") parts.push("time-based");
  if (rsuVest === "performance") parts.push("performance-based");
  if (rsuGrant === "one-time") parts.push("one-time");
  if (rsuGrant === "recurring") parts.push("recurring");
  if (rsuYearsLeft) parts.push(`${rsuYearsLabel(rsuYearsLeft)} left`);
  return parts.join(" · ");
}

/**
 * What the answers mean for qualifying: { tone: "ok" | "warn" | "info",
 * label, text }, or null until how it vests is picked. One-time vs recurring
 * matters only for a time-based grant: Fannie asks a one-time grant to show
 * 3 years of scheduled vesting and a recurring one to show none.
 */
export function rsuCheck({ rsuVest, rsuGrant, rsuYearsLeft } = {}) {
  const years = Number(rsuYearsLeft) || 0;
  const jumbo = "Jumbo investors set their own rules, so check the investor's guidelines.";
  if (rsuVest === "time") {
    if (rsuGrant === "recurring") {
      return { tone: "ok", label: "RSU · recurring", text: `Fannie Mae: a recurring time-based grant doesn't need future vesting shown, unless there is reason to think it may stop. Needs 12 months of history at this employer. ${jumbo}` };
    }
    const recurringAside = rsuGrant === "one-time" ? "" : " A grant that renews every year doesn't need it shown.";
    if (!years) {
      return { tone: "info", label: "RSU · time-based", text: `Add how many years the vesting schedule runs. Fannie Mae: a one-time time-based grant needs vesting scheduled at least 3 years from the application.${recurringAside} ${jumbo}` };
    }
    if (years < 3) {
      return { tone: "warn", label: "RSU · under 3 years", text: `Fannie Mae: a one-time time-based grant needs vesting scheduled at least 3 years from the application. This one runs ${rsuYearsLabel(years)}.${recurringAside} ${jumbo}` };
    }
    return { tone: "ok", label: "RSU · 3+ years", text: `Time-based, vesting ${rsuYearsLabel(years)} out: meets Fannie Mae's 3 years of scheduled vesting for a one-time grant. Needs 12 months of history at this employer. ${jumbo}` };
  }
  if (rsuVest === "performance") {
    return { tone: "info", label: "RSU · performance-based", text: `Fannie Mae recommends 2 years of history, one-time or recurring. 12 to 24 months can work with offsetting factors: future vesting at or above past vesting for 24+ months, or 5 years of stock income from any employer. ${jumbo}` };
  }
  return null;
}
