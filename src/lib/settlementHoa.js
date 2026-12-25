// src/lib/settlementHoa.js: the monthly HOA dues a settlement statement shows.
//
// A statement collects dues as a month ("HOA Dues August"), at a printed rate
// ("Monthly at $300.00", "$480.00/Year"), for a stated number of months, or as a
// split with the seller ("HOA 05/06/26 to 06/01/26"). Each comes to a monthly
// figure only when the period is printed; anything else is only "seen", and the
// review says so. A one-time charge (transfer, move-in, documents, capital
// contribution, special assessment) is never dues.

const cents = (v) => Math.round(v * 100) / 100;
const val = (v) => Number(String(v).replace(/,/g, ""));

const HOA = /\bhoa\b|\bassociation\b|\bdues\b/;
const HOA_SEC = /^(hoa|home ?owners?'?s?'? association|association)\b/;
const NOT_DUES = /transfer|move[\s-]|cert|document|\bdocs?\b|capital|contribut|special|deposit|admin|process|set-?\s?up|statement|demand|resale|questionnaire|estoppel|insurance|premium|sewer|water|garbage|trash|refuse|utilit|solar|\btax|title|cancel|\blate\b|collection|delinquen|initiation|working|reserve fund|\bmaster\b|payoff/;
const MONTH_NAME = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/;
const DUES = /\bdues\b|assessment|maintenance|common charge|\bmonth/;

const EVERY = { month: 1, mo: 1, quarter: 3, qtr: 3, semi: 6, annual: 12, year: 12, yr: 12, annum: 12 };
const everyOf = (w) => EVERY[Object.keys(EVERY).find((k) => w.startsWith(k))] || 0;
const PERIOD = "semi[\\s-]?annual(?:ly)?|semi|annual(?:ly)?|annum|year(?:ly)?|yr|quarter(?:ly)?|qtr|month(?:ly)?|mo";
const NUM = "(\\d[\\d,]*(?:\\.\\d+)?)";
const AT = new RegExp(`\\b(${PERIOD})\\s*(?:at|@)\\s*\\$?\\s*${NUM}`);
const PER = new RegExp(`\\$?\\s*${NUM}\\s*(?:/|\\bper\\b)\\s*(${PERIOD})\\b`);
const DATE = "(\\d{1,2})/(\\d{1,2})/(\\d{2,4})";
const SPAN = new RegExp(`${DATE}\\s*(?:to|through|thru|[-–])\\s*${DATE}`);

const utc = (m, d, y) => Date.UTC(Number(y) + (Number(y) < 100 ? 2000 : 0), Number(m) - 1, Number(d));
const DAY = 86_400_000;

/** The printed dates: { start, months } for whole months, { start, days, inMonth } for part of one. */
function spanOf(d) {
  const m = SPAN.exec(d);
  if (!m) return null;
  const from = new Date(utc(m[1], m[2], m[3])), to = new Date(utc(m[4], m[5], m[6]));
  if (!(to > from)) return null;
  const start = from.toISOString().slice(0, 10);
  const next = new Date(to.getTime() + DAY); // "8/1 to 8/31" is the whole of August
  const end = to.getUTCDate() === from.getUTCDate() ? to : from.getUTCDate() === 1 && next.getUTCDate() === 1 ? next : null;
  const months = end ? (end.getUTCFullYear() - from.getUTCFullYear()) * 12 + end.getUTCMonth() - from.getUTCMonth() : 0;
  if (months > 0) return { start, months };
  const said = Number(/(\d+)\s*days?\b/.exec(d)?.[1]) || 0;
  return { start, days: said || Math.round((to - from) / DAY), inMonth: new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0)).getUTCDate() };
}

const isDues = (l) => {
  const d = String(l.description || "").toLowerCase(), s = String(l.section || "").trim().toLowerCase();
  if ((l.role !== "fee" && l.role !== "proration") || l.key === "hoaTransferFee") return false;
  if (NOT_DUES.test(d) || !(HOA.test(d) || HOA_SEC.test(s))) return false;
  return l.role === "proration" || DUES.test(d) || MONTH_NAME.test(d);
};

/** One line's month: { amount, how: "printed" | "split", tag } or { amount: null, paid } when it does not say. `tag` is the period it covers. */
function lineMonth(l) {
  const d = String(l.description || "").toLowerCase();
  const paid = Math.abs(cents((l.debit || 0) - (l.credit || 0)));
  const span = spanOf(d);
  const tag = span?.start || "";
  const at = AT.exec(d), per = at ? null : PER.exec(d);
  const rate = at ? val(at[2]) / everyOf(at[1]) : per ? val(per[1]) / everyOf(per[2]) : 0;
  if (rate > 0) return { amount: cents(rate), how: "printed", tag: tag || "rate" };
  const n = Number(/(\d+)\s*(?:months?|mos?)\b/.exec(d)?.[1]) || span?.months || 0;
  if (n > 0) return { amount: cents(paid / n), how: "printed", tag: tag || "months" };
  if (span?.days > 0) return { amount: cents(paid / span.days * span.inMonth), how: "split", tag };
  if (/remainder|partial|pro-?rat|balance of/.test(d)) return { amount: null, paid };
  const name = MONTH_NAME.exec(d)?.[1] || (/next month|first month|one month|month'?s dues/.test(d) ? "next" : "");
  return name ? { amount: paid, how: "printed", tag: name.slice(0, 3) } : { amount: null, paid };
}

const close = (a, b, by) => Math.abs(a - b) <= Math.max(0.01, by * Math.max(a, b));

/**
 * { amount, parts, how, seen }: the dues a month off every line that shows them.
 * Two lines are one association when the figures agree and the periods differ
 * (this month's split and next month's dues), and two associations, added up,
 * when they are charged for the same period. `seen` with a null amount: dues are
 * there, and what a month is cannot be told.
 */
export function statedHoa(statement) {
  const lines = (statement?.lines || []).filter(isDues).map(lineMonth);
  const none = { amount: null, parts: [], how: "", seen: lines.length > 0 };
  const found = [];
  // A split is worked out (some offices count 30-day months), so it only stands
  // in where no line prints the month itself.
  [...lines.filter((l) => l.how === "printed"), ...lines.filter((l) => l.how === "split")].forEach((l) => {
    const same = found.find((f) => !f.tags.includes(l.tag) && close(f.amount, l.amount, l.how === "split" ? 0.1 : 0));
    if (same) same.tags.push(l.tag);
    else found.push({ amount: l.amount, how: l.how, tags: [l.tag] });
  });
  if (!found.length || found.some((f) => !(f.amount > 0))) return none;
  // Different figures that no shared period says are two associations.
  if (found.some((a, i) => found.some((b, j) => j > i && !a.tags.some((t) => b.tags.includes(t))))) return none;
  const total = cents(found.reduce((t, f) => t + f.amount, 0));
  // A line that does not say has to fit what the others do: part of a month, or whole months.
  if (lines.some((l) => l.amount === null && l.paid > total && Math.abs(l.paid / total - Math.round(l.paid / total)) > 0.001)) return none;
  return { amount: total, parts: found.map((f) => f.amount), how: found.some((f) => f.how === "split") ? "split" : "printed", seen: true };
}
