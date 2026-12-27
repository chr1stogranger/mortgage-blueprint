// src/lib/prebuildRunner.js
//
// The ?prebuild= batch (Chris 2026-12-24): for each closed Arive file, find or
// make the client, then add "As closed" and "Refi at 0.5% lower" where they do
// not exist yet. Safe to run again: what exists is read, never written, except
// that a rebuild replaces a refinance no person has touched (machineMade), and an
// "As closed" from before rows carried their file is marked with it (that one key
// and nothing else), and a rebuild puts right one that says primary home where the
// file says second home or rental (its purpose and nothing else). Nothing is deleted without prune, and then only a second
// "As closed" this tool made by mistake (orphans). It only ever reads Arive, and
// it calls nothing that sends, shares or invites.
//
// A client can have two closed loans, so a scenario is matched by the Arive file
// it was built from (state key prebuiltFrom), and one from before that key by its
// own loan facts (loanRows). Never by name alone: a second loan has its own pair,
// "As closed · 123 Main St" and "Refi at 0.5% lower · 123 Main St".
//
// Pure of React: MortgageBlueprint.jsx hands in the API calls and `compute`,
// which runs one state through the app's own engine.

import { householdCoEmail } from "./arivePrefill.js";
import { CLOSED_NAME, REFI_NAME, REFI_RATE_DROP, PREBUILT_VISIBILITY, prebuildSkip, prebuiltSummary, prebuiltWarnings, closedHomeFigures, editSignature, loanFacts, refiIsOf, closedIsOf, closedNear, closedAmount, closedEdits, closedPurposeOff, closedHandEdits, streetKey, firstPaymentOf } from "./prebuiltRefi.js";

export const QUEUE_KEY = "bp_prebuild_queue";
export const RESULTS_KEY = "bp_prebuild_results";
/** Ops allows 60 calls a minute; a file takes up to six. */
export const MIN_FILE_MS = 8000;

const low = (v) => String(v || "").trim().toLowerCase();
const nameKey = (v) => low(v).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const phoneKey = (v) => String(v || "").replace(/\D/g, "").slice(-10);
const signedOut = (e) => /Session expired|Not authenticated/i.test(e?.message || "");
// No answer at all (Chrome, Safari, Firefox): the call may or may not have arrived.
const dropped = (e) => /failed to fetch|load failed|networkerror|network request failed/i.test(e?.message || "");
const FETCH_TRIES = 3;
const busy = (e) => /\b429\b|too many|rate limit/i.test(e?.message || "");

/**
 * "guid,guid" → [{ guid, client }], junk and repeats dropped. "guid:<client id>"
 * names the client by hand and "guid:new" says it is a new person, for a file
 * that stopped on a name that is already in the book. "guid:rebuild" builds that
 * file's refinance again (both: "guid:<client id>:rebuild").
 */
export function parsePrebuildList(text) {
  const seen = new Set(), out = [];
  let raw = text;
  try { const j = JSON.parse(text); if (Array.isArray(j)) raw = j.join(","); } catch { /* a plain list */ }
  for (const part of String(raw || "").split(/[\s,]+/)) {
    const m = part.match(/^([\w-]{6,64})(?::([\w-]{3,64}))?(:rebuild)?$/);
    if (!m || seen.has(m[1])) continue;
    seen.add(m[1]);
    const rebuild = !!m[3] || m[2] === "rebuild";
    out.push({ guid: m[1], client: m[2] === "rebuild" ? "" : m[2] || "", ...(rebuild ? { rebuild } : {}) });
  }
  return out;
}

/** Results of a run the page was refreshed out of, so the next run does not write over them. */
export function earlierResults(storage) {
  try {
    const was = JSON.parse(storage.getItem(RESULTS_KEY));
    return was?.done === false ? [...(was.earlier || []), ...(was.results || [])] : [];
  } catch { return []; }
}

