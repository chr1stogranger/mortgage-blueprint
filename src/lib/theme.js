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
 // Summary-card fill, same as Ops' Plaid theme `pastel` (loan-pipeline
 // src/theme.js). Light only; used through <Card pastel>.
 pastel: "linear-gradient(160deg, #D9F7FA 0%, #EAF3FD 55%, #EFE8FC 100%)", pastelBorder: "rgba(8,129,129,0.16)",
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
