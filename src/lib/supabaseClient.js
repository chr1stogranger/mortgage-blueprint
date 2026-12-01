/**
 * Browser-side Supabase client for Realtime subscriptions.
 *
 * Uses the ANON key (safe to expose in client code) — all security
 * is enforced by Row Level Security policies in the database.
 *
 * This client is used for:
 *   - Realtime subscriptions (postgres_changes on scenarios)
 *   - Presence channels (who's viewing a blueprint)
 *   - Broadcast channels (field-level editing hints)
 *
 * Heavy operations (CRUD, auth) still go through the Ops API routes
 * at ops.realstack.app, which use the SERVICE key server-side.
 */

import { createClient } from '@supabase/supabase-js';
import { markSignInPending, confirmPendingSignIn } from './lastSignIn.js';
import { Capacitor } from '@capacitor/core';
import { EMBED } from './embed.js';
import { readPendingFlyer } from './flyerLead.js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

// ── Native (Capacitor) redirect targets ──
// Inside the native shell window.location.origin is https://localhost, which
// is useless as an OAuth/email redirect: Supabase's allowlist rejects it and
// falls back to the Site URL. Native Google OAuth round-trips through the
// system browser and returns via the deep-link scheme below (registered in
// ios/App/App/Info.plist CFBundleURLTypes and the Android intent-filter, and
// it must be allowlisted in Supabase → Auth → URL Configuration). Magic-link
// emails sent from native redirect to the public web origin as a fallback —
// the primary native path is the 6-digit code (verifyEmailCode).
const IS_NATIVE = Capacitor.isNativePlatform();
const WEB_ORIGIN = 'https://blueprint.realstack.app';
const NATIVE_AUTH_CALLBACK = 'com.xperthome.mortgageblueprint://auth-callback';

const AUTH_STORAGE_KEY = 'bp_supabase_auth';

function redirectOrigin() {
  return IS_NATIVE ? WEB_ORIGIN : window.location.origin;
}

// ── Device identity header ──
// Same localStorage key PricePoint's getDeviceId() uses (pricePointDB.js).
// Implemented inline here (not imported) to avoid a circular import —
// pricePointDB.js imports getSupabaseClient from this file.
//
// Why: the tightened RLS policies (migrations/011) bind pp_guesses /
// pp_predictions / pp_players writes to the device that owns the player row,
// read server-side via current_setting('request.headers')->>'x-device-id'.
// Sending the header is harmless under the old permissive policies, so this
// ships safely BEFORE the migration runs.
const DEVICE_ID_KEY = 'pp-device-id';
function readDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'unknown-device';
  }
}

// Singleton — one client per app lifetime
let client = null;

export function getSupabaseClient() {
  if (client) return client;

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.warn('[Supabase] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY — realtime disabled');
    return null;
  }

  client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: {
      headers: { 'x-device-id': readDeviceId() },
    },
    realtime: {
      params: {
        eventsPerSecond: 10,  // Rate limit to prevent flooding
      },
    },
    // We don't use Supabase Auth for LO (Google JWT handled separately)
    // Borrowers authenticate with native Supabase Auth (magic link + Google)
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      storageKey: AUTH_STORAGE_KEY,
      detectSessionInUrl: true,   // handles the magic-link / OAuth redirect
      // Implicit flow (token in URL hash) rather than PKCE: borrowers routinely
      // request a magic link on one device and open it on another. PKCE needs
      // the code_verifier stored on the SAME device that started sign-in, so a
      // cross-device click fails the exchange and bounces them back to login.
      // Implicit carries the session in the link itself, so any device completes
      // it. Google OAuth (same-device redirect) works under either flow.
      flowType: 'implicit',
    },
  });

  // ── Authenticate the Realtime socket with the signed-in user's JWT ──
  // Realtime postgres_changes are RLS-filtered by the socket's token. Since we
  // locked down the anon role (loan-pipeline migration 011), an unauthenticated
  // socket sees nothing. Push the user's access token to Realtime on every auth
  // change (INITIAL_SESSION fires on load) so authenticated borrowers receive
  // live updates for their own scenarios.
  try {
    client.auth.onAuthStateChange((event, session) => {
      try { client.realtime.setAuth(session?.access_token ?? null); } catch { /* noop */ }
      if (event === 'SIGNED_IN') confirmPendingSignIn();
    });
  } catch { /* noop */ }

  return client;
}

// ─────────────────────────────────────────────────────────────────────────────
// BORROWER AUTH (native Supabase Auth)
// ─────────────────────────────────────────────────────────────────────────────