/** The queue this page was opened with: the URL first, then the tab's own list. */
export function readPrebuildQueue(search, storage) {
  let list = [];
  let all = false, prune = false;
  try { const q = new URLSearchParams(search); list = parsePrebuildList(q.get("prebuild")); all = q.get("rebuild") === "1"; prune = q.get("prune") === "1"; } catch { /* none */ }
  if (!list.length) { try { list = parsePrebuildList(storage.getItem(QUEUE_KEY)); } catch { /* storage blocked */ } }
  return all || prune ? list.map((x) => ({ ...x, ...(all ? { rebuild: true } : {}), ...(prune ? { prune } : {}) })) : list;
}

const near = (a, b, by = 1) => Math.abs((Number(a) || 0) - (Number(b) || 0)) <= by;
/** "As closed · 123 Main St" → "123 Main St"; "" for the plain name; null for any other name. */
const labelOf = (name, base) => {
  const t = String(name || "").trim();
  if (low(t) === low(base)) return "";
  return low(t).startsWith(low(`${base} · `)) ? t.slice(base.length + 3).trim() : null;
};
const withLabel = (base, label) => (label ? `${base} · ${label}` : base);

/** Reads exactly as a machine left it: the batch's mark and signature, or the pilot's own shape. */
const untouched = (row) => {
  const s = row.state_data || {}, mark = s.refiPrebuilt;
  if (row.borrower_visibility !== PREBUILT_VISIBILITY) return false;
  if (mark) return mark.on === true && mark.sig === editSignature(s);
  // The plain name, or the one settleLabel gave it beside another loan's.
  return (row.name === REFI_NAME || row.name.startsWith(`${REFI_NAME} · `)) && s.refiHasStatement === false && s.refiPurpose === "Rate/Term" && s.rateCustom === true
    && near(s.rate, s.refiCurrentRate - REFI_RATE_DROP, 0.0006) && !(Number(s.refiNewLoanAmtOverride) > 0);
};

/**
 * May this saved refinance be replaced? Only one a machine made and nobody has
 * changed or shown a client: still hidden, and either
 *   1. it carries the batch's mark, still on, and every answer a person could
 *      have changed reads exactly as it was built; or
 *   2. it has no mark (the pilot) and reads as the pilot built it: this file's
 *      loan and closing day, at exactly the built rate, with no statement and
 *      no typed amount.
 * When it was last saved says nothing: opening a scenario can save it.
 * Anything in doubt is a person's work. → "" or why not.
 */
export function machineMade(row, want) {
  const s = row?.state_data;
  if (!s || labelOf(row.name, REFI_NAME) === null || row.type !== "refi" || s.isRefi !== true) return "it is not a refinance this tool made";
  if (row.borrower_visibility !== PREBUILT_VISIBILITY) return "it has been shown to the client";
  if (s.prebuiltFrom && want.prebuiltFrom && s.prebuiltFrom !== want.prebuiltFrom) return "it is another loan's";
  if (s.refiPrebuilt) return untouched(row) ? "" : "somebody has changed it";
  const thisLoan = near(s.refiCurrentRate, want.refiCurrentRate, 0.0006) && near(s.refiOriginalAmount, want.refiOriginalAmount) && (s.refiClosedDate || "") === (want.refiClosedDate || "");
  return thisLoan && untouched(row) ? "" : "it does not read as built by this tool";
}

/**
 * This file's own two rows among the client's scenarios, and the other loans'
 * rows that carry the tool's names. By the file's id first; a row without one is
 * this file's only when its own loan agrees (refiIsOf, closedIsOf), or, for an
 * "As closed", when it is that loan with the amount corrected from its closing
 * statement (closedNear). `only`: no other file of this client has been seen, so
 * one unmarked "As closed" at the file's rate is enough.
 * `closeds` = every "As closed" this loan has: more than one is a mistake
 * (settleClosed says which to keep).
 */
