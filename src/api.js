/**
 * API helper for Blueprint ↔ Pipeline Supabase communication.
 * All authenticated calls go through Ops API routes at ops.realstack.app.
 * Share link calls carry the borrower's Supabase access token: the link only
 * opens for emails on the borrower's guest list (migration 021).
 */

import { getSession } from './lib/supabaseClient';
import { bookHeader } from './lib/book.js';
import { nameKey } from './lib/clientSearch.js';
import { pipelineOwner, readPipelineCopy, writePipelineCopy } from './lib/pipelineCopy.js';

const API_BASE = import.meta.env.VITE_API_BASE || 'https://ops.realstack.app';

// ─── Authenticated API calls (LO only) ─────────────────────────────────────

function getToken() {
  return localStorage.getItem('bp_token');
}

// ── A loan officer session lasts 12 hours and used to run out mid-day: every
//    call after that was refused until a reload (Chris 2026-12-17: Willard
//    Sample's scenarios would not load). The person's account session is still
//    good, so trade it for a new one, once for everyone waiting. Only ever for
//    the address that was signed in, and never after a deliberate sign-out. ──
let renewing = null;
async function renewSession() {
  let email = '';
  try {
    if (localStorage.getItem('bp_signed_out') === '1') return null;
    email = String(JSON.parse(localStorage.getItem('bp_user') || 'null')?.email || '').trim().toLowerCase();
  } catch { return null; }
  if (!email) return null;
  const s = await getSession();
  if (String(s?.user?.email || '').trim().toLowerCase() !== email) return null;
  const res = await fetch(`${API_BASE}/api/collab?resource=lo-session`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${s.access_token}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (!data?.token || String(data.user?.email || '').trim().toLowerCase() !== email) return null;
  if (localStorage.getItem('bp_signed_out') === '1') return null; // signed out meanwhile
  localStorage.setItem('bp_token', data.token);
  if (typeof window !== 'undefined') window.dispatchEvent?.(new CustomEvent('bp-session-renewed', { detail: data.token }));
  return data.token;
}
let renewFailedAt = 0; // a session that can't be renewed isn't asked about on every call
function renewOnce() {
  if (!renewing && Date.now() - renewFailedAt < 15000) return Promise.resolve(null);
  if (!renewing) renewing = renewSession().catch(() => null).then((t) => { if (!t) renewFailedAt = Date.now(); return t; }).finally(() => { renewing = null; });
  return renewing;
}

export async function authFetch(path, options = {}, retried = false) {
  const token = getToken() || (retried ? null : await renewOnce());
  if (!token) throw new Error('Not authenticated');

  const res = await fetch(`${API_BASE}${path}`, {
    // Per-user data never comes from the browser cache (Christo 2026-09-24):
    // Ops answers with "public, must-revalidate", and a revalidation of a
    // cached /api/scenarios failed CORS in Chrome ("Failed to fetch"), so the
    // recent-scenarios feed silently came back empty and Recents lost every
    // server-side touch. no-store skips the HTTP cache entirely.
    cache: 'no-store',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...bookHeader(), // whose book this tab has open (lib/book.js)
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401) {
    // Refused before anything was done, so asking again is safe. Another call
    // or tab may already have a newer token; else get one.
    const now = getToken();
    const fresh = retried ? null : (now && now !== token ? now : await renewOnce());
    if (fresh) return authFetch(path, options, true);
    // A token Ops just issued was refused too (a deactivated team member, say):
    // stay quiet for ten minutes instead of asking lo-session again every 15 s
    // while My Pipeline keeps polling.
    if (retried) renewFailedAt = Date.now() + 10 * 60_000;
    // Token expired — clear and signal re-auth needed
    if (getToken() === token) localStorage.removeItem('bp_token');
    throw new Error('Session expired. Please sign in again');
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `API error: ${res.status}`);
  }

  return res.json();
}

// ─── Borrowers ──────────────────────────────────────────────────────────────

export async function fetchBorrowers(filter = {}) {
  const params = new URLSearchParams();
  if (filter.id) params.set('id', filter.id);
  if (filter.email) params.set('email', filter.email);
  if (filter.status) params.set('status', filter.status);
  const qs = params.toString();
  return authFetch(`/api/borrowers${qs ? '?' + qs : ''}`);
}

// Everyone in the book, every status, as search rows (id, name, email, phone,
// co-borrower email, status): the list above is active clients only, 500 at
// most. `bookId` reads another book this person works in.
export async function fetchBookClients(bookId = '') {
  const data = await authFetch('/api/borrowers?fields=search', bookId ? { headers: { 'X-Tenant-Id': bookId } } : {});
  return (Array.isArray(data) ? data : []).map(({ id, name, email, phone, coborrower_email, status }) => ({ id, name, email, phone, coborrower_email, status }));
}

export async function createBorrower(data) {
  return authFetch('/api/borrowers', { method: 'POST', body: data });
}

// Fetch a single borrower by id. The Ops endpoint always returns an array
// (`borrowers?id=eq.<uuid>` upstream); this helper unwraps to a single row
// or null if not found. Used by the live-link send flow to re-fetch a row
// right after create/dedup so we're guaranteed to see `share_token`.
export async function fetchBorrowerById(id) {
  if (!id) return null;
  const data = await fetchBorrowers({ id });
  if (Array.isArray(data)) return data[0] || null;
  return data || null;
}

// A client looked up in another book this person works in, without switching.
// null = not there (or not theirs to see).
export async function findBorrowerInBook(id, bookId) {
  const data = await authFetch(`/api/borrowers?id=${encodeURIComponent(id)}`, { headers: { 'X-Tenant-Id': bookId } }).catch(() => null);
  return (Array.isArray(data) ? data[0] : data) || null;
}

// Ops' answer to "which books does this person work in, and which one are you
// answering for". Asked once per page load and sign-in (a switch reloads).
let _books = null;
export function fetchBooks() {
  const token = getToken();
  if (!_books || _books.token !== token) {
    const p = authFetch('/api/pipeline-data?_route=workspaces');
    _books = { token, p };
    p.catch(() => { if (_books?.p === p) _books = null; });
  }
  return _books.p;
}

export async function updateBorrower(data) {
  return authFetch('/api/borrowers', { method: 'PATCH', body: data });
}

// Clients in the book with this email (Ops matches case-insensitively). Used to
// keep two clients from sharing one sign-in email.
export async function findBorrowersByEmail(email) {
  return authFetch(`/api/borrowers?email=${encodeURIComponent(email)}`);
}

// Permanently delete a borrower. The Ops endpoint CASCADES to the borrower's
// scenarios, so this removes the client and every blueprint under them.
export async function deleteBorrower(id) {
  return authFetch('/api/borrowers', { method: 'DELETE', body: { id } });
}

// ─── Scenarios ──────────────────────────────────────────────────────────────

export async function fetchScenarios(borrowerId) {
  return authFetch(`/api/scenarios?borrower_id=${borrowerId}`);
}

// No filter → the server's dashboard route: the 100 most recently updated
// scenarios (id, borrower_id, updated_at, last_opened_at, …). Used to order
// the client list by most-recent blueprint activity.
export async function fetchRecentScenarios() {
  return authFetch('/api/scenarios');
}

export async function fetchScenario(id) {
  return authFetch(`/api/scenarios?id=${id}`);
}

export async function createScenario(data) {
  return authFetch('/api/scenarios', { method: 'POST', body: data });
}

export async function updateScenario(data) {
  return authFetch('/api/scenarios', { method: 'PATCH', body: data });
}

export async function deleteScenarioAPI(id) {
  return authFetch('/api/scenarios', { method: 'DELETE', body: { id } });
}

// ─── Share (public, no auth) ────────────────────────────────────────────────

// Authorization header for share-link calls (signed-in borrower's session).
export async function shareAuthHeaders() {
  const session = await getSession().catch(() => null);
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
}

// Throws an Error carrying .code/.status/.payload so callers can tell
// "not on the guest list" (code 'not_on_list') from a dead link.
export async function fetchSharedData(shareToken) {
  // no-store: per-borrower data, same reason as authFetch.
  const res = await fetch(`${API_BASE}/api/share?token=${shareToken}`, { cache: 'no-store', headers: await shareAuthHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    const e = new Error(err.error || 'Share link not found');
    e.code = err.code || null; e.status = res.status; e.payload = err;
    throw e;
  }
  return res.json();
}

// Headshots of the deal's loan officer and buyer's agent, from Ops (marketing
// profile / partner record): { lo, agent }, each { name, email?, photo } or
// null. Its own request because the photos are ~50-90 KB data URLs. `loEmail`
// is the LO this device is showing, used when the Deal Team has no LO row.
// Never throws: no photo just means initials.
export async function fetchSharedTeamPhotos(shareToken, loEmail) {
  try {
    const lo = loEmail ? `&lo=${encodeURIComponent(loEmail)}` : '';
    const res = await fetch(`${API_BASE}/api/share?token=${shareToken}&part=team-photos${lo}`, { headers: await shareAuthHeaders() });
    if (!res.ok) return null;
    const data = await res.json();
    // An Ops build without this route answers with the full share payload.
    return data && ('lo' in data || 'agent' in data) ? data : null;
  } catch { return null; }
}

// A partner link (/r/<slug>) has no share token: the LO's headshot comes from
// Ops' public lookup by the address the page already shows. Null when that LO
// has no headshot, or on any failure.
export async function fetchLoPhoto(loEmail) {
  try {
    const res = await fetch(`${API_BASE}/api/lo-card?e=${encodeURIComponent(loEmail)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data?.lo?.photo ? data.lo : null;
  } catch { return null; }
}

// ─── Share-link guest list ─────────────────────────────────────────────────
// Borrower side (share token + their session); LO side (authFetch).
async function shareAccessCall(method, shareToken, email, level) {
  const isGet = method === 'GET';
  const url = `${API_BASE}/api/collab?resource=share-access${isGet ? `&token=${shareToken}` : ''}`;
  const res = await fetch(url, {
    method,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(await shareAuthHeaders()) },
    body: isGet ? undefined : JSON.stringify({ token: shareToken, email, ...(level ? { level } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}
export const fetchShareAccessAsBorrower = (shareToken) => shareAccessCall('GET', shareToken);
// level: 'full' | 'view' | 'realtor' (lib/guestLevels.js). Left out = full.
export const addShareAccessAsBorrower = (shareToken, email, level) => shareAccessCall('POST', shareToken, email, level);
export const setShareAccessLevelAsBorrower = (shareToken, email, level) => shareAccessCall('PATCH', shareToken, email, level);
export const removeShareAccessAsBorrower = (shareToken, email) => shareAccessCall('DELETE', shareToken, email);

export const fetchShareAccessAsLo = (borrowerId) =>
  authFetch(`/api/collab?resource=share-access-lo&borrower_id=${borrowerId}`);
export const addShareAccessAsLo = (borrowerId, email, level) =>
  authFetch('/api/collab?resource=share-access-lo', { method: 'POST', body: { borrower_id: borrowerId, email, ...(level ? { level } : {}) } });
export const setShareAccessLevelAsLo = (borrowerId, email, level) =>
  authFetch('/api/collab?resource=share-access-lo', { method: 'PATCH', body: { borrower_id: borrowerId, email, level } });
export const removeShareAccessAsLo = (borrowerId, email) =>
  authFetch('/api/collab?resource=share-access-lo', { method: 'DELETE', body: { borrower_id: borrowerId, email } });

export async function saveSharedScenario(shareToken, data) {
  const res = await fetch(`${API_BASE}/api/share?token=${shareToken}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await shareAuthHeaders()) },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || 'Could not save scenario');
  }
  return res.json();
}

