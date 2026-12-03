// A pillar that clears while the Pre-Qualified house is off screen (Chris
// 2026-12-02, LLM council follow-up to moving the house under Monthly
// Payment). The top bar's pillar chip pulses for a few seconds and a tap on it
// goes to the house, which holds the new stage until it is on screen
// (components/PillarHouse.jsx). Pure helpers; UnifiedHeader owns the state.

// How long the chip pulses and a tap goes straight to the house.
export const PULSE_MS = 8000;
// After a file, scenario or loan purpose changes, pillar changes inside this
// window are the new file loading, not someone clearing a pillar.
export const SETTLE_MS = 1500;

// Indexes of the pillars that were not cleared in `prev` and are in `next`.
// Lists of different lengths (purchase has five, a refinance three) are
// different files: nothing is newly cleared.
export function newlyCleared(prev, next) {
  if (!Array.isArray(prev) || !Array.isArray(next) || prev.length !== next.length) return [];
  const out = [];
  for (let i = 0; i < next.length; i++) if (next[i] && !prev[i]) out.push(i);
  return out;
}

// The share of a box's height inside the viewport, 0 to 1. The house counts as
// on screen from 0.35, the same line its own IntersectionObserver uses.
export const HOUSE_SEEN = 0.35;
export function visibleShare(rect, viewportH) {
  if (!rect || !(rect.height > 0) || !(viewportH > 0)) return 0;
  const shown = Math.min(rect.bottom, viewportH) - Math.max(rect.top, 0);
  return Math.max(0, Math.min(1, shown / rect.height));
}

// What the phone's status pill reads while it pulses: it says where a tap goes.
// Kept as short as "2/5 Pillars": a longer pill pushed the Cash Close and
// Payment labels beside it into each other (Chris 2026-12-02).
export function pulseLabel(allCleared) {
  return allCleared ? "View home" : "View house";
}
