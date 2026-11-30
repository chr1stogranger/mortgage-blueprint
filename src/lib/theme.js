// src/lib/theme.js
//
// Mortgage Blueprint theme tokens (CIO audit L-4, first step).
// Single in-repo source of truth for the DARK/LIGHT palettes — matches the
// Brand Kit "Grange" system (adopted 2026-07-17, replacing indigo #6366F1):
// Grange blue #3B6BF5 primary accent (#2B4FCE gradient partner ONLY — never
// a flat fill), navy #0a1120 dark ground / bright-cool light ground, glass
// chrome over the woven-ribbon canvas (see components/AppBackground.jsx).
// Light-mode borders keep Christo's 2026-07-05 contrast pass (darker than
// the old 6% grays so white cards still pop on the cool ground).
//
// FOLLOW-UP (cross-repo): loan-pipeline and realstack-web carry their own
// copies of these tokens. Promoting this file to a shared @realstack/theme
// package needs a publishing strategy (npm vs. workspace) — decide before
// attempting; until then, keep the three repos' palettes in sync manually.

import { backgroundById } from "./backgrounds.js";

// Brand bands: the saturated strip a headline figure sits on, white type.
const BAND_PLAID = { background: backgroundById("plaid").css, backgroundSize: "auto, auto, cover", color: "#fff", boxShadow: "0 6px 20px rgba(11,74,168,0.22)" };
const BAND_BLUEPRINT = { background: "linear-gradient(135deg, #3B6BF5, #2B4FCE)", color: "#fff", boxShadow: "0 6px 20px rgba(59,107,245,0.22)" };
// Thin Plaid edge along the top of a detail card.
export const PLAID_EDGE = "linear-gradient(90deg, #0B4AA8, #0A78CC 45%, #13C4C2)";

export const DARK = {
 bg: "#0a1120", bg2: "#0d1524", card: "#121c30", cardBorder: "rgba(255,255,255,0.08)",
 cardShadow: "0 1px 3px rgba(0,0,0,0.5)", cardHover: "#1a2740",
 accent: "#3B6BF5", accentHover: "#6E90FF", accentDeep: "#2B4FCE", blue: "#3B6BF5",
 // Section banners. Blue stays here because navy would vanish on the navy ground.
 banner: "#3B6BF5",
 // Card heading bands (Payment Breakdown, Closing Costs, Assets…). Dark keeps
 // the blue wash: it already stands out on the navy ground.
 subHead: "linear-gradient(135deg, #3B6BF518, #3B6BF50c)", subHeadText: "#3B6BF5", subHeadBorder: "#3B6BF538", subFoot: "#3B6BF50E",
 green: "#12a150", red: "#e5484d",
 purple: "#8b7bf0", orange: "#d98a0b", cyan: "#38c6c6", pink: "#EC4899", teal: "#38c6c6",
 text: "#EDEDED", textSecondary: "#A1A1A1", textTertiary: "#8A8A8A", // #666 was 3.2:1 on navy; #8A8A8A is 5.4:1 (AA), same value realstack-web uses
 separator: "rgba(255,255,255,0.08)", inputBg: "#162034", inputBorder: "rgba(255,255,255,0.12)",
 headerBg: "rgba(16,24,42,0.88)", tabActiveBg: "rgba(255,255,255,0.08)", tabActiveText: "#EDEDED",
 successBg: "rgba(18,161,80,0.12)", successBorder: "rgba(18,161,80,0.2)",
 errorBg: "rgba(229,72,77,0.12)", errorBorder: "rgba(229,72,77,0.2)",
 warningBg: "rgba(217,138,11,0.12)", warningBorder: "rgba(217,138,11,0.2)",
 ringTrack: "rgba(255,255,255,0.06)", pillBg: "rgba(255,255,255,0.06)",
 // Grange glass surfaces — translucent chrome over the ribbon canvas.
 // Dense data tables/cards stay solid (use `card`); glass is chrome + tiles.
 // Christo 2026-07-21: glass CARDS sit at 50% opaque / 50% see-through —
 // the blueprint canvas is meant to read through them. Walked 75 → 85 → 80
 // → 75 → 50 that day; 50 is the landing point, so don't "restore" 75.
 // Note the banners' legibility rests on the tint layered over this base,
 // NOT on the base alone (see tintOver) — at 50% the base contributes half
 // what it used to, so re-check gold-on-glass text if the tints ever drop.
 // Nav chrome (sideBg/headerBg) stays denser — it overlaps scrolling
 // content, where bleed-through reads as a rendering bug.
 glass: "rgba(18,28,48,0.5)", glassStrong: "rgba(16,24,42,0.5)",
 cardGlass: "rgba(18,28,48,0.5)",
 glassBorder: "rgba(255,255,255,0.10)", sideBg: "rgba(16,24,42,0.88)",
 glassShadow: "0 1px 2px rgba(0,0,0,0.3), 0 18px 40px -14px rgba(0,0,0,0.55)",
};
export const LIGHT = {
 // Contrast pass (Christo 2026-07-05) preserved on the Grange cool ground:
 // borders/separators/inputs stay darker than the old 0.06 grays.
 bg: "#f4f9fc", bg2: "#FFFFFF", card: "#FFFFFF", cardBorder: "rgba(16,27,46,0.12)",
 cardShadow: "0 1px 5px rgba(16,27,46,0.08), 0 0 1px rgba(16,27,46,0.06)", cardHover: "#eff4fa",
 accent: "#3B6BF5", accentHover: "#6E90FF", accentDeep: "#2B4FCE", blue: "#3B6BF5",
 // Section banners: navy, because blue banners disappeared on blue backgrounds
 // (Chris 2026-11-18).
 banner: "#0B2545",
 // Card heading bands: a solid navy tint with navy lettering (Chris
 // 2026-11-29). The old pale blue wash with blue lettering blended into the
 // graph paper. subFoot is the lighter total band at the bottom of a card.
 subHead: "#DDE5F1", subHeadText: "#0B2545", subHeadBorder: "rgba(11,37,69,0.18)", subFoot: "#EEF2F8",
 green: "#12a150", red: "#e5484d",
 purple: "#8b7bf0", orange: "#d98a0b", cyan: "#38c6c6", pink: "#EC4899", teal: "#38c6c6",
 text: "#171717", textSecondary: "#4B5563", textTertiary: "#6B7280",
 separator: "rgba(16,27,46,0.12)", inputBg: "#eef3f9", inputBorder: "rgba(16,27,46,0.18)",
 headerBg: "rgba(255,255,255,0.90)", tabActiveBg: "rgba(16,27,46,0.08)", tabActiveText: "#171717",
 successBg: "rgba(18,161,80,0.08)", successBorder: "rgba(18,161,80,0.15)",
 errorBg: "rgba(229,72,77,0.08)", errorBorder: "rgba(229,72,77,0.15)",
 warningBg: "rgba(217,138,11,0.08)", warningBorder: "rgba(217,138,11,0.15)",
 ringTrack: "rgba(16,27,46,0.10)", pillBg: "rgba(16,27,46,0.06)",
 // Christo 2026-07-19 — see the DARK note above. glassBorder shares the 0.75
 // number by coincidence only: it is a BORDER color, not a surface, so it
 // does NOT move when the glass surfaces are retuned.
 glass: "rgba(255,255,255,0.5)", glassStrong: "rgba(255,255,255,0.5)",
 cardGlass: "rgba(255,255,255,0.5)",
 glassBorder: "rgba(255,255,255,0.75)", sideBg: "rgba(255,255,255,0.88)",
 glassShadow: "0 1px 2px rgba(16,27,46,0.04), 0 12px 32px -12px rgba(16,27,46,0.16)",
};

