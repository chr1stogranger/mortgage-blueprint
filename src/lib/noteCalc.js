// Notes tab calc lines (2026-11-29): a small, safe expression evaluator for
// one-off math the LO jots next to a pasted screenshot, e.g.
//
//   adValorem = 1% + 0.1003% + 0.0185%        → 1.1188%
//   fixed = $5,263.00 - 1,309.36 - 131.20 - 24.20  → $3,798.24
//   price * adValorem + fixed
//
// No eval, no dependency. Every value carries a kind so results read the way
// they were written: "pct" (typed with %), "money" (typed with $, or touched
// by money), or "num".
//
// Line rules
//   name = expr       assigns (names: letters, digits, _; must start with a letter)
//   Label: expr       the text before the first colon is a label
//   # anything        comment, no result
//   ans               the previous line's result
//   blank / unparseable lines show no result (and never throw)
// Literals: 1,250,000  $5,263.00  1.1188%  850k  1.2m
// Operators: + - * / ^ ( ) and unary minus. "of" works as × after a percent:
//   20% of price.
// Functions: round(x[, d]) floor ceil abs min max sum avg sqrt
//   pmt(rate%, years, amount)  monthly principal & interest

const FUNCS = {
  round: (a) => { const d = a[1] ? Math.round(a[1].v) : 0; const f = 10 ** d; return { v: Math.round(a[0].v * f) / f, k: a[0].k }; },
  floor: (a) => ({ v: Math.floor(a[0].v), k: a[0].k }),
  ceil: (a) => ({ v: Math.ceil(a[0].v), k: a[0].k }),
  abs: (a) => ({ v: Math.abs(a[0].v), k: a[0].k }),
  sqrt: (a) => ({ v: Math.sqrt(a[0].v), k: "num" }),
  min: (a) => ({ v: Math.min(...a.map(x => x.v)), k: mixKinds(a) }),
  max: (a) => ({ v: Math.max(...a.map(x => x.v)), k: mixKinds(a) }),
  sum: (a) => ({ v: a.reduce((s, x) => s + x.v, 0), k: mixKinds(a) }),
  avg: (a) => ({ v: a.reduce((s, x) => s + x.v, 0) / a.length, k: mixKinds(a) }),
  pmt: (a) => {
   // rate may be typed as 6.5% (0.065) or 6.5 — a bare number over 1 is a percent.
   if (a.length < 3) throw new Error("pmt(rate, years, amount)");
   const rate = a[0].k === "pct" || a[0].v < 1 ? a[0].v : a[0].v / 100;
   const n = Math.round(a[1].v * 12);
   const r = rate / 12;
   const p = a[2].v;
   const v = r === 0 ? p / n : (p * r) / (1 - (1 + r) ** -n);
   return { v, k: "money" };
  },
};
const ARITY = { round: [1, 2], floor: [1, 1], ceil: [1, 1], abs: [1, 1], sqrt: [1, 1], pmt: [3, 3] };

function mixKinds(list) {
 if (list.some(x => x.k === "money")) return "money";
 if (list.length && list.every(x => x.k === "pct")) return "pct";
 return "num";
}

// ── Tokenizer ──
function tokenize(src) {
 const out = [];
 let i = 0;
 while (i < src.length) {
  const c = src[i];
  if (c === " " || c === "\t") { i++; continue; }
  if (c === "$") { out.push({ t: "$" }); i++; continue; }
  if (/[0-9.]/.test(c)) {
   let j = i;
   // Digits with thousands commas: a comma counts only when exactly three
   // digits follow it, so sum(1,2) still splits into two arguments.
   while (j < src.length) {
    if (/[0-9.]/.test(src[j])) { j++; continue; }
    if (src[j] === "," && /^[0-9]{3}(?![0-9])/.test(src.slice(j + 1))) { j++; continue; }
    break;
   }
   const raw = src.slice(i, j).replace(/,/g, "");
   if (!/^(\d+\.?\d*|\.\d+)$/.test(raw)) throw new Error("bad number");
   let v = parseFloat(raw);
   let k = "num";
   // Suffixes: k / m (thousand / million), then %.
   if (/^[kK](?![A-Za-z0-9_])/.test(src.slice(j))) { v *= 1e3; j++; }
   else if (/^[mM](?![A-Za-z0-9_])/.test(src.slice(j))) { v *= 1e6; j++; }
   if (src[j] === "%") { v /= 100; k = "pct"; j++; }
   out.push({ t: "n", v, k });
   i = j;
   continue;
  }
  if (/[A-Za-z_]/.test(c)) {
   let j = i;
   while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
   out.push({ t: "id", s: src.slice(i, j) });
   i = j;
   continue;
  }
  if ("+-*/^(),×÷".includes(c)) {
   out.push({ t: c === "×" ? "*" : c === "÷" ? "/" : c });
   i++;
   continue;
  }
  throw new Error(`unexpected "${c}"`);
 }
 return out;
}