export function loanRows(rows, guid, facts, { only = false } = {}) {
  const kindOf = (r) => {
    const s = r?.state_data;
    if (labelOf(r?.name, REFI_NAME) !== null) return "refi";
    if (labelOf(r?.name, CLOSED_NAME) !== null) return "closed";
    return s?.prebuiltFrom ? (s.refiPrebuilt ? "refi" : "closed") : "";
  };
  const named = (r) => labelOf(r.name, REFI_NAME) !== null || labelOf(r.name, CLOSED_NAME) !== null;
  const out = { closed: null, refi: null, others: [], closeds: [] };
  // A copy somebody made keeps the id under a name of its own: the tool's name wins.
  const list = (rows || []).filter((r) => r && kindOf(r)).sort((a, b) => named(b) - named(a));
  const claim = (r) => { const k = kindOf(r); if (out[k]) return false; out[k] = r; return true; };
  const left = list.filter((r) => !(r.state_data?.prebuiltFrom === guid && claim(r)));
  for (const r of left) {
    const s = r.state_data;
    if (s?.prebuiltFrom === guid || (!named(r) && s?.prebuiltFrom)) continue;
    const mine = !s?.prebuiltFrom && s && (kindOf(r) === "refi" ? refiIsOf(s, facts) : closedIsOf(s, facts));
    if (!(mine && claim(r))) out.others.push(r);
  }
  // The same loan under a corrected amount: an unmarked row, when none of this
  // file's own is there or the one that is was made by this tool.
  const loose = out.closed && out.closed.state_data?.prebuiltFrom !== guid ? [] : out.others.filter((r) => kindOf(r) === "closed" && r.state_data && !r.state_data.prebuiltFrom);
  const near = loose.filter((r) => closedNear(r.state_data, facts) === "near");
  const lone = only && loose.length === 1 && !out.others.some((r) => kindOf(r) === "refi") && closedNear(loose[0].state_data, facts) ? loose : [];
  const found = near.length ? near : lone;
  if (found.length) { out.others = out.others.filter((r) => !found.includes(r)); out.closed ||= found[0]; }
  out.closeds = [...new Set([out.closed, ...list.filter((r) => kindOf(r) === "closed" && named(r) && r.state_data?.prebuiltFrom === guid), ...found])].filter(Boolean);
  return out;
}

/**
 * Which of a loan's "As closed" rows is the loan, and which are second copies
 * this tool made (`orphans`: marked with this file, hidden, no statement, never
 * the chosen scenario, and reading key for key as it is built). The one with a
 * statement wins, then the one a person has worked on, then the plain name.
 * `freshOf(state)` is the file built again for that row (freshClosed).
 */
export function settleClosed(closeds, guid, freshOf) {
  const rows = closeds.map((row, i) => {
    const s = row.state_data || {}, edits = closedEdits(s, freshOf(s));
    return { row, i, edits, statement: !!s.settled, marked: s.prebuiltFrom === guid, plain: labelOf(row.name, CLOSED_NAME) === "",
      copy: s.prebuiltFrom === guid && row.borrower_visibility === PREBUILT_VISIBILITY && !row.chosen_at && !s.settled && !s.feesFrom && !edits.length };
  }).sort((a, b) => b.statement - a.statement || a.copy - b.copy || b.marked - a.marked || b.plain - a.plain || String(a.row.created_at || "").localeCompare(String(b.row.created_at || "")) || a.i - b.i);
  const [kept, ...rest] = rows;
  return { closed: kept.row, orphans: rest.filter((x) => x.copy).map((x) => x.row), left: rest.filter((x) => !x.copy) };
}

