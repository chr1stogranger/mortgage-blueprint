#!/usr/bin/env node
// scripts/settlement-compare.mjs: dev only. Does the Blueprint match a real
// closing statement, to the cent, and if not, where does it part from it?
//
//   node scripts/settlement-compare.mjs [dir] [--read] [--force] [--state f.json] [--source truth|reading] [--json]
//
// `dir` is one loan's folder or a folder of them (statement.pdf or the one PDF
// in it, truth.json, reading.json, state.json, all optional but one reading). Statements belong to
// clients: keep them out of the repo; anything inside it is refused.
//
//   --read    send statement.pdf to the live /api/settlement-read (once: the
//             answer is kept as reading.json; --force reads it again)
//             A saved reading is run through the classifier as it is on this
//             machine, so a fix in src/lib/settlement.js needs no new read; a
//             change to the reader's own words or schema needs a deploy
//   --state   a scenario's state_data (or state.json in the folder). Without
//             one a minimal state is built off the statement, and says so
//   --source  which reading goes through the app: reading.json when there is
//             one, else truth.json
//
// Every loan is run twice: from a scenario that already has the statement's
// price, loan and date, and from one that is a little off on all of them. Then
// it is saved, opened on a fresh page and checked again. Every statement is run
// with "Use the statement's figures" on; the run also checks that a document
// whose lines do not come to its own balance starts on "Keep mine".
//
// Exit code 0 = every loan matched, 1 = a mismatch, 2 = something could not run.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { statementFromReading, buildPlan, planPatch, settledCheck, isFinal, checksOut, CURRENT_KEYS } from "../src/lib/settlement.js";
import { FEE_META, sheetState } from "../src/lib/feeDefaults.js";
import { loadEngine } from "./settlement/engine.mjs";
import {
  truthToReading, savedToReading, isRefiTruth, landings, statementLedger, blueprintLedger, reconcile,
  readerCheck, syntheticState, nudged, componentName, cents,
} from "./settlement/compare.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROUTE = "https://blueprint.realstack.app/api/settlement-read";
const DEFAULT_DIR = "/private/tmp/claude-501/s/393349501074/scratchpad/statements";
const GAP_MS = 20_000; // the route takes 4 a minute per caller

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const valued = ["--state", "--source"];
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const root = path.resolve(argv.find((a, i) => !a.startsWith("--") && !valued.includes(argv[i - 1])) || DEFAULT_DIR);
const say = (...a) => { if (!flag("--json")) console.log(...a); };
const die = (m) => { console.error(m); process.exit(2); };

if (!fs.existsSync(root)) die(`No such folder: ${root}`);
if (`${fs.realpathSync(root)}/`.startsWith(`${fs.realpathSync(REPO)}/`)) die("Real statements must stay out of the repo. Point this at a folder outside it.");

const json = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null);
/** statement.pdf, else the folder's only PDF. */
const pdfIn = (d) => {
  const all = fs.readdirSync(d).filter((f) => /\.pdf$/i.test(f));
  const f = all.includes("statement.pdf") ? "statement.pdf" : all.length === 1 ? all[0] : null;
  return f && path.join(d, f);
};
const isLoan = (d) => !!pdfIn(d) || ["truth.json", "reading.json"].some((f) => fs.existsSync(path.join(d, f)));
const loans = isLoan(root) ? [root] : fs.readdirSync(root).map((n) => path.join(root, n)).filter((d) => fs.statSync(d).isDirectory() && isLoan(d)).sort();
if (!loans.length) die(`No loan folders in ${root}`);
if (opt("--state") && loans.length > 1) die("--state is one loan's scenario: name that loan's folder too.");

let lastRead = 0;
async function readPdf(dir, isRefi) {
  const pdf = pdfIn(dir); const out = path.join(dir, "reading.json");
  if (!pdf || (fs.existsSync(out) && !flag("--force"))) return null;
  const wait = lastRead + GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => { setTimeout(r, wait); });
  lastRead = Date.now();
  try {
    const r = await fetch(ROUTE, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(70_000),
      body: JSON.stringify({ file: fs.readFileSync(pdf).toString("base64"), type: "application/pdf", address: "", refi: isRefi }),
    });
    const data = await r.json().catch(() => null);
    if (data?.ok) { fs.writeFileSync(out, JSON.stringify(data, null, 1)); return null; }
    return `reader: ${data?.reason || `HTTP ${r.status}`}`; // never cached: a busy reader is not an answer
  } catch (e) { return `reader: ${e.message}`; }
}