// Borrower renames / deletes a scenario THEY created (Ops refuses the LO's).
async function sharedScenarioCall(method, shareToken, body) {
  const res = await fetch(`${API_BASE}/api/share?token=${shareToken}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(await shareAuthHeaders()) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}
export const renameSharedScenario = (shareToken, id, name) => sharedScenarioCall('PATCH', shareToken, { id, name });
export const deleteSharedScenario = (shareToken, id) => sharedScenarioCall('DELETE', shareToken, { id });
// Sidebar order shared with the LO (scenarios.sort_order, migration 025):
// Ops sets sort_order = index for each id that's the borrower's and not hidden.
export const reorderSharedScenarios = (shareToken, ids) => sharedScenarioCall('PATCH', shareToken, { order: ids });

// ─── Field Locks (LO only) ──────────────────────────────────────────────────

export async function lockField(scenarioId, fieldKey, action = 'locked') {
  return authFetch('/api/collab?resource=locks', {
    method: 'POST',
    body: { scenario_id: scenarioId, field_key: fieldKey, action },
  });
}

export async function fetchLockHistory(scenarioId) {
  return authFetch(`/api/collab?resource=locks&scenario_id=${scenarioId}`);
}

// ─── Version History ────────────────────────────────────────────────────────

export async function fetchScenarioChanges(scenarioId, limit = 100) {
  return authFetch(`/api/collab?resource=changes&scenario_id=${scenarioId}&limit=${limit}`);
}

// Everything the borrower side changed on one client, all scenarios (loan
// team only: Ops checks the roster and the workspace).
export async function fetchClientChanges(borrowerId, limit = 500) {
  return authFetch(`/api/collab?resource=client-changes&borrower_id=${encodeURIComponent(borrowerId)}&limit=${limit}`);
}

export async function createScenarioChange(data) {
  return authFetch('/api/collab?resource=changes', { method: 'POST', body: data });
}

// ─── Activity Digest (LO only) ─────────────────────────────────────────────

export async function fetchActivityDigest(days = 7) {
  return authFetch(`/api/collab?resource=digest&days=${days}&unsent=false`);
}

export async function computeActivityDigest(date = null) {
  const d = date || new Date().toISOString().split('T')[0];
  return authFetch('/api/collab?resource=digest&action=compute', {
    method: 'POST',
    body: { date: d },
  });
}

// ─── My Pipeline (LO only) ──────────────────────────────────────────────────
// Per-LO pipeline from Ops: the server filters on the AUTHENTICATED email
// (admins may pass loEmail to view another LO; non-admins' param is ignored
// server-side). Returns { loans, closedYTD, fundedVolumeYTD, lo, asOf }.

export async function fetchMyPipeline(loEmail = null) {
  if (loEmail) return authFetch(`/api/pipeline-data?_route=my-pipeline&lo=${encodeURIComponent(loEmail)}`);
  return sharedPipeline(0);
}

// The client's file in Arive, for the header name link (Chris 2026-11-29).
// Ops' my-pipeline rows carry ariveUrl and bpClientId (matched by borrower
// email); a client with no email match falls back to a unique name match.
// The pipeline is one Arive full-list scan, so it's shared for 10 minutes
// across client switches (and seeded by the Pipeline tab's own fetch).
// Only the LO's live, recently funded and lead files are in it, so an older
// closed loan has no link. Resolves to '' when there is none.
let _myPipelineCache = null; // { owner, at, busy, stale, res, promise }
const MY_PIPELINE_TTL = 10 * 60 * 1000;
// One scan at a time: whoever asks while one is running gets that one.
function sharedPipeline(maxAge) {
  const owner = pipelineOwner();
  const c = _myPipelineCache;
  if (c && c.owner === owner && (c.busy || (!c.stale && Date.now() - c.at < maxAge))) return c.promise;
  const next = { owner, at: Date.now(), busy: true, stale: false, res: null };
  next.promise = authFetch('/api/pipeline-data?_route=my-pipeline').then((res) => {
    Object.assign(next, { busy: false, at: Date.now(), res });
    writePipelineCopy(res, owner, next.at);
    return res;
  });
  _myPipelineCache = next;
  next.promise.then(tellPipelineWatchers, () => { if (_myPipelineCache === next) _myPipelineCache = null; });
  return next.promise;
}
// The shared copy: the header's Arive link and the sidebar's stage badges
// read the same one Arive scan.
export function fetchMyPipelineShared() { return sharedPipeline(MY_PIPELINE_TTL); }

// What the Pipeline tab opens on, without asking anyone: { at, res, fresh }
// from this page or this device, or null. Not fresh = refresh behind it.
const PIPELINE_FRESH = 60 * 1000;
export function lastMyPipeline() {
  const owner = pipelineOwner();
  const c = _myPipelineCache;
  if (owner && c?.owner === owner && c.res) return { at: c.at, res: c.res, fresh: !c.stale && Date.now() - c.at < PIPELINE_FRESH };
  const kept = readPipelineCopy();
  return kept ? { ...kept, fresh: false } : null;
}
// A client was just made from an Arive file: the copy still says Import on
// that row. `row` is known when it came from the Pipeline tab.
export function pipelineImported(clientId = null, rowId = null) {
  const c = _myPipelineCache;
  if (c) c.stale = true;
  if (!clientId || !rowId) return;
  const last = lastMyPipeline();
  if (!last) return;
  const mark = (list) => (Array.isArray(list) ? list.map((l) => (l.id === rowId ? { ...l, bpClientId: clientId } : l)) : list);
  const res = { ...last.res, loans: mark(last.res.loans), leads: mark(last.res.leads) };
  if (c?.res) c.res = res;
  writePipelineCopy(res, pipelineOwner(), last.at);
}
// Keep a screen on the pipeline: `onData` gets every answer, whoever asked for
// it. Arive's gateway now and then refuses for a minute (2026-12-16: the
// sidebar asked once, was refused, and showed old saved labels until a
// reload), so a miss is asked again, and coming back to the tab refreshes a
// copy older than the 10 minutes. Returns the function that stops it.
const _pipelineWatchers = new Set();
function tellPipelineWatchers(res) { for (const fn of _pipelineWatchers) fn(res); }
const PIPELINE_RETRY_MS = [5000, 35000, 60000, 120000];
export function watchMyPipeline(onData) {
  let timer = null;
  let misses = 0;
  let off = false;
  const heard = (res) => { misses = 0; clearTimeout(timer); if (res) onData(res); };
  const ask = () => {
    clearTimeout(timer);
    fetchMyPipelineShared().then((res) => { if (!off) heard(res); }, () => {
      if (off) return;
      clearTimeout(timer);
      timer = setTimeout(ask, PIPELINE_RETRY_MS[Math.min(misses, PIPELINE_RETRY_MS.length - 1)]);
      misses += 1;
    });
  };
  const onShow = () => { if (document.visibilityState !== 'hidden') ask(); };
  _pipelineWatchers.add(heard);
  document.addEventListener('visibilitychange', onShow);
  ask();
  return () => { off = true; clearTimeout(timer); _pipelineWatchers.delete(heard); document.removeEventListener('visibilitychange', onShow); };
}
export async function fetchAriveUrlFor(borrower) {
  if (!borrower?.id) return '';
  const res = await fetchMyPipelineShared();
  return pickAriveUrl(res, borrower);
}

// Which Arive file a client's name opens (Chris 2026-12-03: the link had gone
// quiet). Rows tied to this client by Ops first; otherwise the same person by
// name, matched on first and last name whatever the order ("Doe-Smith,
// Jane"), case, punctuation or a middle name. Two files for one person no
// longer mean no link: the one furthest along wins (Ops sends live loans
// first, then leads, each in stage order). '' when nothing matches.
export function pickAriveUrl(res, borrower) {
  return pipelineRowFor(res, borrower, (r) => r?.ariveUrl)?.ariveUrl || '';
}

// The client's Arive file in the My Pipeline payload, or null: tied to the
// client by Ops first, else the same person by name. `keep` narrows the rows
// considered (the Arive link only wants rows that have one).
export function pipelineRowFor(res, borrower, keep = Boolean) {
  if (!borrower?.id) return null;
  const rows = [...(res?.loans || []), ...(Array.isArray(res?.leads) ? res.leads : [])].filter(r => r && keep(r));
  const byId = rows.find(r => String(r.bpClientId || '') === String(borrower.id));
  if (byId) return byId;
  const key = nameKey(borrower.name || [borrower.first_name, borrower.last_name].filter(Boolean).join(' '));
  if (!key) return null;
  const free = rows.filter(r => !r.bpClientId);
  if (key.includes(' ')) return free.find(r => nameKey(r.borrower) === key) || null;
  // A client saved under a last name only ("Rivera"): the one file with
  // that last name, never a guess between two.
  const last = free.filter(r => nameKey(r.borrower).split(' ').pop() === key);
  return last.length === 1 ? last[0] : null;
}

// Borrower sign-in is Supabase Auth (Google or a one-time email code), handled
// in src/lib/supabaseClient.js + components/BorrowerAuthGate.jsx. The old
// custom magic-link calls (collab borrower-auth) were removed 2026-10-31.

export async function fetchBorrowerPrefill(borrowerId) {
  return authFetch(`/api/collab?resource=borrower-prefill&borrower_id=${borrowerId}`);
}

// ─── Deal Team (LO only) ────────────────────────────────────────────────────

// Roster + directory in one call. directory = { partners (Ops Partners rows),
// team (active team_members) } — omitted unless includeDirectory.
export async function fetchDealTeam(borrowerId, includeDirectory = true) {
  const dir = includeDirectory ? '&directory=1' : '';
  return authFetch(`/api/collab?resource=deal-team&borrower_id=${borrowerId}${dir}`);
}

export async function saveDealTeam(borrowerId, dealTeam, coborrowerEmail = null) {
  const body = { borrower_id: borrowerId, deal_team: dealTeam };
  if (coborrowerEmail !== null) body.coborrower_email = coborrowerEmail;
  return authFetch('/api/collab?resource=deal-team', { method: 'PATCH', body });
}

// Arive auto-fill: match the client's email to an Arive loan and pull that
// loan's classified businessContacts as role-keyed suggestions.
export async function fetchAriveDealTeam(email) {
  return authFetch(`/api/arive?action=dealteam&email=${encodeURIComponent(email)}`, { method: 'POST' });
}

// Manual adds write back to the shared Ops Partners directory (server dedupes
// by email, so repeat saves return the existing row instead of duplicating).
export async function addPartnerToDirectory(partner) {
  return authFetch('/api/realtors', { method: 'POST', body: partner });
}

// ─── Arive import (LO only) — create a Blueprint client from an Arive file ──

export async function searchAriveLoans(q) {
  return authFetch(`/api/arive?action=blueprint-import&q=${encodeURIComponent(q)}`, { method: 'POST' });
}

// Full import payload for one loan: { borrower, coborrower, prefill, deal_team, loan }
// partial: take what can be read when Arive refuses the file's detail (the
// payload then carries partial, missing and reason). Only for a caller that reads those.
export async function fetchAriveImport(loanId, { partial = false } = {}) {
  return authFetch(`/api/arive?action=blueprint-import&id=${encodeURIComponent(loanId)}${partial ? "&partial=1" : ""}`, { method: 'POST' });
}

// Arive files whose application just came in (Ops' Blueprint Sync job):
// { pending: [{ arive_loan_id, borrower_name, ready_at }] }. Blueprint adds a
// scenario from each. claim → { claimed } so only one open tab imports a file.
export async function fetchArivePendingImports() {
  return authFetch('/api/pipeline-data?_route=bp-auto');
}
export async function claimArivePendingImport(ariveLoanId) {
  return authFetch('/api/pipeline-data?_route=bp-auto', { method: 'POST', body: { arive_loan_id: ariveLoanId, action: 'claim' } });
}
export async function finishArivePendingImport(ariveLoanId) {
  return authFetch('/api/pipeline-data?_route=bp-auto', { method: 'POST', body: { arive_loan_id: ariveLoanId, action: 'done' } });
}

// Ops contacts for the Create New Client look-up: { leads, past_clients, ... },
// each { name, email, detail }. Same slim read Ops' campaign "Add people" uses.
export async function fetchOpsContacts() {
  return authFetch('/api/pipeline-data?_route=campaign-contacts');
}

// Refi Hunter handoff for a closed loan with no Arive file (?refiLoan=<id>).
// Staff-only and tenant-scoped on the Ops side; returns the closed-loan record
// restated for a refi: { loan_key, name, email, phone, rate, loan_amount,
// funding_date, loan_type, product, purpose }.
export async function fetchRefiHandoff(closedLoanId) {
  return authFetch(`/api/pipeline-data?_route=refi-handoff&id=${encodeURIComponent(closedLoanId)}`);
}

// Flip a Refi Hunter row to Offer Sent after the refi goes out — only from no
// status or Prospecting (canMarkOfferSent), never over In Process / Won / Lost.
// Same manual_steps row the Hunter's Refi Status column reads.
export async function markRefiOfferSent(loanKey, loanName, canMark) {
  if (!loanKey) return false;
  const rows = await authFetch(`/api/pipeline-data?table=manual_steps&loan_key=${encodeURIComponent(loanKey)}`);
  const cur = Array.isArray(rows) ? rows[0]?.refi_status : rows?.refi_status;
  if (!canMark(cur)) return false;
  await authFetch('/api/pipeline-data?table=manual_steps', {
    method: 'POST',
    body: { loan_key: loanKey, refi_status: 'offer_sent', source_tab: 'blueprint', loan_name: loanName || '', last_activity: new Date().toISOString() },
  });
  return true;
}

// ─── Mortgage statements — documents per scenario ──────────────────────────
// Stored in a private Supabase Storage bucket via the Ops API. Files move
// DIRECTLY between the browser and storage over short-lived signed URLs (the
// API only mints them), so statement size isn't limited by API body caps.
//
// Every call takes an optional `shareToken` (Refi Hunter Phase 3): pass it for
// a share-link BORROWER and the call goes out with their Supabase sign-in and
// ?share_token= (Ops checks it's their own editable scenario and caps Claude
// reads). Without it, the LO's Ops session is used, as before.
async function stmtCall(path, options = {}, shareToken = null) {
  if (!shareToken) return authFetch(path, options);
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${API_BASE}${path}${sep}share_token=${encodeURIComponent(shareToken)}`, {
    method: options.method || 'GET',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(await shareAuthHeaders()) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error || `HTTP ${res.status}`);
    e.code = data.code || null; e.status = res.status;
    throw e;
  }
  return data;
}