// A visitor signing in to save a flyer they scanned (src/lib/flyerLead.js):
// the flyer rides the redirect, so an emailed link opened in another browser
// still knows which one. A redirect that drops it falls back to this device's
// own note of it.
function withPendingFlyer(url) {
  const pending = readPendingFlyer();
  if (pending) url.searchParams.set('flyer', pending.token);
}

/**
 * Send a magic sign-in link. `next` params (like a share token) survive the
 * round-trip via emailRedirectTo.
 */
export async function signInWithMagicLink(email, { shareToken = null, name = '' } = {}) {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Sync is not configured');

  const redirectTo = new URL(redirectOrigin());
  if (shareToken) redirectTo.searchParams.set('share', shareToken);
  else withPendingFlyer(redirectTo);

  markSignInPending('email');
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: {
      emailRedirectTo: redirectTo.toString(),
      data: name ? { full_name: name } : undefined,
    },
  });
  if (error) throw new Error(error.message);
  return { success: true };
}

/**
 * Complete magic-link sign-in with the 6-digit code from the email instead of
 * tapping the link. This is the PRIMARY path in the native app (the emailed
 * link opens Safari/the web app, not the native shell) and works cross-device
 * everywhere else. Requires the magic-link email template to render {{ .Token }}.
 */
export async function verifyEmailCode(email, code) {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Sync is not configured');

  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: code.trim(),
    type: 'email',
  });
  if (error) throw new Error(error.message);
  return data?.session || null;
}

/**
 * Google OAuth sign-in.
 * Web/PWA: full-page redirect flow, unchanged.
 * Native: Google refuses OAuth inside embedded webviews (403
 * disallowed_useragent), so the flow opens in the system browser
 * (SFSafariViewController / Custom Tab) and returns through the deep link
 * handled by initNativeAuthDeepLinks().
 */
export async function signInWithGoogle({ shareToken = null } = {}) {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Sync is not configured');
  markSignInPending('google');

  if (IS_NATIVE) {
    // shareToken is intentionally not threaded through the deep link — the
    // native app keeps it in memory and proceeds via onAuthStateChange
    // without a page reload.
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: NATIVE_AUTH_CALLBACK, skipBrowserRedirect: true },
    });
    if (error) throw new Error(error.message);
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url: data.url });
    return;
  }

  const redirectTo = new URL(redirectOrigin());
  if (shareToken) redirectTo.searchParams.set('share', shareToken);
  else withPendingFlyer(redirectTo);

  // Google refuses to load inside a frame ("This content is blocked"), so a
  // framed Blueprint (the Ops side panel, the split-view pane, an LO website)
  // signs in through a separate window instead of redirecting the frame.
  // Ops and the pane are same-site with us, so the popup and the frame share
  // localStorage: the popup (?bp_popup=1) saves the session and closes, and
  // the frame reloads signed in. A cross-site frame can't see that storage,
  // so it gets a normal signed-in Blueprint tab instead.
  let framed = false;
  try { framed = window.self !== window.top; } catch { framed = true; }
  if (framed) {
    const shared = EMBED === 'ops' || EMBED === 'pane';
    if (shared) redirectTo.searchParams.set('bp_popup', '1');
    // Open before any await — the popup blocker only allows it inside the click.
    const win = window.open('', shared ? 'bp_google_signin' : '_blank', shared ? 'popup,width=520,height=680' : undefined);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectTo.toString(), skipBrowserRedirect: true },
    });
    if (error) {
      try { win?.close(); } catch { /* noop */ }
      throw new Error(error.message);
    }
    if (win) win.location.href = data.url;
    else window.open(data.url, '_blank');
    if (shared) reloadWhenSessionArrives();
    return;
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: redirectTo.toString() },
  });
  if (error) throw new Error(error.message);
}


// Framed sign-in: reload once the popup has written a session to the shared
// localStorage. The storage event is the fast path; the poll covers browsers
// that skip it. Gives up after 10 minutes (popup abandoned).
function reloadWhenSessionArrives() {
  let before = null;
  try { before = localStorage.getItem(AUTH_STORAGE_KEY); } catch { /* noop */ }
  const check = () => {
    let now = null;
    try { now = localStorage.getItem(AUTH_STORAGE_KEY); } catch { /* noop */ }
    if (now && now !== before) { stop(); window.location.reload(); }
  };
  const onStorage = (e) => { if (e.key === AUTH_STORAGE_KEY) check(); };
  const timer = setInterval(check, 1000);
  const giveUp = setTimeout(() => stop(), 10 * 60 * 1000);
  function stop() {
    clearInterval(timer);
    clearTimeout(giveUp);
    window.removeEventListener('storage', onStorage);
  }
  window.addEventListener('storage', onStorage);
}

