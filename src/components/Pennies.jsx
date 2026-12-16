// A figure to the penny with the cents in small type, lifted off the line
// (Chris 2026-12-15: "make the cents a smaller font", then "lift them up off
// the ground"). Used for Income, Payment Breakdown and anywhere else money
// shows its cents. `size` is the cents' own font size (px number or any CSS
// size); left out, the cents are 0.6 of the figure.
// Settings → Appearance → Show cents (Chris 2026-12-15): on by default for a
// loan officer, rounded to the dollar for clients and visitors. The app sets
// it on every render (setShowCents), the way Privacy mode is set.
let SHOW = true;
export const setShowCents = (on) => { SHOW = !!on; };
export const showCents = () => SHOW;

export const centsText = (n) => "$" + (SHOW ? (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : Math.round(Number(n) || 0).toLocaleString("en-US"));

// The tops of the cents sit on the tops of the dollars (Chris 2026-12-15,
// option B of .claude/mockups/cents-alignment.html), at any pair of sizes:
// the outer span (the figure's own size) rises by the figure's digit height,
// the inner one (the cents' size) drops by its own. Inter's digits are 0.739
// of the font size. The rules are .bp-cents / .bp-cents-i in index.css.
export const DIGIT_H = 0.739;

// `fmt` (the app's fmt2) lets Privacy mode mask the figure as it does elsewhere.
export default function Pennies({ n, size, fmt }) {
  if (fmt) { const m = fmt(n); if (m.includes("•")) return m; }
  if (!SHOW) return centsText(n);
  const [whole, pennies] = centsText(n).split(".");
  return <>{whole}<span className="bp-cents"><span className="bp-cents-i" style={size != null ? { fontSize: size } : undefined}>.{pennies}</span></span></>;
}

// An already-formatted figure ("$3,000.00", "−$1,250.50") with its cents
// lifted. Masked (Privacy mode) or cent-less text comes back as it is.
export function liftCents(s) {
  if (typeof s !== "string" || s.includes("•")) return s;
  const m = s.match(/^(.*\d)\.(\d{2})(\D*)$/);
  if (!m) return s;
  return <>{m[1]}<span className="bp-cents"><span className="bp-cents-i">.{m[2]}</span></span>{m[3]}</>;
}

// The style is Settings → Appearance → Cents (Chris 2026-12-15): Lifted (small,
// raised) or Standard (full size on the line). It is a data attribute on
// <html>, read by one rule in index.css, so it reaches every .bp-cents.
export const CENTS_STYLE_KEY = "bp_cents_style";
export function readCentsStyle() { try { return localStorage.getItem(CENTS_STYLE_KEY) === "standard" ? "standard" : "lifted"; } catch { return "lifted"; } }
export function applyCentsStyle(v) { try { document.documentElement.dataset.cents = v; } catch { /* no document */ } }

// The same, as HTML text for the imperative cards (PaymentShow).
export const centsHtml = (n) => {
  if (!SHOW) return centsText(n);
  const [whole, pennies] = centsText(n).split(".");
  return `${whole}<span class="bp-cents"><span class="bp-cents-i">.${pennies}</span></span>`;
};