export async function listStatements(scenarioId, shareToken = null) {
  const r = await stmtCall(`/api/statements?scenario_id=${encodeURIComponent(scenarioId)}&list=1`, {}, shareToken);
  return r.docs || [];
}

// Two-step upload: authenticated sign, then a direct PUT to storage.
export async function signStatementUpload(scenarioId, filename, contentType, size, shareToken = null) {
  return stmtCall('/api/statements', {
    method: 'POST',
    body: { action: 'sign-upload', scenario_id: scenarioId, filename, content_type: contentType, size },
  }, shareToken);
}

export async function putStatementToSignedUrl(uploadUrl, blob, contentType) {
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: blob,
  });
  if (!res.ok) throw new Error(`Upload to storage failed: ${res.status}`);
}

// Returns { blob, contentType } for one document via a signed download URL.
export async function fetchStatementDoc(scenarioId, docId, shareToken = null) {
  const { url } = await stmtCall(
    `/api/statements?scenario_id=${encodeURIComponent(scenarioId)}&doc=${encodeURIComponent(docId)}&sign=1`, {}, shareToken
  );
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Statement download failed: ${res.status}`);
  const blob = await res.blob();
  return { blob, contentType: res.headers.get('Content-Type') || 'application/pdf' };
}

export async function deleteStatementDoc(scenarioId, docId, shareToken = null) {
  return stmtCall('/api/statements', { method: 'DELETE', body: { scenario_id: scenarioId, doc: docId } }, shareToken);
}

// Claude reads every uploaded statement and returns the refi current-loan
// fields. Slow (up to ~2 minutes with several documents). Borrower reads are
// capped per scenario per day on the Ops side (429, code 'read_limit').
export async function extractStatements(scenarioId, shareToken = null) {
  return stmtCall('/api/statements', { method: 'POST', body: { action: 'extract', scenario_id: scenarioId } }, shareToken);
}

// ─── Notes tab — per-scenario notes page (2026-11-29) ──────────────────────
// Text, calc lines and pasted screenshots in Ops' private `scenario-notes`
// bucket (api/notes.js), never in state_data. The LO reads and writes; a
// share-link borrower (pass shareToken) can only read, and only gets notes the
// LO marked visible to the client.
export async function fetchScenarioNotes(scenarioId, shareToken = null) {
  return stmtCall(`/api/notes?scenario_id=${encodeURIComponent(scenarioId)}`, {}, shareToken);
}

export async function saveScenarioNotes(scenarioId, notes) {
  return authFetch('/api/notes', { method: 'POST', body: { action: 'save', scenario_id: scenarioId, notes } });
}

// Two-step image upload: sign, then PUT straight to storage. Returns the new
// image id and a signed view URL.
export async function uploadNoteImage(scenarioId, blob) {
  const contentType = blob.type || 'image/png';
  const { image, upload_url } = await authFetch('/api/notes', {
    method: 'POST',
    body: { action: 'sign-upload', scenario_id: scenarioId, content_type: contentType, size: blob.size },
  });
  await putStatementToSignedUrl(upload_url, blob, contentType);
  const { url } = await authFetch(`/api/notes?scenario_id=${encodeURIComponent(scenarioId)}&image=${encodeURIComponent(image)}&sign=1`);
  return { image, url };
}

export async function deleteNoteImage(scenarioId, image) {
  return authFetch('/api/notes', { method: 'DELETE', body: { scenario_id: scenarioId, image } });
}

// ─── Public listing (buydown flyer QR → ?listing=<token>) ───────────────────
// No auth: the flyer's QR is scanned by home buyers who aren't signed in. Ops
// serves the listing with CORS *. Throws an Error carrying `.status` so the
// caller can tell an expired link (404) from a network failure.
export async function fetchListing(token) {
  const res = await fetch(`${API_BASE}/api/listing?t=${encodeURIComponent(token)}`, { cache: 'no-store' });
  if (!res.ok) {
    const err = new Error(`Listing fetch failed: ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Headshots of the two people on the flyer (loan officer, realtor), as their
// own request: base64 images, so the banner draws first. Never throws.
export async function fetchListingPhotos(token) {
  try {
    const res = await fetch(`${API_BASE}/api/listing?t=${encodeURIComponent(token)}&part=photos`);
    if (!res.ok) return null;
    const d = await res.json();
    const img = (v) => (typeof v === 'string' && /^data:image\/(png|jpe?g|webp);base64,/.test(v) ? v : null);
    return { lo: img(d?.lo), realtor: img(d?.realtor) };
  } catch { return null; }
}

// The visitor's side of a flyer, no sign-in (api/_flyerLeadCore.js in Ops).
// A scan is a count only and never throws.
export function postFlyerScan(token, visitor) {
  return fetch(`${API_BASE}/api/listing`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: token, action: 'scan', visitor }),
  }).catch(() => null);
}
// The contact card. Throws an Error with `.status` and, when Ops named one, `.field`.
export async function sendFlyerContact(body) {
  const res = await fetch(`${API_BASE}/api/listing`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, action: 'contact' }),
  });
  if (res.ok) return true;
  const d = await res.json().catch(() => ({}));
  throw Object.assign(new Error(d.error || 'Could not send'), { status: res.status, field: d.field || '' });
}