const usd = (v) => (v < 0 ? `(${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})` : Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const col = (v, n) => String(v).padStart(n);
const cut = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t).padEnd(n);
const labels = Object.fromEntries(FEE_META.map((m) => [m.key, m.label]));
const sections = Object.fromEntries(FEE_META.map((m) => [m.key, m.section]));

const { createEngine, staleInputs, effectLines } = await loadEngine();

async function run(dir) {
  const out = { loan: path.basename(dir), notes: [] };
  const truthRaw = json(path.join(dir, "truth.json"));
  const stateFile = opt("--state") || path.join(dir, "state.json");
  const savedState = json(stateFile);
  const saved = savedState?.state_data || savedState;
  if (opt("--state") && !saved) return { ...out, error: `no state in ${stateFile}` };
  let isRefi = truthRaw ? isRefiTruth(truthRaw) : saved?.isRefi === true;
  if (flag("--read")) { const err = await readPdf(dir, isRefi); if (err) out.notes.push(err); }
  const truth = truthRaw && truthToReading(truthRaw);
  const readingRaw = json(path.join(dir, "reading.json"));
  const reading = readingRaw && savedToReading(readingRaw);
  if (truth && reading) out.reader = readerCheck(truth, reading);
  const source = opt("--source") || (reading ? "reading" : "truth");
  const input = source === "reading" ? reading : truth;
  if (!input) return { ...out, error: `no ${source}.json to run` };
  if (!truthRaw && !saved) { isRefi = !input.sale_price; out.notes.push(`no truth.json: taken as a ${isRefi ? "refinance" : "purchase"} because the reading has ${isRefi ? "no" : "a"} sale price`); }
  Object.assign(out, { source, transaction: isRefi ? "refinance" : "purchase" });

  // The app's own steps, in its own order.
  const { statement, reason } = statementFromReading(input, "", { isRefi });
  if (!statement) return { ...out, error: `the app turns this statement away: ${reason}` };
  out.sumsOk = statement.sumsOk;
  let start = saved;
  if (saved) out.state = path.basename(stateFile);
  else {
    const syn = syntheticState(truth || input, truthRaw, { isRefi });
    start = { ...(isRefi ? sheetState("refi", null, 1) : {}), ...syn.state };
    out.state = "SYNTHETIC"; out.assumed = syn.notes;
  }
  out.optIn = !isFinal(statement);
  const st = statementLedger(truth || input);

  const through = (state) => {
    const engine = createEngine();
    engine.load(state);
    const before = engine.read();
    const opts = { isRefi, hoa: before.state.hoa || 0, loanType: before.state.loanType };
    const monthlyOnScreen = (c, st) => ({ hoa: cents(st.hoa), ins: cents(isRefi ? c.refiNewMonthlyIns : c.ins), tax: cents(isRefi ? c.refiNewMonthlyTax : c.monthlyTax) });
    opts.monthlyNow = monthlyOnScreen(before.calc, before.state);
    const plan = buildPlan(statement, { ...opts, ...(out.optIn ? { lock: true } : {}) });
    engine.patch(planPatch(plan, statement, Object.fromEntries(CURRENT_KEYS.map((k) => [k, before.state[k]])), { idBase: 1, exemption: before.calc.exemption || 0 }));
    const verdict = () => {
      const { calc, state: now } = engine.read();
      const lines = landings(statement, { labels, sections, hoa: now.hoa, plan });
      const bp = blueprintLedger(calc, plan, { isRefi, salesPrice: now.salesPrice });
      const own = plan.settled && calc.settledOn ? settledCheck(plan.settled, calc, { isRefi, salesPrice: now.salesPrice }) : null;
      const ledger = reconcile(st, bp, lines);
      const on = monthlyOnScreen(calc, now);
      const monthly = plan.monthly.map((m) => ({ ...m, was: opts.monthlyNow[m.key], now: on[m.key], ok: !m.use || on[m.key] === m.amount }));
      return { monthly, calc, state: now, lines, bp, ledger, own, match: ledger.match && !!own?.match && monthly.every((m) => m.ok) };
    };
    const after = verdict();
    engine.reopen();
    return { before, opts, plan, after, again: verdict() };
  };

  const { before, opts, plan, after, again } = through(start);
  if ((before.state.isRefi === true) !== isRefi) out.notes.push(`the scenario is a ${before.state.isRefi ? "refinance" : "purchase"}, the statement is not`);
  if (!!buildPlan(statement, opts).settled !== checksOut(statement)) out.notes.push("NOT RIGHT: the review starts on the wrong side of Keep mine");
  if (statement.sellerLine) { const l = statement.lines.find((x) => x.id === statement.sellerLine); out.notes.push(`the review flags ${l.label} ${usd(l.debit)} as the seller's`); }
  out.lines = after.lines;
  out.monthly = after.monthly;
  out.takenOff = plan.hidden.filter((k) => Number(before.state[k]) > 0).map((k) => ({ row: labels[k], was: cents(before.state[k]) }));
  out.phantom = after.bp.phantom;
  out.totals = { debit: st.debit, credit: st.credit, closingCosts: cents(after.calc.totalClosingCosts), prepaids: cents(after.calc.totalPrepaidExp) };
  out.ledger = after.ledger;
  out.appSays = after.own ? (after.own.match ? "matches to the cent" : `off by ${usd(after.own.diff)}: ${after.own.off.map((p) => p.name).join(", ")}`) : "the statement's figures are not in use";
  const keys = [...FEE_META.map((m) => m.key), "salesPrice", "downPct", "closingMonth", "closingDay", "closingYear"];
  out.reopened = {
    changed: keys.filter((k) => again.state[k] !== after.state[k]).map((k) => ({ field: k, saved: after.state[k], opens: again.state[k] })),
    due: again.bp.due, match: again.match,
  };
  const off = through(nudged(before.state, { isRefi }));
  out.fromOff = { monthly: off.again.monthly, match: off.after.match, reopened: off.again.match, diff: off.after.ledger.diff, needWas: cents(off.before.calc.cashToClose) };
  out.match = after.match && again.match && !out.reopened.changed.length && off.after.match && off.again.match && !out.notes.some((n) => n.startsWith("NOT RIGHT"));
  return out;
}