// Composite a translucent tint over an opaque base.
//
// Tinted surfaces were written as `background: `${T.blue}08``, which REPLACES
// the solid fill rather than tinting it — at 3% alpha the card became a window
// onto the blueprint canvas and the wireframe read straight through (Christo
// 2026-07-19: "distracting", "less see-through"). Layering the same tint over
// an opaque base keeps the hue identical and stops the bleed-through.
//
// Returns a CSS `background` shorthand: the tint as a flat gradient layer on
// top, the opaque base underneath.
export const tintOver = (tint, base) => `linear-gradient(${tint}, ${tint}), ${base}`;

// True when a CSS background value is a TRANSLUCENT plain color — the case that
// needs compositing. Gradients, images, keywords, and already-opaque colors are
// excluded: a gradient would nest illegally, and an opaque fill has nothing to
// bleed through, so wrapping it would just add a redundant paint layer.
export const isTranslucentColor = (v) => {
  if (typeof v !== "string") return false;
  const s = v.trim();
  const hex8 = /^#[0-9a-f]{6}([0-9a-f]{2})$/i.exec(s);       // #RRGGBBAA
  if (hex8) return parseInt(hex8[1], 16) < 255;
  const hex4 = /^#[0-9a-f]{3}([0-9a-f])$/i.exec(s);          // #RGBA
  if (hex4) return parseInt(hex4[1], 16) < 15;
  if (/^#[0-9a-f]{3}$|^#[0-9a-f]{6}$/i.test(s)) return false; // opaque hex
  const fn = /^(?:rgba?|hsla?)\(([^)]*)\)$/i.exec(s);
  if (!fn) return false;
  const parts = fn[1].split(/[,/]/).map(p => p.trim()).filter(Boolean);
  if (parts.length < 4) return false;                         // no alpha => opaque
  const a = parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
  return Number.isFinite(a) && a < 1;
};