/**
 * The Google sign-in popup a framed Blueprint opened (?bp_popup=1). Lets
 * Supabase store the session from the URL hash, then closes — main.jsx calls
 * this instead of booting the whole app in the popup.
 */
export async function finishAuthPopup(root) {
  const say = (text) => {
    root.textContent = text;
    root.style.cssText = 'font: 15px/1.5 system-ui, sans-serif; padding: 48px 24px; text-align: center; color: #334155;';
  };
  say('Signing you in…');
  const supabase = getSupabaseClient();
  let session = null;
  try { session = (await supabase?.auth.getSession())?.data?.session || null; } catch { /* noop */ }
  if (!session) { say('Sign-in didn\'t finish. Close this window and try again.'); return; }
  say('Signed in. You can close this window.');
  setTimeout(() => { try { window.close(); } catch { /* noop */ } }, 400);
}

/**
 * Native-only: catch the OAuth deep-link callback and hydrate the session.
 * Implicit flow puts the tokens in the URL fragment of the callback URL.
 * Called once at startup from main.jsx inside the Capacitor-native block.
 */
export async function initNativeAuthDeepLinks() {
  if (!IS_NATIVE) return;
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { App } = await import('@capacitor/app');
  App.addListener('appUrlOpen', async ({ url }) => {
    if (!url || !url.startsWith(NATIVE_AUTH_CALLBACK)) return;

    // Dismiss the in-app browser sheet (no-op where unsupported).
    import('@capacitor/browser')
      .then(({ Browser }) => Browser.close())
      .catch(() => { /* noop */ });

    const params = new URLSearchParams(url.split('#')[1] || '');
    const access_token = params.get('access_token');
    const refresh_token = params.get('refresh_token');
    if (access_token && refresh_token) {
      const { error } = await supabase.auth.setSession({ access_token, refresh_token });
      if (error) console.warn('[Auth] Deep-link setSession failed:', error.message);
    } else {
      const query = new URLSearchParams(url.split('?')[1]?.split('#')[0] || '');
      const desc = params.get('error_description') || query.get('error_description');
      if (desc) console.warn('[Auth] OAuth callback error:', desc);
    }
  });
}

export async function signOut() {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function getSession() {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session || null;
}

export function onAuthStateChange(callback) {
  const supabase = getSupabaseClient();
  if (!supabase) return { unsubscribe: () => {} };
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session));
  return { unsubscribe: () => data?.subscription?.unsubscribe() };
}

/**
 * Fetch the borrower_accounts row for the signed-in user (RLS-scoped).
 * Returns null when signed out or when the account row hasn't provisioned yet.
 */
export async function fetchMyAccount() {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData?.session) return null;
  const { data, error } = await supabase
    .from('borrower_accounts')
    .select('id, email, name, avatar_url, borrower_id, sync_enabled, consent_at, notification_prefs')
    .limit(1)
    .maybeSingle();
  if (error) {
    console.warn('[Supabase] fetchMyAccount failed:', error.message);
    return null;
  }
  return data;
}

/**
 * Subscribe to changes on a specific scenario row.
 * Returns a channel that can be unsubscribed from.
 *
 * @param {string} scenarioId - UUID of the scenario to watch
 * @param {function} onUpdate - callback when scenario data changes
 * @returns {{ channel: object, unsubscribe: function }}
 */
export function subscribeToScenario(scenarioId, onUpdate) {
  const supabase = getSupabaseClient();
  if (!supabase) return { channel: null, unsubscribe: () => {} };

  const channelName = `scenario:${scenarioId}`;
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'scenarios',
        filter: `id=eq.${scenarioId}`,
      },
      (payload) => {
        onUpdate(payload.new, payload.old);
      }
    )
    .subscribe();

  return {
    channel,
    unsubscribe: () => {
      supabase.removeChannel(channel);
    },
  };
}

/**
 * Subscribe to every scenario row of one borrower (INSERT / UPDATE / DELETE),
 * so a tab a teammate adds, duplicates, renames or deletes shows up live in the
 * sidebar. subscribeToScenario only watches the ONE open scenario.
 */