const monthYear = (day) => {
  const m = String(day || "").match(/^(\d{4})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "";
};
const streetOf = (address) => String(address || "").split(",")[0].replace(/\s+/g, " ").trim().slice(0, 40);
/**
 * A second loan's own label: its street; with the month it closed when another
 * of the client's loans is on that street; numbered if even that is taken.
 */
export function pairLabel({ address, closed, others = [], taken = [] }) {
  const street = streetOf(address), month = monthYear(closed), key = streetKey(address);
  const sameHome = !!key && others.some((r) => streetKey(r?.state_data?.propertyAddress) === key);
  const label = !street ? month || "2nd loan" : sameHome && month ? `${street} · ${month}` : street;
  const used = (l) => taken.some((t) => low(t) === low(l));
  let out = label;
  for (let i = 2; used(out); i += 1) out = `${label} (${i})`;
  return out;
}

/** A name-only match whose scenarios are all on some other home: not safely this person. */
export function otherHome(rows, payload) {
  const home = streetKey(payload?.prefill?.propertyAddress);
  const theirs = (rows || []).map((s) => streetKey(s?.state_data?.propertyAddress)).filter(Boolean);
  return !!home && theirs.length > 0 && !theirs.includes(home);
}

/**
 * Whose file this is, among the book's clients. By email with Ops' own
 * household rules, then by name when nothing says it is somebody else.
 * → { client } | { client: null } (nobody) | { ask } (a person has to say)
 */
export function pickPrebuildClient(rows, payload) {
  const list = Array.isArray(rows) ? rows : [];
  const p = low(payload?.borrower?.email), c = low(payload?.coborrower?.email);
  const byEmail = (p && list.find((r) => low(r.email) === p))
    || (p && list.find((r) => low(r.coborrower_email) === p))
    || (c && c !== p && list.find((r) => low(r.email) === c));
  if (byEmail) return { client: byEmail };
  const name = nameKey(payload?.borrower?.name);
  if (!name || name === "unknown") return p ? { client: null } : { ask: "the file has no borrower name or email" };
  const same = list.filter((r) => nameKey(r.name) === name);
  if (!same.length) return { client: null };
  const phone = phoneKey(payload?.borrower?.phone);
  const sure = same.filter((r) => !low(r.email) || !p || (phone.length === 10 && phoneKey(r.phone) === phone));
  if (same.length === 1 && sure.length === 1) return { client: same[0], byName: true }; // the runner then checks the home (otherHome)
  return { ask: same.length > 1 ? "more than one client has this name" : "a client with this name has a different email" };
}

const first = (x) => (Array.isArray(x) ? x[0] : x);
const nameTaken = (rows, name, except) => rows.some((s) => s.id !== except && low(s.name) === low(name));

/**
 * What this file's pair is called: "" (the plain names) or its street. The pair
 * a person can already see decides, then whoever holds a plain name keeps it.
 * One mix-up is put right on a rebuild: this loan's "As closed" is plain while
 * another loan's untouched refinance holds the plain refinance name (one client,
 * one name, two files, before rows carried their file). That one is renamed to
 * its own home, so the end is the same whichever file runs first.
 */
async function settleLabel({ mine, rows, payload, facts, rebuild, deps, r }) {
  const { closed, refi, others } = mine;
  const labels = (list) => list.map((s) => labelOf(s.name, CLOSED_NAME) ?? labelOf(s.name, REFI_NAME)).filter((l) => l !== null);
  const plainHeld = others.filter((s) => labels([s])[0] === "");
  const own = closed ? labelOf(closed.name, CLOSED_NAME) : null;
  let label, refiLabel;
  if (own !== null) label = own;
  else if (!plainHeld.length) label = refi ? labelOf(refi.name, REFI_NAME) || "" : "";
  else {
    const kept = refi ? labelOf(refi.name, REFI_NAME) : null;
    label = kept || pairLabel({ address: payload?.prefill?.propertyAddress, closed: facts.closed, others, taken: labels(others) });
  }
  const plainRefi = refi && labelOf(refi.name, REFI_NAME) === "";
  const squatter = label === "" && !plainRefi ? plainHeld.find((s) => labelOf(s.name, REFI_NAME) === "") : null;
  if (squatter) {
    const s = squatter.state_data || {};
    const theirs = pairLabel({ address: s.propertyAddress, closed: s.refiClosedDate, others: [...(closed ? [closed] : []), { state_data: { propertyAddress: payload?.prefill?.propertyAddress } }], taken: labels(others.filter((o) => o !== squatter && labelOf(o.name, REFI_NAME) !== null)) });
    if (rebuild && untouched(squatter)) {
      const name = withLabel(REFI_NAME, theirs);
      await deps.updateScenario({ id: squatter.id, name });
      squatter.name = name;
      r.renamedOther = true;
    } else refiLabel = pairLabel({ address: payload?.prefill?.propertyAddress, closed: facts.closed, others, taken: labels(others) });
  }
  r.pair = label ? "second" : "first";
  const all = [...new Set(labels(rows).filter(Boolean).concat(label || []))].sort();
  r.loanIndex = label ? all.indexOf(label) + 2 : 1;
  return { label, refiLabel: refiLabel ?? label };
}

/**
 * Deletes the orphans settleClosed found, once the client's rows, read again, say
 * nothing has moved: the kept "As closed" and its refinance are there and marked
 * with this file, and the orphan is as it was a moment ago. → "" or why not.
 */
async function pruneOrphans({ orphans, keep, refi, guid, clientId, deps, read, r }) {
  const now = await read(() => deps.fetchScenarios(clientId));
  const by = (id) => (Array.isArray(now) ? now : []).find((x) => x.id === id), marked = (id) => by(id)?.state_data?.prebuiltFrom === guid;
  if (!marked(keep) || !marked(refi)) return "the scenarios that stay could not be confirmed";
  r.deleted = [];
  for (const o of orphans) {
    const x = by(o.id);
    if (!x || x.id === keep || x.id === refi || x.chosen_at || x.borrower_visibility !== PREBUILT_VISIBILITY || JSON.stringify(x.state_data) !== JSON.stringify(o.state_data)) return "it changed while this was running";
    await deps.deleteScenario(o.id);
    r.deleted.push(o.id);
  }
  return "";
}

/**
 * deps: fetchImport(guid), fetchBookClients(), createBorrower(body),
 *   fetchScenarios(clientId), createScenario(body), updateScenario({ id, state_data, calc_summary, name? }),
 *   deleteScenario(id)  used with prune only,
 *   closedState(payload), refiState(payload, closed)  complete states to start
 *     from; closed = closedHomeFigures() of the client's "As closed" scenario,
 *   compute(state) → { state, calc, calcSummary }  the app's engine; saves nothing,
 *   onProgress({ done, total, guid, step, results }), sleep(ms), now()
 */
export async function runPrebuild(queue, given) {
  const { onProgress = () => {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now() } = given;
  // A dropped connection is tried again up to three times. What it was sending
  // may have arrived, so a new row is looked for first (`landed`) and never made twice.
  const online = async (f, landed) => {
    for (let n = 0; ; n += 1) {
      try { return await f(); } catch (e) {
        if (!dropped(e) || n >= FETCH_TRIES) throw e;
        await sleep(2000 * 2 ** n);
        const there = landed && await landed();
        if (there) return there;
      }
    }
  };
  // Saving the same figures over a row twice is the same as once. A delete is never repeated.
  const deps = { ...given, updateScenario: (u) => online(() => given.updateScenario(u)) };
  const results = [], filesOf = new Map(); // client id → the funded files this run has read for them
  let book = null, stop = "";
  // Reads only: asking twice for a write could make two.
  const read = async (f) => {
    try { return await online(f); } catch (e) {
      if (signedOut(e) || dropped(e)) throw e;
      await sleep(busy(e) ? 30000 : 3000);
      return online(f);
    }
  };

  for (let i = 0; i < queue.length; i += 1) {
    const { guid, client: named, rebuild, prune } = queue[i];
    const r = { guid, clientId: null, pair: null, loanIndex: null, closed: null, refi: null, refiScenarioId: null, closedScenarioId: null, error: null, warnings: [], summary: null };
    results.push(r);
    const say = (step) => onProgress({ done: i, total: queue.length, guid, step, results });
    const started = now();
    const failed = (what, e) => { r[what] = "error"; r.error = [r.error, e?.message || "failed"].filter(Boolean).join("; "); if (signedOut(e)) stop = "Signed out before this file. Sign in and run it again."; };
    if (stop) { r.closed = r.refi = "error"; r.error = stop; continue; }
    try {
      say("Reading the Arive file");
      const payload = await read(() => deps.fetchImport(guid));
      if (!payload?.borrower) throw new Error("Arive no longer has this file");
      if (payload.partial) { r.partial = true; r.missing = payload.missing || []; }
      const skip = prebuildSkip(payload);
      if (skip) { r.closed = r.refi = "skipped"; r.reason = skip; r.warnings.push(`${skip}: not refinanced this way`); continue; }

      if (!(Number(payload.prefill?.rate) > 0)) throw new Error(`no interest rate on the file${payload.partial ? `: ${payload.reason || "Arive gave only part of it"}` : ""}. Nothing was built`);

      say("Finding the client");
      book ||= (await read(deps.fetchBookClients)) || [];
      let client = null, byName = false;
      if (named && named !== "new") {
        client = book.find((b) => String(b.id) === named) || null;
        if (!client) throw new Error("the client named for this file is not in this book");
      } else if (!named) {
        const hit = pickPrebuildClient(book, payload);
        if (hit.ask) throw new Error(`${hit.ask}: run it again as guid:<client id> or guid:new`);
        client = hit.client;
        byName = !!hit.byName;
      }
      if (!client) {
        const b = payload.borrower;
        const body = { name: b.name, status: "closed", source: "blueprint-arive", match_household: true };
        if (b.email) body.email = b.email;
        const co = householdCoEmail(b.email, "", payload);
        if (co) body.coborrower_email = co;
        if (b.phone) body.phone = b.phone;
        if (b.credit_score) body.credit_score = b.credit_score;
        if (b.first_time_buyer != null) body.first_time_buyer = b.first_time_buyer;
        client = first(await online(() => deps.createBorrower(body), async () => {
          const known = new Set(book.map((x) => x.id)), now2 = (await read(deps.fetchBookClients)) || [];
          return pickPrebuildClient(now2.filter((x) => !known.has(x.id)), payload).client;
        }));
        if (!client?.id) throw new Error("could not create the client");
        r.client = client._deduplicated ? "exists" : "created";
        if (!book.some((x) => x.id === client.id)) book.push({ id: client.id, name: client.name || b.name, email: client.email || b.email || "", phone: client.phone || b.phone || "", coborrower_email: client.coborrower_email || co || "" });
        deps.onClient?.(client);
      } else { r.client = "exists"; r.clientStatus = client.status || null; } // read only: their label is never changed here
      r.clientId = client.id;

      let rows = await read(() => deps.fetchScenarios(client.id));
      if (!Array.isArray(rows)) throw new Error("could not read the client's scenarios");
      const seen = filesOf.get(client.id) || new Set();
      filesOf.set(client.id, seen.add(guid));
      if (byName) {
        if (otherHome(rows, payload)) throw new Error("a client with this name has a different property address: run it again as guid:<client id> or guid:new");
        r.warnings.push("client matched by name, not email");
      }
      // The refinance's own mark carries a signature of what was built, so a
      // later rebuild can tell nobody has changed it. The rest is what the page
      // would write itself on open: the client's name (no figure reads it), and
      // Jumbo as an answer, not a switch it just made and has to announce.
      const clientName = String(client.name || "").split(",").map((x) => x.trim()).filter(Boolean).join(", ");
      const build = async (state) => {
        const c = await deps.compute({ ...state, prebuiltFrom: guid });
        const s = { ...c.state, prebuiltFrom: guid, ...(clientName ? { borrowerName: clientName } : {}), ...(c.state.autoJumboSwitch ? { autoJumboSwitch: false } : {}) };
        return { ...c, state: s.refiPrebuilt ? { ...s, refiPrebuilt: { ...s.refiPrebuilt, sig: editSignature(s) } } : s };
      };
      const add = async (name, type, state) => {
        const c = await build(state);
        const s = first(await online(
          () => deps.createScenario({ borrower_id: client.id, name, type, borrower_visibility: PREBUILT_VISIBILITY, state_data: c.state, calc_summary: c.calcSummary }),
          async () => {
            const known = new Set(rows.map((x) => x.id)), list = await read(() => deps.fetchScenarios(client.id));
            if (!Array.isArray(list)) throw new Error(`could not tell whether ${name} was saved`);
            return list.find((x) => !known.has(x.id) && x.name === name && x.state_data?.prebuiltFrom === guid);
          },
        ));
        if (!s?.id) throw new Error(`could not save ${name}`);
        return { id: s.id, ...c };
      };

      const facts = loanFacts(payload, new Date(now()));
      const only = [...seen, ...rows.map((x) => x.state_data?.prebuiltFrom).filter(Boolean)].every((x) => x === guid);
      const mine = loanRows(rows, guid, facts, { only });
      let orphans = [];
      // The file as "As closed" is built now. A row from before the import read who
      // lives there says primary: it is compared with a build that says so too.
      const builds = new Map();
      const freshClosed = async (s) => {
        const file = deps.closedState(payload), key = closedPurposeOff(s, file.loanPurpose) ? s.loanPurpose : file.loanPurpose;
        if (!builds.has(key)) builds.set(key, (await build({ ...file, loanPurpose: key })).state);
        return builds.get(key);
      };
      if (mine.closeds.length > 1) {
        say("Two as-closed scenarios for this loan: reading them");
        const fresh = new Map();
        for (const x of mine.closeds) fresh.set(x.state_data, await freshClosed(x.state_data));
        const two = settleClosed(mine.closeds, guid, (s) => fresh.get(s));
        mine.closed = two.closed; orphans = two.orphans;
        if (orphans.length) { r.orphan = orphans[0].id; if (orphans.length > 1) r.orphans = orphans.map((x) => x.id); }
        mine.others.push(...two.left.map((x) => x.row));
        for (const x of two.left) r.warnings.push(`a second as-closed scenario (${x.row.id}) is not an untouched copy${x.edits.length ? ` (${x.edits.slice(0, 5).join(", ")})` : ""}: left alone, look at both`);
        rows = rows.filter((x) => !orphans.includes(x));
      }
      const { closed, refi } = mine;
      if (closed?.state_data && !closed.state_data.prebuiltFrom) {
        // The mark and nothing else: every other key goes back as it was read.
        await deps.updateScenario({ id: closed.id, state_data: { ...closed.state_data, prebuiltFrom: guid } });
        closed.state_data = { ...closed.state_data, prebuiltFrom: guid };
        r.stamped = true;
      }
      const filePurpose = rebuild && closed ? deps.closedState(payload).loanPurpose : "";
      if (closedPurposeOff(closed?.state_data, filePurpose)) {
        say("Checking who lives in the home");
        const edits = closed.borrower_visibility !== PREBUILT_VISIBILITY ? ["shown to the client"] : closedHandEdits(closed.state_data, await freshClosed(closed.state_data));
        if (edits.length) r.warnings.push(`as closed says primary home and the file does not: left alone, somebody has worked on it (${edits.slice(0, 5).join(", ")})`);
        else {
          // The purpose, and the list's copy of it. Every other key goes back as it was read.
          const summary = closed.calc_summary?.loanPurpose !== undefined ? { calc_summary: { ...closed.calc_summary, loanPurpose: filePurpose } } : {};
          await deps.updateScenario({ id: closed.id, state_data: { ...closed.state_data, loanPurpose: filePurpose }, ...summary });
          Object.assign(closed, { state_data: { ...closed.state_data, loanPurpose: filePurpose }, ...summary });
          r.occupancyFixed = true;
        }
      }
      if (closed) {
        const amount = closedAmount(closed.state_data);
        if (amount > 0 && !near(amount, facts.amount) && !near(amount, facts.base)) {
          r.closedAmountDiffers = { scenario: amount, file: facts.amount };
          r.warnings.push(`closedAmountDiffers: as closed $${amount.toLocaleString("en-US")}, Arive file $${facts.amount.toLocaleString("en-US")}`);
        }
      }
      const { label, refiLabel } = await settleLabel({ mine, rows, payload, facts, rebuild, deps, r });
      let home = null; // the as-closed scenario's tax, insurance, HOA and escrow
      if (closed) {
        r.closed = "exists"; r.closedScenarioId = closed.id;
        if (closed.state_data) { say("Reading the loan as it closed"); const c = await deps.compute(closed.state_data); home = closedHomeFigures(c.state, c.calc); }
      } else {
        try {
          say("Adding the loan as it closed");
          const state = deps.closedState(payload);
          const c = await add(withLabel(CLOSED_NAME, label), state.isRefi === true ? "refi" : "purchase", state);
          r.closedScenarioId = c.id; r.closed = "created";
          home = closedHomeFigures(c.state, c.calc);
        } catch (e) { failed("closed", e); if (stop) throw e; }
      }

      say(refi ? "Reading the refinance already there" : "Building the refinance");
      const want = { ...deps.refiState(payload, home), prebuiltFrom: guid };
      // One from before the mark was built on the file's own figures, whatever a statement has said since.
      const asFile = { prebuiltFrom: guid, refiCurrentRate: facts.rate, refiOriginalAmount: facts.amount, refiClosedDate: facts.closed };
      const keep = refi && rebuild ? machineMade(refi, want) && machineMade(refi, asFile) : "";
      if (keep) r.warnings.push(`not rebuilt: ${keep}`);
      let built = refi?.state_data;
      if (refi && rebuild && !keep) {
        say("Rebuilding the refinance");
        const c = await build(want); built = c.state;
        const name = withLabel(REFI_NAME, refiLabel);
        await deps.updateScenario({ id: refi.id, state_data: c.state, calc_summary: c.calcSummary, ...(name !== refi.name && !nameTaken(rows, name, refi.id) ? { name } : {}) });
        r.refi = "rebuilt"; r.refiScenarioId = refi.id;
        r.summary = prebuiltSummary(c.state, c.calc);
      } else if (refi) {
        r.refi = "exists"; r.refiScenarioId = refi.id;
        const c = await deps.compute(refi.state_data);
        r.summary = prebuiltSummary(c.state, c.calc);
        // Built before this loan's own "As closed" was there to read the tax,
        // insurance and HOA from: they may be another loan's.
        if (orphans.length) r.warnings.push(keep ? "this refinance may be built from the second as-closed scenario" : "this loan has a second as-closed scenario: run it again with rebuild=1");
        if (r.closed === "created") r.warnings.push("this refinance was made before its own As closed scenario: rebuild it so tax, insurance and HOA come from the same loan");
      } else {
        const c = await add(withLabel(REFI_NAME, refiLabel), "refi", want); built = c.state;
        r.refi = "created"; r.refiScenarioId = c.id;
        r.summary = prebuiltSummary(c.state, c.calc);
      }
      Object.assign(r, firstPaymentOf(built));
      if (r.refi === "exists" && built?.refiPrebuilt?.on) {
        if (built.refiClosedDate === want.refiClosedDate && r.firstPayment !== firstPaymentOf(want).firstPayment) r.warnings.push("the closing statement shows no interest owed to the end of the month: the first payment was a month earlier than this refinance counts. Run it again with rebuild=1");
        if (built.loanPurpose === "Refi Rate/Term" && want.loanPurpose && want.loanPurpose !== built.loanPurpose) r.warnings.push("this refinance says primary home and the closed loan is not one: run it again with rebuild=1");
      }
      r.originalFrom = home?.original && near(r.summary.originalAmount, home.original.amount) ? "statement" : "file";
      if (orphans.length && prune) {
        say("Removing the second as-closed scenario");
        const why = r.refi !== "rebuilt" && r.refi !== "created" ? "its refinance was not rebuilt from the one that stays (add rebuild=1)" : await pruneOrphans({ orphans, keep: r.closedScenarioId, refi: r.refiScenarioId, guid, clientId: client.id, deps, read, r });
        if (why) r.warnings.push(`not deleted: ${why}`);
      }
      r.warnings.push(...prebuiltWarnings(payload, r.summary, { today: new Date(now()), closed: home }));
    } catch (e) {
      if (!r.closed) r.closed = "error";
      if (!r.refi) failed("refi", e);
      else if (!r.error) r.error = e?.message || "failed";
    } finally {
      onProgress({ done: i + 1, total: queue.length, guid, step: "", results });
      if (i < queue.length - 1 && !stop) await sleep(Math.max(0, MIN_FILE_MS - (now() - started)));
    }
  }
  return results;
}