function print(o) {
  say(`\n${"═".repeat(112)}\n${o.loan}${o.transaction ? ` · ${o.transaction} · app run on ${o.source}.json · scenario: ${o.state}` : ""}`);
  o.notes.forEach((n) => say(`  note: ${n}`));
  if (o.error) { say(`  COULD NOT RUN: ${o.error}`); return; }
  if (o.state === "SYNTHETIC") {
    say("  !! SYNTHETIC SCENARIO: not the client's own Blueprint. It tests the mapping and the app's conventions only.");
    o.assumed.forEach((n) => say(`     · ${n}`));
  }
  if (o.reader) {
    const r = o.reader;
    say(`\n  READER vs TRUTH: ${r.ok ? "every line right" : `${r.matched} right, ${r.missing.length} missing, ${r.extra.length} extra, ${r.amount.length} wrong amount, ${r.column.length} wrong column, ${r.fields.length} header fields`}`);
    const ln = (l) => `${l.section ? `[${l.section}] ` : ""}${l.description}  D ${usd(l.debit || 0)}  C ${usd(l.credit || 0)}`;
    r.missing.forEach((l) => say(`    missing  ${ln(l)}`));
    r.extra.forEach((l) => say(`    extra    ${ln(l)}`));
    r.amount.forEach((p) => say(`    amount   ${ln(p.truth)}  →  read D ${usd(p.reading.debit)} C ${usd(p.reading.credit)}`));
    r.column.forEach((p) => say(`    column   ${ln(p.truth)}  →  read in the other column`));
    r.fields.forEach((f) => say(`    field    ${f.field}: ${f.truth} → read ${f.reading}`));
  } else say("\n  READER vs TRUTH: not checked (needs both truth.json and reading.json)");
  say(`  The app's own check that the lines add up: ${o.sumsOk === null ? "no printed totals" : o.sumsOk ? "yes" : "NO"}`);

  say(`\n  EVERY LINE\n  ${cut("Statement", 52)}${col("Charge", 14)}${col("Credit", 14)}  Where it lands`);
  o.lines.forEach((l) => say(`  ${cut(l.description, 52)}${col(l.debit ? usd(l.debit) : "", 14)}${col(l.credit ? usd(l.credit) : "", 14)}  ${l.where}${l.misread ? `   << the app calls it ${l.misread}; it is ${componentName(l.component).toLowerCase()}` : ""}`));
  if (o.takenOff.length) say(`  Taken off the sheet (not on the statement): ${o.takenOff.map((t) => `${t.row} ${usd(t.was)}`).join(", ")}`);
  [["Monthly", o.monthly], ["Monthly, started off it and reopened", o.fromOff.monthly]].forEach(([t, l]) => l.forEach((m) => say(`  ${t}: ${m.key === "ins" ? "insurance" : "property tax"} was ${usd(m.was)}, statement ${usd(m.amount)}, now ${usd(m.now)}${m.use ? (m.ok ? "" : "   << NOT THE STATEMENT'S") : " (not ticked)"}`)));
  o.phantom.forEach((p) => say(`  Added by the Blueprint with no line behind it: ${p.label} ${usd(p.amount)}`));

  const g = o.ledger;
  say(`\n  LEDGER (what each part adds to the cash needed)\n  ${cut("", 32)}${col("Statement", 16)}${col("Blueprint", 16)}${col("Difference", 16)}`);
  g.rows.forEach((r) => say(`  ${cut(r.name, 32)}${col(usd(r.statement), 16)}${col(usd(r.blueprint), 16)}${col(r.diff ? usd(r.diff) : "·", 16)}`));
  say(`  ${"-".repeat(80)}`);
  say(`  ${cut("Cash needed, before deposits", 32)}${col(usd(g.statementNeed), 16)}${col(usd(g.blueprintNeed), 16)}${col(g.needDiff ? usd(g.needDiff) : "·", 16)}`);
  say(`  ${cut("Balance due (to borrower)", 32)}${col(usd(g.statementDue), 16)}${col(usd(g.blueprintDue), 16)}${col(g.diff ? usd(g.diff) : "·", 16)}`);
  say(`  Statement totals: ${usd(o.totals.debit)} charged, ${usd(o.totals.credit)} credited. Blueprint: closing costs ${usd(o.totals.closingCosts)}, prepaids ${usd(o.totals.prepaids)}`);
  if (g.linesAddUp === false) say("  The statement's own lines do not come to its printed balance: a line was missed.");
  say(`  The app's own strip: ${o.appSays}${o.optIn ? " (an estimate)" : ""}`);
  say(`  Saved and reopened on a fresh page: ${o.reopened.changed.length ? `CHANGES ${o.reopened.changed.map((c) => `${c.field} ${c.saved} → ${c.opens}`).join(", ")}` : "nothing changes"}, balance ${usd(o.reopened.due)}, ${o.reopened.match ? "match" : "NO MATCH"}`);
  say(`  Started from another price, loan, date and credits: ${o.fromOff.match ? "match" : `NO MATCH, ${usd(o.fromOff.diff)}`}; reopened: ${o.fromOff.reopened ? "match" : "NO MATCH"}`);
  say(`  ${o.match ? "MATCH" : `MISMATCH by ${usd(g.diff)} (${usd(g.needDiff)} before deposits)`}`);
}

const results = [];
for (const dir of loans) {
  let o;
  try { o = await run(dir); } catch (e) { o = { loan: path.basename(dir), notes: [], error: e.message }; }
  results.push(o); print(o);
}
if (flag("--json")) console.log(JSON.stringify({ staleInputs, effectLines, loans: results }, null, 1));
say(`\n${results.filter((r) => r.match).length} of ${results.length} match.`);
process.exitCode = results.some((r) => r.error) ? 2 : results.every((r) => r.match) ? 0 : 1;