export function subscribeToBorrowerScenarios(borrowerId, onChange) {
  const supabase = getSupabaseClient();
  if (!supabase || !borrowerId) return { channel: null, unsubscribe: () => {} };
  const channel = supabase
    .channel(`borrower-scenarios:${borrowerId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'scenarios', filter: `borrower_id=eq.${borrowerId}` },
      (payload) => onChange(payload.eventType, payload.new, payload.old),
    )
    .subscribe();
  return { channel, unsubscribe: () => { supabase.removeChannel(channel); } };
}

/**
 * Subscribe to field lock events on a scenario.
 */
export function subscribeToLockEvents(scenarioId, onLockChange) {
  const supabase = getSupabaseClient();
  if (!supabase) return { channel: null, unsubscribe: () => {} };

  const channelName = `locks:${scenarioId}`;
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'field_lock_events',
        filter: `scenario_id=eq.${scenarioId}`,
      },
      (payload) => {
        onLockChange(payload.new);
      }
    )
    .subscribe();

  return {
    channel,
    unsubscribe: () => supabase.removeChannel(channel),
  };
}

/**
 * Subscribe to version history changes (new entries in scenario_changes).
 */
export function subscribeToVersionHistory(scenarioId, onNewVersion) {
  const supabase = getSupabaseClient();
  if (!supabase) return { channel: null, unsubscribe: () => {} };

  const channelName = `versions:${scenarioId}`;
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'scenario_changes',
        filter: `scenario_id=eq.${scenarioId}`,
      },
      (payload) => {
        onNewVersion(payload.new);
      }
    )
    .subscribe();

  return {
    channel,
    unsubscribe: () => supabase.removeChannel(channel),
  };
}

/**
 * Create a Presence channel for a borrower's file (all of their scenarios).
 * Tracks who is currently viewing/editing, and WHICH scenario each person is
 * on — the borrower's view follows the LO to the scenario being worked.
 *
 * Keyed per borrower (not per scenario) so an LO switching scenarios stays in
 * the same room as the borrower. Each tab gets its own presence key; callers
 * dedupe by email.
 *
 * @param {string} roomId - borrower UUID
 * @param {object} userInfo - { email, name, avatarUrl, userType: 'lo' | 'borrower' }
 * @param {object} location - { scenarioId, scenarioName } initially tracked
 *   (track() later merges tab / field / field_active for the field outlines)
 * @param {function} onPresenceChange - called with array of present users
 * @returns {{ channel, track, unsubscribe }}
 */
export function createPresenceChannel(roomId, userInfo, location, onPresenceChange, onCursor) {
  const supabase = getSupabaseClient();
  if (!supabase) return { channel: null, track: () => {}, sendCursor: () => {}, unsubscribe: () => {} };

  const tabKey = `${userInfo.email || 'anonymous'}#${Math.random().toString(36).slice(2, 10)}`;
  const channel = supabase.channel(`presence:borrower:${roomId}`, {
    config: { presence: { key: tabKey } },
  });

  let current = { scenario_id: location?.scenarioId || null, scenario_name: location?.scenarioName || '' };
  let subscribed = false;
  let pending = null;
  const payload = () => ({
    email: userInfo.email,
    name: userInfo.name,
    avatar_url: userInfo.avatarUrl,
    user_type: userInfo.userType,
    ...current,
    online_at: new Date().toISOString(),
  });

  channel
    .on('presence', { event: 'sync' }, () => {
      const users = [];
      for (const presences of Object.values(channel.presenceState())) {
        if (presences.length > 0) users.push(presences[presences.length - 1]);
      }
      onPresenceChange(users);
    })
    // Live cursors ride broadcast, not presence: they change many times a
    // second, and presence changes re-render the whole Blueprint.
    .on('broadcast', { event: 'cursor' }, ({ payload }) => { if (payload && payload.email !== userInfo.email) onCursor?.(payload); })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        subscribed = true;
        await channel.track(payload());
      }
    });

  return {
    channel,
    // Merge into the tracked state (scenario_id, tab, field, field_active …)
    // and re-broadcast. Rapid calls coalesce into one track per 150ms.
    track: (partial = {}) => {
      current = { ...current, ...partial };
      if (!subscribed || pending) return;
      pending = setTimeout(() => { pending = null; channel.track(payload()); }, 150);
    },
    sendCursor: (c) => {
      if (!subscribed) return;
      channel.send({ type: 'broadcast', event: 'cursor', payload: { email: userInfo.email, name: userInfo.name, ...c } });
    },
    unsubscribe: () => {
      if (pending) clearTimeout(pending);
      channel.untrack();
      supabase.removeChannel(channel);
    },
  };
}

/**
 * Read one scenario row straight from Supabase (RLS-scoped to the signed-in
 * borrower's guest-list access, migration 021). Used when the borrower's view follows the LO to a
 * different scenario, and for view-only links (which /api/share returns
 * without state_data). Returns null when RLS hides it.
 */
