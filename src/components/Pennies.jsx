// A figure to the penny with the cents in small type, lifted off the line
// (Chris 2026-12-15: "make the cents a smaller font", then "lift them up off
// the ground"). Used for Income, Payment Breakdown and anywhere else money
// shows its cents. `size` is the cents' own font size (px number or any CSS
// size); left out, the cents are 0.6 of the figure.
export const centsText = (n) => "$" + (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const CENTS_STYLE = { fontWeight: 600, letterSpacing: 0, verticalAlign: "text-top", lineHeight: 1 };

// `fmt` (the app's fmt2) lets Privacy mode mask the figure as it does elsewhere.
export default function Pennies({ n, size, fmt }) {
  if (fmt) { const m = fmt(n); if (m.includes("•")) return m; }
  const [whole, pennies] = centsText(n).split(".");
  return <>{whole}<span className="bp-cents" style={{ ...CENTS_STYLE, fontSize: size ?? "0.6em" }}>.{pennies}</span></>;
}

// The same, as HTML text for the imperative cards (PaymentShow).
export const centsHtml = (n) => {
  const [whole, pennies] = centsText(n).split(".");
  return `${whole}<span class="bp-cents">.${pennies}</span>`;
};