// ── Parser / evaluator (recursive descent, evaluates as it parses) ──
function evaluate(tokens, scope) {
 let p = 0;
 const peek = () => tokens[p];
 const take = (t) => { if (tokens[p]?.t === t) { p++; return true; } return false; };
 const need = (t) => { if (!take(t)) throw new Error(`expected ${t}`); };

 function expr() {
  let a = term();
  for (;;) {
   if (take("+")) a = add(a, term(), 1);
   else if (take("-")) a = add(a, term(), -1);
   else return a;
  }
 }
 function term() {
  let a = power();
  for (;;) {
   if (take("*")) a = mul(a, power());
   else if (take("/")) a = div(a, power());
   else if (peek()?.t === "id" && peek().s.toLowerCase() === "of" && a.k === "pct") { p++; a = mul(a, power()); }
   else return a;
  }
 }
 function power() {
  const a = unary();
  if (take("^")) { const b = power(); return { v: a.v ** b.v, k: a.k === "pct" ? "num" : a.k }; }
  return a;
 }
 function unary() {
  if (take("-")) { const a = unary(); return { v: -a.v, k: a.k }; }
  if (take("+")) return unary();
  return atom();
 }
 function atom() {
  const tk = peek();
  if (!tk) throw new Error("incomplete");
  if (tk.t === "$") { p++; const a = atom(); return { v: a.v, k: a.k === "pct" ? "pct" : "money" }; }
  if (tk.t === "n") { p++; return { v: tk.v, k: tk.k }; }
  if (tk.t === "(") { p++; const a = expr(); need(")"); return a; }
  if (tk.t === "id") {
   p++;
   const name = tk.s;
   const fn = FUNCS[name.toLowerCase()];
   if (fn && peek()?.t === "(") {
    p++;
    const args = [];
    if (!take(")")) {
     do { args.push(expr()); } while (take(","));
     need(")");
    }
    const [lo, hi] = ARITY[name.toLowerCase()] || [1, Infinity];
    if (args.length < lo || args.length > hi) throw new Error(`${name} takes ${lo === hi ? lo : `${lo}–${hi}`} values`);
    return fn(args);
   }
   const hit = lookup(scope, name);
   if (!hit) throw new Error(`unknown "${name}"`);
   return hit;
  }
  throw new Error("unexpected symbol");
 }

 const out = expr();
 if (p !== tokens.length) throw new Error("unexpected symbol");
 if (!Number.isFinite(out.v)) throw new Error("not a number");
 return out;
}

function lookup(scope, name) {
 if (Object.prototype.hasOwnProperty.call(scope, name)) return scope[name];
 const lower = name.toLowerCase();
 for (const k of Object.keys(scope)) if (k.toLowerCase() === lower) return scope[k];
 return null;
}

function add(a, b, sign) {
 const v = a.v + sign * b.v;
 const k = a.k === "money" || b.k === "money" ? "money" : (a.k === "pct" && b.k === "pct") ? "pct" : "num";
 return { v, k };
}
function mul(a, b) {
 const k = a.k === "money" || b.k === "money" ? "money" : (a.k === "pct" && b.k === "pct") ? "pct" : "num";
 return { v: a.v * b.v, k };
}
function div(a, b) {
 if (b.v === 0) throw new Error("divide by zero");
 // $ / $ is a ratio; $ / n stays money; pct / n stays pct.
 const k = a.k === "money" ? (b.k === "money" ? "num" : "money") : a.k === "pct" && b.k !== "pct" ? "pct" : "num";
 return { v: a.v / b.v, k };
}

const NAME_RE = /^\s*([A-Za-z][A-Za-z0-9_]*)\s*=(?!=)\s*(.*)$/;

/**
 * Evaluate a calc block, one result per line.
 *   text — the block's raw text
 *   vars — read-only scenario values: { price: { v, k }, ... }
 * Returns [{ value, kind, name, error }] — value null when the line has no
 * result (blank, comment, or not math). error is set only for a line that
 * looks like math but failed (shown dimmed, never thrown).
 */
export function evalCalcLines(text, vars = {}) {
 const scope = { ...vars };
 let ans = null;
 return String(text || "").split("\n").map((line) => {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("//")) return { value: null };
  let body = trimmed;
  let name = null;
  const m = body.match(NAME_RE);
  if (m && !FUNCS[m[1].toLowerCase()]) { name = m[1]; body = m[2]; }
  else {
   // "Label: expr" — only when the label holds no digits, so a time like
   // 12:30 isn't mistaken for one.
   const colon = body.indexOf(":");
   if (colon > 0 && !/[0-9]/.test(body.slice(0, colon))) body = body.slice(colon + 1);
  }
  if (!body.trim()) return { value: null };
  if (ans) scope.ans = ans;
  try {
   const r = evaluate(tokenize(body), scope);
   if (name) scope[name] = r;
   ans = r;
   return { value: r.v, kind: r.k, name };
  } catch (e) {
   // Prose ("call the county Monday") is not an error — only lines that
   // contain an operator or a digit get a dimmed message.
   const mathy = /[0-9]/.test(body) && /[+\-*/^%=()$]/.test(body);
   return { value: null, error: mathy ? e.message : null };
  }
 });
}

/** Format a result for display: $1,234.56 · 1.1188% · 1,234.5 */
export function formatCalc(value, kind) {
 if (value == null || !Number.isFinite(value)) return "";
 if (kind === "pct") {
  const pct = value * 100;
  return `${pct.toLocaleString("en-US", { maximumFractionDigits: 4 })}%`;
 }
 if (kind === "money") {
  const neg = value < 0;
  const s = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${neg ? "-" : ""}$${s}`;
 }
 const abs = Math.abs(value);
 const digits = abs >= 1000 ? 2 : abs >= 1 ? 4 : 6;
 return value.toLocaleString("en-US", { maximumFractionDigits: digits });
}
