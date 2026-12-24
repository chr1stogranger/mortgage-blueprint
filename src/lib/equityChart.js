// The Equity section's charts: the numbers and the shapes, no React.
// Drawn by components/EquityCharts.jsx.

/** The appreciation rate to chart, in percent. 0 is a real answer; only a
 *  missing or broken value falls back to 3. */
export function appreciationPct(v) {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) || n < 0 ? 3 : n;
}

/**
 * One row per year, starting with today (year 0): what the home is worth,
 * what is still owed, and the equity between them, split into where it came
 * from. `yearly` is calc.yearlyData (year, int, prin, bal). `liens`: a second
 * or third that stays behind a refinance, owed on top and held level.
 */
export function equitySeries({ yearly, price, loan, appPct, downPayment, liens = 0 }) {
  const p = Number(price) || 0, l = Number(loan) || 0, a = appreciationPct(appPct) / 100;
  const dp = Number(downPayment) || 0, other = Number(liens) || 0;
  const row = (year, bal, int, prin) => {
    const homeVal = p * Math.pow(1 + a, year);
    return { year, homeVal, bal: bal + other, equity: homeVal - bal - other, start: p - l - other, prinPaid: l - bal, appreciation: homeVal - p, dp, int, prin };
  };
  // The schedule lists the payoff year twice when extra payments end the loan
  // mid-year (once at payoff, once at the year's end): one row per year here,
  // so a row's place in the list is its year.
  const byYear = new Map();
  for (const d of yearly || []) {
    const had = byYear.get(d.year);
    byYear.set(d.year, had ? { year: d.year, bal: d.bal, int: had.int + d.int, prin: had.prin + d.prin } : d);
  }
  const rows = [row(0, l, 0, 0)];
  for (const d of byYear.values()) rows.push(row(d.year, d.bal, d.int, d.prin));
  return rows;
}

/**
 * What to call the equity there on day one (price less loan), so the three
 * parts always add up to the total. It is the down payment unless something
 * was financed on top of it (an FHA or VA fee) or the loan is a refinance.
 */
export function startLabel(start, downPayment) {
  const dp = Number(downPayment) || 0;
  if (Math.abs(start - dp) < 1) return "Down payment";
  return dp > 0 && start < dp ? "Down payment, less financed fee" : "Equity at closing";
}

/** The first year principal paid passes interest paid, when interest led
 *  before it. Null when it never crosses (or principal leads from year one). */
export function crossoverYear(rows) {
  let interestLed = false;
  for (const r of rows) {
    if (r.year < 1) continue;
    if (r.prin > r.int) return interestLed ? r.year : null;
    interestLed = true;
  }
  return null;
}

/** The years offered as shortcuts under the chart: 5, 10 and the last. */
export function milestoneYears(lastYear) {
  return [5, 10, lastYear].filter((y, i, all) => y > 0 && y <= lastYear && all.indexOf(y) === i);
}

/** Round axis steps: { ticks: [0, step, ...], top } with top >= max. */
export function niceTicks(max, count = 4) {
  if (!(max > 0)) return { ticks: [0], top: 1 };
  const raw = max / count, pow = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  const n = Math.ceil(max / step - 1e-9);
  return { ticks: Array.from({ length: n + 1 }, (_, i) => i * step), top: n * step };
}

/** Round axis steps across a range that may dip under zero: { ticks, lo, hi }.
 *  Zero is always a tick. Used by the Rent vs Buy chart. */
export function niceRange(min, max, count = 4) {
  const a = Math.min(0, min), b = Math.max(0, max);
  if (!(b - a > 0)) return { ticks: [0], lo: 0, hi: 1 };
  const raw = (b - a) / count, pow = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  const i0 = Math.floor(a / step + 1e-9), i1 = Math.ceil(b / step - 1e-9);
  return { ticks: Array.from({ length: i1 - i0 + 1 }, (_, i) => (i0 + i) * step), lo: i0 * step, hi: i1 * step };
}

/** "$1.5M", "$250k", "$0", "-$250k" for an axis. */
export function fmtAxis(v) {
  if (v < 0) return `-${fmtAxis(-v)}`;
  const trim = (s) => s.replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
  if (v >= 999500) return `$${trim((v / 1e6).toFixed(2))}M`;
  if (v >= 1e3) return `$${trim((v / 1e3).toFixed(0))}k`;
  return `$${Math.round(v)}`;
}

// A smooth curve through the points that never overshoots them (monotone
// cubic, Fritsch-Carlson): a balance that only falls must not draw a bump.
function tangents(pts) {
  const n = pts.length, m = [], t = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    m.push(dx === 0 ? 0 : (pts[i + 1][1] - pts[i][1]) / dx);
  }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  return t;
}
const r2 = (v) => Math.round(v * 100) / 100;

/** The curve's segments after its first point ("C..." commands). */
export function curveSegs(pts) {
  if (pts.length < 2) return "";
  if (pts.length === 2) return `L${r2(pts[1][0])},${r2(pts[1][1])}`;
  const t = tangents(pts);
  let d = "";
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], dx = (x1 - x0) / 3;
    d += `C${r2(x0 + dx)},${r2(y0 + t[i] * dx)} ${r2(x1 - dx)},${r2(y1 - t[i + 1] * dx)} ${r2(x1)},${r2(y1)}`;
  }
  return d;
}

/** A smooth open line through the points. */
export function curvePath(pts) {
  if (!pts.length) return "";
  return `M${r2(pts[0][0])},${r2(pts[0][1])}${curveSegs(pts)}`;
}

/** The closed shape between two curves that share their x positions. */
export function bandPath(top, bottom) {
  if (!top.length || !bottom.length) return "";
  const back = bottom.slice().reverse();
  return `${curvePath(top)}L${r2(back[0][0])},${r2(back[0][1])}${curveSegs(back)}Z`;
}