// ─── Flyers (LO only) ───────────────────────────────────────────────────────
// The book's saved flyers that have a property link, for the sidebar's Flyers
// section: [{ id, token, label, template, leads, updated_at }]. Each opens
// what a scanner sees (?listing=<token>). [] when it can't be read.
let _myFlyers = null; // { owner, flyers }: the last answer, for this page only
export const lastMyFlyers = () => (_myFlyers && _myFlyers.owner === pipelineOwner() ? _myFlyers.flyers : []);
export async function fetchMyFlyers() {
  const owner = pipelineOwner();
  try {
    const d = await authFetch('/api/pipeline-data?_route=my-flyers');
    const flyers = Array.isArray(d?.flyers) ? d.flyers : [];
    if (owner) _myFlyers = { owner, flyers };
    return flyers;
  } catch { return lastMyFlyers(); }
}

// ─── Personal LO link (?lo=<code>) ──────────────────────────────────────────
// No auth, like fetchListing: the LO's public card from Ops (CORS *).
export async function fetchLoCard(code) {
  const res = await fetch(`${API_BASE}/api/lo-card?c=${encodeURIComponent(code)}`);
  if (!res.ok) {
    const err = new Error(`LO card fetch failed: ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// ─── MCP handoff (ChatGPT / Claude → ?plan=<token>) ─────────────────────────
// No auth, like fetchListing. Served by THIS app's own /api/plan (not Ops), so
// it goes through apiUrl (absolute on Capacitor; imported lazily because
// apiBase reads `window` at load, which breaks this module's node tests).
// Throws an Error carrying `.status`: 404 unknown, 410 expired, 503 table not
// migrated yet.
export async function fetchPlan(token) {
  const { apiUrl } = await import('./apiBase');
  const res = await fetch(apiUrl(`/api/plan?t=${encodeURIComponent(token)}`), { cache: 'no-store' });
  if (!res.ok) {
    const err = new Error(`Plan fetch failed: ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// ─── Auth helpers ───────────────────────────────────────────────────────────

export function isAuthenticated() {
  return !!getToken();
}

export function setToken(token) {
  localStorage.setItem('bp_token', token);
}

export function clearToken() {
  localStorage.removeItem('bp_token');
}

// The same lookup, once per address per page load: presence avatars ask for
// each teammate's Ops headshot and re-render often. Resolves to a photo data
// URL or "" (no headshot, or the lookup failed).
const loPhotoCache = new Map(); // email → { url?: string, promise }
export function cachedLoPhoto(email) {
  const key = String(email || '').trim().toLowerCase();
  if (!key) return { url: '', promise: Promise.resolve('') };
  let hit = loPhotoCache.get(key);
  if (!hit) {
    hit = { url: undefined, promise: null };
    hit.promise = fetchLoPhoto(key).then((lo) => (hit.url = lo?.photo || ''));
    loPhotoCache.set(key, hit);
  }
  return hit;
}