// Woven-ribbon background palette (Grange / Plaid-inspired spectrum), same
// values as loan-pipeline: teal → aqua → warm gold → blue → violet → pink.
export const RIBBONS = [
 [56, 198, 198],   // teal
 [72, 206, 190],   // aqua
 [240, 196, 96],   // warm gold (eased back at draw time)
 [59, 107, 245],   // blue
 [139, 123, 240],  // violet
 [222, 158, 205],  // soft pink
];

// ── Brands (Chris 2026-11-29) ────────────────────────────────────────────────
// Two complete looks, picked in Settings → Appearance (`bp_brand`):
//
//   "plaid"     — navy section banners, navy-tint card headings, headline
//                 totals on the Plaid band (deep blue → aqua, engraved lines),
//                 white detail cards with a Plaid edge, ink pills with a
//                 rainbow edge for primary buttons, Plaid blue as the accent.
//                 The base LIGHT/DARK objects above already carry its banner
//                 and heading tokens.
//   "blueprint" — the look before the Plaid work started (2026-11-18): Grange
//                 blue section banners, blue-wash card headings with blue
//                 lettering, plain white summary cards with amber totals,
//                 Grange blue buttons.
//
// Read the brand through tokens, never by comparing colors:
//   T.plaid     true under the Plaid brand
//   T.band      style for a headline band (Plaid band / Grange blue gradient)
//   T.sumNum / T.sumLab / T.sumGood   type colors on a summary total card
const WASH = { subHead: "linear-gradient(135deg, #3B6BF518, #3B6BF50c)", subHeadText: "#3B6BF5", subHeadBorder: "#3B6BF538", subFoot: "#3B6BF50E" };
const BRANDS = {
  plaid: {
    light: { brand: "plaid", plaid: true, band: BAND_PLAID, sumNum: "#fff", sumLab: "rgba(255,255,255,0.8)", sumGood: "#B4FBE2",
      // Plaid blue, between the band's deep #0B4AA8 and mid #0A78CC: 6.4:1 on
      // white as text, and white type on it as a fill.
      accent: "#0B5CB8", blue: "#0B5CB8", accentHover: "#0A78CC", accentDeep: "#0B4AA8",
      // Fill for a primary button. One step off the accent on purpose: index.css
      // matches this exact color to turn primary buttons into rainbow-edged ink
      // pills, while selected toggles (filled with `blue`) stay Plaid blue.
      cta: "#0B5CB9" },
    // Dark keeps Grange blue as the accent: Plaid blue is too dark to read as
    // text on navy.
    dark: { brand: "plaid", plaid: true, band: BAND_PLAID, sumNum: "#fff", sumLab: "rgba(255,255,255,0.8)", sumGood: "#B4FBE2" },
  },
  blueprint: {
    light: { brand: "blueprint", plaid: false, band: BAND_BLUEPRINT, banner: "#3B6BF5", ...WASH, sumNum: LIGHT.orange, sumLab: LIGHT.textTertiary, sumGood: LIGHT.green },
    dark: { brand: "blueprint", plaid: false, band: BAND_BLUEPRINT, banner: "#3B6BF5", ...WASH, sumNum: DARK.orange, sumLab: DARK.textTertiary, sumGood: DARK.green },
  },
};
// On a colored background (Plaid, Ocean…) the glass goes near-solid, pills
// near-solid, and banners navy in both brands: blue banners vanish on blue
// (Chris 2026-11-18). `onColor` turns on the treatments in lib/onColor.js.
const ON_COLOR = {
  light: { onColor: true, pillBg: "rgba(255,255,255,0.9)", cardGlass: "rgba(255,255,255,0.92)", glass: "rgba(255,255,255,0.92)", banner: "#0B2545" },
  dark: { onColor: true, pillBg: "rgba(14,22,40,0.86)", cardGlass: "rgba(14,22,40,0.86)", glass: "rgba(14,22,40,0.86)", banner: "#0B2545" },
};
export const BRAND_KEY = "bp_brand";
// Blueprint when never chosen (Chris 2026-11-29: "everything as the Blueprint
// default for now").
export const DEFAULT_BRAND = "blueprint";
export function readBrand() {
  try { const v = localStorage.getItem(BRAND_KEY); if (v === "plaid" || v === "blueprint") return v; } catch { /* private mode */ }
  return DEFAULT_BRAND;
}
// One constant object per (mode, brand, onColor), so T's reference is stable.
const THEME_CACHE = new Map();
export function themeFor(dark, brand, onColor) {
  const b = BRANDS[brand] ? brand : DEFAULT_BRAND;
  const key = `${dark ? "d" : "l"}|${b}|${onColor ? 1 : 0}`;
  if (!THEME_CACHE.has(key)) {
    const mode = dark ? "dark" : "light";
    THEME_CACHE.set(key, { ...(dark ? DARK : LIGHT), ...BRANDS[b][mode], ...(onColor ? ON_COLOR[mode] : null) });
  }
  return THEME_CACHE.get(key);
}
