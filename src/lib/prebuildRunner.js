// src/lib/prebuildRunner.js
//
// The ?prebuild= batch (Chris 2026-12-24): for each closed Arive file, find or
// make the client, then add "As closed" and "Refi at 0.5% lower" where they do
// not exist yet. Safe to run again: what exists is read, never written. It
// only ever reads Arive, and it calls nothing that sends, shares or invites.
//
// Pure of React: MortgageBlueprint.jsx hands in the API calls and `compute`,
// which runs one state through the app's own engine.

import { householdCoEmail } from "./arivePrefill.js";
import { CLOSED_NAME, REFI_NAME, PREBUILT_VISIBILITY, prebuildSkip, prebuiltSummary, prebuiltWarnings } from "./prebuiltRefi.js";

export const QUEUE_KEY = "bp_prebuild_queue";
export const RESULTS_KEY = "bp_prebuild_results";
/** Ops allows 60 calls a minute; a file takes up to six. */
export const MIN_FILE_MS = 8000;

const low = (v) => String(v || "").trim().toLowerCase();
const nameKey = (v) => low(v).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const phoneKey = (v) => String(v || "").replace(/\D/g, "").slice(-10);
const signedOut = (e) => /Session expired|Not authenticated/i.test(e?.message || "");
const busy = (e) => /\b429\b|too many|rate limit/i.test(e?.message || "");

/**
 * "guid,guid" → [{ guid, client }], junk and repeats dropped. "guid:<client id>"
 * names the client by hand and "guid:new" says it is a new person, for a file
 * that stopped on a name that is already in the book.
 */
