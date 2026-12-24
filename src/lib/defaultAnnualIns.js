// Default homeowners insurance until a figure is typed (Christo 2026-10-27):
// condos carry a walls-in HO-6 policy, $75/mo flat; everything else runs
// 0.25% of the price a year (an $600K home ≈ the old $125/mo), floor $100/mo.
// Whole-dollar monthly figure.
export function defaultAnnualIns(price, propType) {
 if (propType === "Condo") return 900;
 return Math.max(100, Math.round((price || 0) * 0.0025 / 12)) * 12;
}