export async function fetchScenarioRow(scenarioId, borrowerId) {
  const supabase = getSupabaseClient();
  if (!supabase || !scenarioId) return null;
  let q = supabase.from('scenarios').select('id, name, state_data, locked_fields').eq('id', scenarioId);
  if (borrowerId) q = q.eq('borrower_id', borrowerId);
  const { data, error } = await q.maybeSingle();
  if (error) { console.warn('[Supabase] fetchScenarioRow:', error.message); return null; }
  return data || null;
}

// ── Scenario versions (migration 024, Christo 2026-10-13) ──────────────────
// RLS: whoever can read the scenario can read its versions. Before 024 is
// applied the table doesn't exist — callers get { missing: true } and show a
// "turns on after the database update" note instead of an error.
const VERSION_COLS = 'id, scenario_id, borrower_id, name, type, state_data, kind, label, saved_by, as_of, created_at';
export async function fetchScenarioVersions(scenarioId, limit = 60) {
  const supabase = getSupabaseClient();
  if (!supabase || !scenarioId) return { versions: [] };
  const { data, error } = await supabase.from('scenario_versions').select(VERSION_COLS)
    .eq('scenario_id', scenarioId).order('created_at', { ascending: false }).limit(limit);
  if (error) return { versions: [], missing: /scenario_versions|relation|schema cache/i.test(error.message || ''), error: error.message };
  return { versions: data || [] };
}
// Scenarios deleted from a client's file (team only, by RLS), newest first.
export async function fetchDeletedScenarios(borrowerId, limit = 20) {
  const supabase = getSupabaseClient();
  if (!supabase || !borrowerId) return [];
  const { data, error } = await supabase.from('scenario_versions').select(VERSION_COLS)
    .eq('borrower_id', borrowerId).eq('kind', 'deleted').order('created_at', { ascending: false }).limit(limit);
  return error ? [] : (data || []);
}
// Keep the scenario's current saved state as a named version (e.g. right
// before a restore, so the restore can itself be undone).
export async function saveScenarioVersion(scenarioId, label) {
  const supabase = getSupabaseClient();
  if (!supabase || !scenarioId) return null;
  const { data, error } = await supabase.rpc('save_scenario_version', { p_scenario_id: scenarioId, p_label: label || null });
  if (error) { console.warn('[Supabase] saveScenarioVersion:', error.message); return null; }
  return data || null;
}

/**
 * LO signed in with Google One Tap (outside Supabase Auth). Exchange the same
 * Google ID token for a Supabase session so the LO's Realtime socket is
 * authenticated — without it the socket is anon and RLS hides every scenario
 * row, so the LO never sees a borrower's live edits. Best-effort.
 */
export async function signInWithGoogleIdToken(idToken) {
  const supabase = getSupabaseClient();
  if (!supabase || !idToken) return null;
  try {
    const { data: existing } = await supabase.auth.getSession();
    if (existing?.session) return existing.session;
    const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
    if (error) { console.warn('[Supabase] Google ID-token sign-in failed:', error.message); return null; }
    return data?.session || null;
  } catch { return null; }
}

/** Supabase session from a Microsoft ID token, same purpose as the Google one above. Needs the Azure provider on. */
export async function signInWithMicrosoftIdToken(idToken, nonce) {
  const supabase = getSupabaseClient();
  if (!supabase || !idToken) return null;
  try {
    const { data: existing } = await supabase.auth.getSession();
    if (existing?.session) return existing.session;
    const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'azure', token: idToken, nonce });
    if (error) { console.warn('[Supabase] Microsoft ID-token sign-in failed:', error.message); return null; }
    return data?.session || null;
  } catch { return null; }
}

/**
 * Broadcast channel for ephemeral messages (typing indicators, etc.)
 * These are NOT persisted — fire and forget.
 */
export function createBroadcastChannel(scenarioId, onMessage) {
  const supabase = getSupabaseClient();
  if (!supabase) return { channel: null, send: () => {}, unsubscribe: () => {} };

  const channelName = `broadcast:scenario:${scenarioId}`;
  const channel = supabase
    .channel(channelName)
    .on('broadcast', { event: 'field_focus' }, (payload) => {
      onMessage(payload);
    })
    .on('broadcast', { event: 'field_blur' }, (payload) => {
      onMessage(payload);
    })
    .subscribe();

  return {
    channel,
    send: async (event, data) => {
      await channel.send({ type: 'broadcast', event, payload: data });
    },
    unsubscribe: () => supabase.removeChannel(channel),
  };
}