export function parsePrebuildList(text) {
  const seen = new Set(), out = [];
  let raw = text;
  try { const j = JSON.parse(text); if (Array.isArray(j)) raw = j.join(","); } catch { /* a plain list */ }
  for (const part of String(raw || "").split(/[\s,]+/)) {
    const m = part.match(/^([\w-]{6,64})(?::([\w-]{3,64}))?$/);
    if (!m || seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({ guid: m[1], client: m[2] || "" });
  }
  return out;
}

/** The queue this page was opened with: the URL first, then the tab's own list. */
export function readPrebuildQueue(search, storage) {
  let list = [];
  try { list = parsePrebuildList(new URLSearchParams(search).get("prebuild")); } catch { /* none */ }
  if (!list.length) { try { list = parsePrebuildList(storage.getItem(QUEUE_KEY)); } catch { /* storage blocked */ } }
  return list;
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
  if (same.length === 1 && sure.length === 1) return { client: same[0], byName: true };
  return { ask: same.length > 1 ? "more than one client has this name" : "a client with this name has a different email" };
}

const first = (x) => (Array.isArray(x) ? x[0] : x);

/**
 * deps: fetchImport(guid), fetchBookClients(), createBorrower(body),
 *   fetchScenarios(clientId), createScenario(body),
 *   closedState(payload), refiState(payload)  complete states to start from,
 *   compute(state) → { state, calc, calcSummary }  the app's engine; saves nothing,
 *   onProgress({ done, total, guid, step, results }), sleep(ms), now()
 */
export async function runPrebuild(queue, deps) {
  const { onProgress = () => {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now() } = deps;
  const results = [];
  let book = null, stop = "";
  // Reads only: asking twice for a write could make two.
  const read = async (f) => {
    try { return await f(); } catch (e) {
      if (signedOut(e)) throw e;
      await sleep(busy(e) ? 30000 : 3000);
      return f();
    }
  };

  for (let i = 0; i < queue.length; i += 1) {
    const { guid, client: named } = queue[i];
    const r = { guid, clientId: null, closed: null, refi: null, refiScenarioId: null, closedScenarioId: null, error: null, warnings: [], summary: null };
    results.push(r);
    const say = (step) => onProgress({ done: i, total: queue.length, guid, step, results });
    const started = now();
    const failed = (what, e) => { r[what] = "error"; r.error = [r.error, e?.message || "failed"].filter(Boolean).join("; "); if (signedOut(e)) stop = "Signed out before this file. Sign in and run it again."; };
    if (stop) { r.closed = r.refi = "error"; r.error = stop; continue; }
    try {
      say("Reading the Arive file");
      const payload = await read(() => deps.fetchImport(guid));
      if (!payload?.borrower) throw new Error("Arive no longer has this file");
      const skip = prebuildSkip(payload);
      if (skip) { r.closed = r.refi = "skipped"; r.reason = skip; r.warnings.push(`${skip}: not refinanced this way`); continue; }

      say("Finding the client");
      book ||= (await read(deps.fetchBookClients)) || [];
      let client = null;
      if (named && named !== "new") {
        client = book.find((b) => String(b.id) === named) || null;
        if (!client) throw new Error("the client named for this file is not in this book");
      } else if (!named) {
        const hit = pickPrebuildClient(book, payload);
        if (hit.ask) throw new Error(`${hit.ask}: run it again as guid:<client id> or guid:new`);
        client = hit.client;
        if (hit.byName) r.warnings.push("client matched by name, not email");
      }
      if (!client) {
        const b = payload.borrower;
        const body = { name: b.name, status: "active", source: "blueprint-arive", match_household: true };
        if (b.email) body.email = b.email;
        const co = householdCoEmail(b.email, "", payload);
        if (co) body.coborrower_email = co;
        if (b.phone) body.phone = b.phone;
        if (b.credit_score) body.credit_score = b.credit_score;
        if (b.first_time_buyer != null) body.first_time_buyer = b.first_time_buyer;
        client = first(await deps.createBorrower(body));
        if (!client?.id) throw new Error("could not create the client");
        r.client = client._deduplicated ? "exists" : "created";
        if (!book.some((x) => x.id === client.id)) book.push({ id: client.id, name: client.name || b.name, email: client.email || b.email || "", phone: client.phone || b.phone || "", coborrower_email: client.coborrower_email || co || "" });
        deps.onClient?.(client);
      } else r.client = "exists";
      r.clientId = client.id;

      const rows = await read(() => deps.fetchScenarios(client.id));
      if (!Array.isArray(rows)) throw new Error("could not read the client's scenarios");
      const find = (name) => rows.find((s) => low(s.name) === low(name));
      const add = async (name, type, state) => {
        const c = await deps.compute(state);
        const s = first(await deps.createScenario({ borrower_id: client.id, name, type, borrower_visibility: PREBUILT_VISIBILITY, state_data: c.state, calc_summary: c.calcSummary }));
        if (!s?.id) throw new Error(`could not save ${name}`);
        return { id: s.id, ...c };
      };

      const closed = find(CLOSED_NAME);
      if (closed) { r.closed = "exists"; r.closedScenarioId = closed.id; } else {
        try {
          say("Adding the loan as it closed");
          const state = deps.closedState(payload);
          r.closedScenarioId = (await add(CLOSED_NAME, state.isRefi === true ? "refi" : "purchase", state)).id;
          r.closed = "created";
        } catch (e) { failed("closed", e); if (stop) throw e; }
      }

      const refi = find(REFI_NAME);
      say(refi ? "Reading the refinance already there" : "Building the refinance");
      const want = deps.refiState(payload);
      if (refi) {
        r.refi = "exists"; r.refiScenarioId = refi.id;
        const c = await deps.compute(refi.state_data);
        r.summary = prebuiltSummary(c.state, c.calc);
        if (Math.abs(r.summary.originalAmount - want.refiOriginalAmount) > 1 || r.summary.closedDate !== (want.refiClosedDate || "")) r.warnings.push("the refinance already there is not on this file's loan");
      } else {
        const c = await add(REFI_NAME, "refi", want);
        r.refi = "created"; r.refiScenarioId = c.id;
        r.summary = prebuiltSummary(c.state, c.calc);
      }
      r.warnings.push(...prebuiltWarnings(payload, r.summary, { today: new Date(now()) }));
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
