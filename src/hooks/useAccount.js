/**
 * useAccount — borrower account state for the public calculator.
 *
 * Wraps Supabase Auth session + the user's borrower_accounts row and exposes:
 *   - session / account / loading
 *   - syncEnabled (opt-in, default OFF — local-first is the product default)
 *   - signOut / setSyncEnabled / refreshAccount / deleteAccount
 *
 * Anonymous users: session === null, everything works exactly as before.
 * This hook NEVER blocks the calculator — auth is always optional.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getSession,
  onAuthStateChange,
  signOut as sbSignOut,
  fetchMyAccount,
  getSupabaseClient,
} from '../lib/supabaseClient';

const API_BASE = import.meta.env.VITE_API_BASE || 'https://ops.realstack.app';
const SYNC_PREF_KEY = 'bp_sync_enabled';
const EMPTY = [];

export default function useAccount() {
  const [session, setSession] = useState(null);
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncEnabled, setSyncEnabledState] = useState(() => {
    try { return localStorage.getItem(SYNC_PREF_KEY) === '1'; } catch { return false; }
  });
  // Blueprints a loan officer shared with this email: live views, never copies.
  const [shared, setShared] = useState({ uid: '', list: [] });
  const mountedRef = useRef(true);

  const loadAccount = useCallback(async () => {
    try {
      const acct = await fetchMyAccount();
      if (!mountedRef.current) return;
      setAccount(acct);
      if (acct) {
        const enabled = !!acct.sync_enabled;
        setSyncEnabledState(enabled);
        try { localStorage.setItem(SYNC_PREF_KEY, enabled ? '1' : '0'); } catch { /* noop */ }
      }
    } catch {
      if (mountedRef.current) setAccount(null);
    }
  }, []);

  // ── Initial session + auth state subscription ─────────────────────────
  useEffect(() => {
    mountedRef.current = true;
    let sub = { unsubscribe: () => {} };

    (async () => {
      const s = await getSession();
      if (!mountedRef.current) return;
      setSession(s);
      if (s) await loadAccount();
      setLoading(false);

      sub = onAuthStateChange(async (newSession) => {
        if (!mountedRef.current) return;
        setSession(newSession);
        if (newSession) {
          await loadAccount();
        } else {
          setAccount(null);
        }
      });
    })();

    return () => {
      mountedRef.current = false;
      sub.unsubscribe();
    };
  }, [loadAccount]);

  // ── Shared with you ────────────────────────────────────────────────────
  // Opening a share link saves that Blueprint to the account: Ops lists every
  // Blueprint whose guest list has this email. Loaded on each sign-in.
  const loadShared = useCallback(async () => {
    const s = await getSession();
    if (!s?.access_token) return;
    try {
      const res = await fetch(`${API_BASE}/api/collab?resource=account&action=shared`, {
        headers: { 'Authorization': `Bearer ${s.access_token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (mountedRef.current) setShared({ uid: s.user?.id || '', list: Array.isArray(data?.shared) ? data.shared : [] });
    } catch { /* optional: the calculator never waits on this */ }
  }, []);
  const signedInAs = session?.user?.id || '';
  useEffect(() => {
    if (!signedInAs) return undefined;
    const t = setTimeout(loadShared, 0);
    return () => clearTimeout(t);
  }, [signedInAs, loadShared]);
  // Only ever the current person's list (a sign-out or switch empties it).
  const sharedBlueprints = signedInAs && shared.uid === signedInAs ? shared.list : EMPTY;

  // ── Actions ────────────────────────────────────────────────────────────
  const signOut = useCallback(async () => {
    await sbSignOut();
    setSession(null);
    setAccount(null);
    // Sync preference is account-level; local mirror off when signed out
    try { localStorage.setItem(SYNC_PREF_KEY, '0'); } catch { /* noop */ }
    setSyncEnabledState(false);
  }, []);

  const setSyncEnabled = useCallback(async (enabled) => {
    setSyncEnabledState(enabled);
    try { localStorage.setItem(SYNC_PREF_KEY, enabled ? '1' : '0'); } catch { /* noop */ }
    if (!session) return;
    // Persist server-side (RLS lets the user update their own row)
    try {
      const supabase = getSupabaseClient();
      if (supabase && account) {
        await supabase
          .from('borrower_accounts')
          .update({ sync_enabled: enabled })
          .eq('id', account.id);
      }
    } catch (e) {
      console.warn('[useAccount] sync pref save failed:', e.message);
    }
  }, [session, account]);

  const recordConsent = useCallback(async () => {
    if (!session) return;
    try {
      await fetch(`${API_BASE}/api/collab?resource=account&action=consent`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
      });
    } catch { /* non-blocking */ }
  }, [session]);

  const claimShare = useCallback(async (shareToken) => {
    if (!session) throw new Error('Sign in first');
    const res = await fetch(`${API_BASE}/api/collab?resource=account&action=claim`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ share_token: shareToken }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not claim blueprint');
    }
    return res.json();
  }, [session]);

  // "Get Pre-Approved" intent: surface this homebuyer in the LO's Ops
  // Pipeline Leads (creates/links a blueprint-crm borrowers row server-side
  // and copies their latest scenario). Fire-and-forget — never blocks the
  // click-through to the 1003 application.
  // loEmail = the Loan Officer email this Blueprint shows. Ops uses it to file
  // the new lead in that LO's own book instead of the default one.
  const requestPreapproval = useCallback(async ({ loEmail } = {}) => {
    if (!session) return null;
    try {
      const res = await fetch(`${API_BASE}/api/collab?resource=account&action=request-preapproval`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ lo_email: loEmail || null }),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch { return null; }
  }, [session]);

  // Flyer scan → saved Blueprint: Ops files this person with the flyer's loan
  // officer and gives them their own Blueprint holding the flyer's scenarios
  // (src/lib/flyerLead.js). Answers { share_token, scenario_id, created } or
  // { team: true } for the loan team. Throws so the caller can offer a retry.
  const saveFlyer = useCallback(async ({ token, scenarios } = {}) => {
    if (!session) throw new Error('Sign in first');
    const res = await fetch(`${API_BASE}/api/collab?resource=account&action=flyer-lead`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ token, scenarios }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(body.error || 'Could not save this');
      err.status = res.status;
      throw err;
    }
    return body;
  }, [session]);

  // Homebot home report: Ops looks the signed-in email up in Chris's Homebot
  // account and returns that client's own digest link (the Homebot API key
  // lives only in Ops). Throws with a friendly message when there's no report.
  const homeReportUrl = useCallback(async () => {
    if (!session) throw new Error('Sign in first');
    const res = await fetch(`${API_BASE}/api/homebot-report`, {
      headers: { 'Authorization': `Bearer ${session.access_token}` },
      cache: 'no-store',
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.url) throw new Error(body.message || body.error || 'Your home report is not available right now');
    // Defense in depth: the link is rendered as an href, so only ever open an
    // https URL even if the upstream payload is ever wrong (Homebot digests can
    // live on a vanity host, so the scheme is the check, not the host).
    if (!/^https:\/\//i.test(String(body.url))) throw new Error('Your home report is not available right now');
    return body.url;
  }, [session]);

  const deleteAccount = useCallback(async () => {
    if (!session) throw new Error('Not signed in');
    const res = await fetch(`${API_BASE}/api/collab?resource=account&action=delete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Account deletion failed');
    }
    await signOut();
    return true;
  }, [session, signOut]);

  return {
    session,          // Supabase session | null
    account,          // borrower_accounts row | null
    loading,          // true until initial session check completes
    isSignedIn: !!session,
    syncEnabled: !!session && syncEnabled,
    setSyncEnabled,
    signOut,
    refreshAccount: loadAccount,
    sharedBlueprints, // [{ borrower_id, name, share_token, lo_name, scenarios }]
    refreshShared: loadShared,
    recordConsent,
    claimShare,
    requestPreapproval,
    saveFlyer,
    homeReportUrl,
    deleteAccount,
  };
}
