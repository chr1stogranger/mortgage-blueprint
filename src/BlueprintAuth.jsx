/**
 * Authentication gate for Blueprint.
 * Reuses Pipeline's Google Sign-In pattern — same JWT, same server verification.
 * Stores token as 'bp_token' (separate from Pipeline's 'lp_token').
 *
 * When auth is not configured (no GOOGLE_CLIENT_ID), Blueprint works in
 * "local mode" — localStorage only, no Supabase sync. This preserves
 * backward compatibility for the public calculator.
 */
import { useState, useEffect, useCallback, useRef, createContext, useContext } from "react";
import { pickBook } from "./lib/book.js";
import { clearPipelineCopies } from "./lib/pipelineCopy.js";
import { getSession, onAuthStateChange, signOut as supabaseSignOut, signInWithGoogleIdToken, signInWithMicrosoftIdToken } from "./lib/supabaseClient";
import { lastSignInMethod, rememberSignInMethod } from "./lib/lastSignIn.js";
import LastUsedBadge from "./components/LastUsedBadge.jsx";
import { microsoftEnabled, preloadMicrosoft, signInWithMicrosoft, silentMicrosoftIdToken, clearMicrosoftSession, isMicrosoftUser, isPopupClosed } from "./lib/microsoftAuth.js";

const API_BASE = import.meta.env.VITE_API_BASE || "https://ops.realstack.app";

// ─── Context ────────────────────────────────────────────────────────────────
const BlueprintAuthContext = createContext(null);
export const useBlueprintAuth = () => useContext(BlueprintAuthContext);

// ─── Authorized emails (same as Pipeline) ───────────────────────────────────
const ALLOWED_EMAILS = [
  "chr1stogranger@gmail.com",
  "cgranger@xperthomelending.com",
  "chrisgrangermortgage@gmail.com",
  "chris@chrisgrangermortgage.com",
  "pnoerr@xperthomelending.com",
  "peternoerrmortgage@gmail.com",
  "gina@tsdmtg.com",
  "myprocess@tsdmtg.com",
  "gmcnavarro0637@gmail.com",
  "gina@chrisgrangermortgage.com",
  "kaitlyn@chrisgrangermortgage.com",
];

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

function decodeJwtPayload(token) {
  try {
    return JSON.parse(atob(token.split(".")[1]));
  } catch { return null; }
}

function isTokenExpired(token) {
  const payload = decodeJwtPayload(token);
  if (!payload?.exp) return true;
  return Date.now() >= (payload.exp - 60) * 1000;
}

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
  </svg>
);

// ─── Styles ─────────────────────────────────────────────────────────────────
const styles = {
  overlay: {
    position: "fixed", inset: 0, zIndex: 99999,
    display: "flex", alignItems: "center", justifyContent: "center",
    background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)",
  },
  card: {
    background: "#1a1f2e", border: "1px solid #2d3548", borderRadius: "16px",
    padding: "40px 36px", maxWidth: "380px", width: "90%", textAlign: "center",
    boxShadow: "0 8px 40px rgba(0,0,0,0.5)",
  },
  logo: { fontSize: "26px", fontWeight: 700, color: "#e6edf3", marginBottom: "4px", letterSpacing: "-0.5px" },
  subtitle: { fontSize: "13px", color: "#8b949e", marginBottom: "28px" },
  googleBtn: {
    display: "flex", alignItems: "center", justifyContent: "center", gap: "10px",
    width: "100%", padding: "11px 20px", background: "#fff", color: "#3c4043",
    border: "1px solid #dadce0", borderRadius: "8px", fontSize: "14px", fontWeight: 500,
    fontFamily: "'Inter', system-ui, sans-serif", cursor: "pointer",
    transition: "box-shadow 0.2s, background 0.2s",
  },
  skipBtn: {
    display: "block", width: "100%", marginTop: "12px", padding: "10px",
    background: "none", border: "1px solid #2d3548", borderRadius: "8px",
    color: "#8b949e", fontSize: "13px", cursor: "pointer",
    fontFamily: "'Inter', system-ui, sans-serif",
  },
  error: {
    marginTop: "12px", padding: "10px 14px",
    background: "rgba(248,81,73,0.1)", border: "1px solid rgba(248,81,73,0.3)",
    borderRadius: "8px", color: "#f85149", fontSize: "12px",
  },
  // Indigo-tinted pill — reads on light AND dark themes (was hardcoded
  // GitHub-dark #161b22, which looked like a black blob in light mode).
  userPill: {
    display: "inline-flex", alignItems: "center", gap: "6px",
    padding: "3px 8px", background: "rgba(59,107,245,0.10)",
    border: "1px solid rgba(59,107,245,0.35)",
    borderRadius: "9999px", fontSize: "11px", fontWeight: 600, color: "#3B6BF5",
    fontFamily: "'Inter', system-ui, sans-serif", whiteSpace: "nowrap",
  },
  avatar: { width: "18px", height: "18px", borderRadius: "50%", border: "1px solid rgba(59,107,245,0.35)" },
  signOutBtn: {
    fontSize: "10px", color: "#3B6BF5", background: "none",
    border: "1px solid rgba(59,107,245,0.35)", borderRadius: "9999px", padding: "2px 8px",
    cursor: "pointer", fontFamily: "'Inter', system-ui, sans-serif", marginLeft: "2px",
  },
};

const MicrosoftIcon = () => (
  <svg width="18" height="18" viewBox="0 0 21 21">
    <rect x="1" y="1" width="9" height="9" fill="#F25022" />
    <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
    <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
    <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
  </svg>
);

// Google signed the person in without a tap (One Tap auto-select).
const isAutoPick = (response) => /auto/i.test(String(response?.select_by || ""));

export default function BlueprintAuth({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [error, setError] = useState("");
  const [showLogin, setShowLogin] = useState(false);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [localMode, setLocalMode] = useState(false); // No auth, localStorage only
  const [pillOpen, setPillOpen] = useState(false);
  // Returning LO whose 12h session lapsed — remembered so the Google script
  // can silently re-auth them (One Tap auto_select) instead of demanding a
  // fresh "Sign in" click every morning (Christo 7.24). Cleared by explicit
  // sign-out via the bp_signed_out flag.
  const [wantSilentReauth, setWantSilentReauth] = useState(false);
  const silentPromptedRef = useRef(false);
  const lapsedMicrosoftRef = useRef(false);
  // Whose session lapsed. A silent re-sign-in is only ever for that same
  // address (Chris 2026-12-05: Google's auto-select handed back his personal
  // Gmail and Blueprint took it, swapping him off his work login). Cleared by
  // a deliberate Sign in, where any account the person picks is theirs to pick.
  const expectEmailRef = useRef("");

  // Check for existing session
  useEffect(() => {
    const savedUser = localStorage.getItem("bp_user");
    const savedToken = localStorage.getItem("bp_token");
    if (savedUser && savedToken) {
      try {
        const parsed = JSON.parse(savedUser);
        // Membership is server-enforced on every API call (team_members table)
        if (!isTokenExpired(savedToken)) {
          setUser(parsed);
          setToken(savedToken);
          return;
        }
        // Token lapsed but this browser WAS an LO — re-auth silently below
        // unless they explicitly signed out.
        if (parsed?.email && localStorage.getItem("bp_signed_out") !== "1") {
          expectEmailRef.current = String(parsed.email).trim().toLowerCase();
          if (isMicrosoftUser(parsed)) lapsedMicrosoftRef.current = true;
          else setWantSilentReauth(true);
        }
      } catch { /* fall through */ }
      localStorage.removeItem("bp_user");
      localStorage.removeItem("bp_token");
    }
    // If no Google Client ID configured, auto-enter local mode
    if (!GOOGLE_CLIENT_ID) {
      setLocalMode(true);
    }
  }, []);

  // Load Google Identity Services script
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || localMode || user) return;
    const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
    if (existing) { setScriptLoaded(true); return; }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => setScriptLoaded(true);
    document.head.appendChild(script);
  }, [localMode, user]);

  // api.js renewed a session that ran out: hand the new token to everyone who
  // reads it from here.
  useEffect(() => {
    const onRenewed = (e) => { if (e.detail) setToken(e.detail); };
    window.addEventListener("bp-session-renewed", onRenewed);
    return () => window.removeEventListener("bp-session-renewed", onRenewed);
  }, []);

  const handleCredentialResponse = useCallback(async (response) => {
    try {
      const payload = decodeJwtPayload(response.credential);
      if (!payload) throw new Error("Invalid token");
      const { email, name, picture } = payload;
      // Google picked the account by itself (no tap) and it is not the one
      // that was signed in here: leave it. The person can still sign in by hand.
      const expect = expectEmailRef.current;
      if (expect && !response.provider && isAutoPick(response) && String(email || "").trim().toLowerCase() !== expect) return;
      // The SERVER decides membership (shared team_members table) — exchange
      // for a 12h session token with role. Legacy hardcoded list only as a
      // network-failure fallback.
      let userData = { email, name, picture, ...(response.provider ? { provider: response.provider } : {}) };
      let sessionToken = null;
      try {
        const res = await fetch(`${API_BASE}/api/collab?resource=session`, {
          method: "POST",
          headers: { "Authorization": "Bearer " + response.credential },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.token) {
            sessionToken = data.token;
            if (data.user) userData = { ...userData, ...data.user };
          }
        } else if (res.status === 403 || res.status === 401) {
          setError("Access denied. This account is not on the team. Contact Christo to get added.");
          return;
        }
      } catch { /* network trouble — legacy fallback below */ }
      if (!sessionToken) {
        if (!ALLOWED_EMAILS.includes(email)) {
          setError("Access denied. Contact Christo to get added.");
          return;
        }
        sessionToken = response.credential;
      }
      localStorage.setItem("bp_user", JSON.stringify(userData));
      localStorage.setItem("bp_token", sessionToken);
      localStorage.removeItem("bp_signed_out");
      rememberSignInMethod(response.provider === "microsoft" ? "microsoft" : "google");
      setUser(userData);
      setToken(sessionToken);
      setError("");
      setShowLogin(false);
      // Also open a Supabase session with the same Google credential so the
      // Realtime socket is authenticated — an anon socket sees no scenario
      // rows, so the LO never received a borrower's live edits.
      if (response.provider === "microsoft") signInWithMicrosoftIdToken(response.credential, response.nonce);
      else signInWithGoogleIdToken(response.credential);
    } catch {
      setError("Sign-in failed. Please try again.");
    }
  }, []);

  // A lapsed Microsoft session heals itself, like One Tap does for Google below.
  useEffect(() => {
    if (!lapsedMicrosoftRef.current || !microsoftEnabled()) return;
    lapsedMicrosoftRef.current = false;
    silentMicrosoftIdToken()
      .then((credential) => handleCredentialResponse({ credential, provider: "microsoft" }))
      .catch(() => { /* manual Sign in remains */ });
  }, [handleCredentialResponse]);
  useEffect(() => { if (showLogin) preloadMicrosoft(); }, [showLogin]);

  // ── Auto-elevate to LO mode ────────────────────────────────────────────────
  // If the person is already signed into the calculator's account system with
  // an LO-allowlist email (e.g. cgranger@xperthomelending.com), silently
  // exchange that Supabase session for a 12h LO session — no separate
  // "Sign in as Loan Officer" click in Settings. Re-runs on every auth-state
  // change and whenever the LO session lapses (user becomes null).
  useEffect(() => {
    if (user) return;
    let cancelled = false;
    const tryElevate = async (session) => {
      try {
        const s = session || await getSession();
        if (!s?.user?.email) return;
        // No client-side allowlist — the server checks the team_members table
        // (a non-team borrower session just gets a fast 403 and stays put).
        const res = await fetch(`${API_BASE}/api/collab?resource=lo-session`, {
          method: "POST",
          headers: { "Authorization": "Bearer " + s.access_token },
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!data?.token || !data?.user) return;
        // Keep the mail provider: it decides whether Send goes through Outlook or Gmail.
        const elevated = s.user.app_metadata?.provider === "azure" ? { ...data.user, provider: "microsoft" } : data.user;
        localStorage.setItem("bp_user", JSON.stringify(elevated));
        localStorage.setItem("bp_token", data.token);
        localStorage.removeItem("bp_signed_out");
        setUser(elevated);
        setToken(data.token);
        setLocalMode(false);
        setShowLogin(false);
        setError("");
      } catch { /* silent — the Settings button remains the fallback */ }
    };
    tryElevate();
    const sub = onAuthStateChange((newSession) => { if (newSession && !cancelled) tryElevate(newSession); });
    return () => { cancelled = true; sub?.unsubscribe?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!scriptLoaded || !window.google || user) return;
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleCredentialResponse,
      // Returning users re-auth without picking an account — pairs with the
      // silent prompt below so a lapsed 12h LO session heals itself.
      auto_select: true,
      // Ask Google for the account that was signed in here, not whichever one
      // it would choose on its own.
      ...(wantSilentReauth && expectEmailRef.current ? { login_hint: expectEmailRef.current } : {}),
    });
    // A browser that WAS signed in as an LO (token lapsed, no explicit
    // sign-out) gets One Tap immediately — Google auto-selects the account
    // and the server hands back a fresh session with no clicks (Christo 7.24).
    if (wantSilentReauth && !silentPromptedRef.current) {
      silentPromptedRef.current = true;
      try { window.google.accounts.id.prompt(); } catch { /* manual Sign in remains */ }
    }
  }, [scriptLoaded, user, handleCredentialResponse, wantSilentReauth]);

  // ── Heal: LO session restored from storage but no Supabase session ─────
  // (signed in by One Tap before live co-editing needed one). Re-issue the
  // Google credential silently at most daily and trade it for a Supabase
  // session. auto_select means no UI for a returning account.
  useEffect(() => {
    if (!scriptLoaded || !window.google || !user || localMode || isMicrosoftUser(user)) return;
    if (localStorage.getItem("bp_signed_out")) return;
    // At most once a day — if Supabase rejects the Google token (client ID not
    // authorized on the Google provider) we must not nag every tab.
    try {
      const last = Number(localStorage.getItem("bp_rt_heal_at") || 0);
      if (Date.now() - last < 24 * 3600 * 1000) return;
      localStorage.setItem("bp_rt_heal_at", String(Date.now()));
    } catch { /* proceed */ }
    let cancelled = false;
    (async () => {
      const s = await getSession();
      if (s || cancelled) return;
      // Only ever for the address that is signed in: Google's own pick can be
      // another of the person's accounts, and taking it would make the live
      // session (and the next sign-in) that other account.
      const mine = String(user.email || "").trim().toLowerCase();
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        auto_select: true,
        ...(mine ? { login_hint: mine } : {}),
        callback: (resp) => {
          if (!resp?.credential) return;
          const got = String(decodeJwtPayload(resp.credential)?.email || "").trim().toLowerCase();
          if (mine && got === mine) signInWithGoogleIdToken(resp.credential);
        },
      });
      try { window.google.accounts.id.prompt(); } catch { /* live receive stays off until next sign-in */ }
    })();
    return () => { cancelled = true; };
  }, [scriptLoaded, user, localMode]);

  const handleGoogleClick = () => {
    if (!window.google) return;
    // A tap on Sign in is a choice: show the accounts and let the person pick,
    // never sign straight back into the one Google used last.
    expectEmailRef.current = "";
    try { window.google.accounts.id.disableAutoSelect?.(); } catch { /* best effort */ }
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleCredentialResponse,
      auto_select: false,
    });
    window.google.accounts.id.prompt((notification) => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        const btn = document.createElement("div");
        btn.id = "bp_g_signin";
        btn.style.display = "none";
        document.body.appendChild(btn);
        window.google.accounts.id.renderButton(btn, { type: "standard", size: "large" });
        setTimeout(() => btn.querySelector('[role="button"]')?.click(), 100);
      }
    });
  };

  const handleMicrosoftClick = async () => {
    setError("");
    try {
      const { idToken, nonce } = await signInWithMicrosoft();
      await handleCredentialResponse({ credential: idToken, nonce, provider: "microsoft" });
    } catch (e) {
      if (!isPopupClosed(e)) setError("Microsoft sign-in failed. Please try again.");
    }
  };

  const handleSignOut = async () => {
    // End the Supabase session FIRST and await it — the auto-elevate effect
    // re-exchanges any live session for a fresh LO token the moment `user`
    // goes null, which made Sign out loop straight back to signed-in
    // (Christo hit this 2026-07-07). With the session gone, tryElevate's
    // getSession() returns null and the sign-out sticks.
    try { await supabaseSignOut(); } catch { /* still clear local state below */ }
    if (isMicrosoftUser(user)) {
      clearMicrosoftSession();
      localStorage.removeItem("bp_outlook_token");
    }
    localStorage.removeItem("bp_user");
    localStorage.removeItem("bp_token");
    // The lender rate sheets and the comp are the loan officer's own: never
    // leave them for the next person on this computer (bp_lo_comp is book-suffixed).
    localStorage.removeItem("bp_lender_pricing");
    for (const k of Object.keys(localStorage)) if (k.startsWith("bp_lo_comp")) localStorage.removeItem(k);
    clearPipelineCopies(); // clients' names
    pickBook(""); // the next person here starts in their own book
    // Explicit sign-out must stick: blocks the silent One Tap re-auth AND
    // Google's auto_select until the next deliberate sign-in.
    localStorage.setItem("bp_signed_out", "1");
    try { window.google?.accounts?.id?.disableAutoSelect?.(); } catch { /* best effort */ }
    setUser(null);
    setToken(null);
    setError("");
  };

  const handleSkip = () => {
    setLocalMode(true);
    setShowLogin(false);
  };

  // ─── Login modal (overlays Blueprint, doesn't block it) ──────────────────
  const loginModalOpen = showLogin && !user && !localMode;
  const lastMethod = loginModalOpen ? lastSignInMethod() : null;
  const loginModal = loginModalOpen ? (
    <div style={styles.overlay} onClick={(e) => { if (e.target === e.currentTarget) setShowLogin(false); }}>
      <div style={styles.card}>
        <div style={styles.logo}><span>Real</span><span style={{ color: "#3B6BF5" }}>Stack</span> Blueprint</div>
        <div style={styles.subtitle}>Sign in to sync scenarios across devices</div>
        <button style={{ ...styles.googleBtn, position: "relative" }} onClick={handleGoogleClick}>
          <GoogleIcon /> Sign in with Google
          {lastMethod === "google" && <LastUsedBadge />}
        </button>
        {microsoftEnabled() && (
          <button style={{ ...styles.googleBtn, position: "relative", marginTop: 10 }} onClick={handleMicrosoftClick}>
            <MicrosoftIcon /> Sign in with Microsoft
            {lastMethod === "microsoft" && <LastUsedBadge />}
          </button>
        )}
        <button style={styles.skipBtn} onClick={handleSkip}>
          Continue without signing in
        </button>
        {error && <div style={styles.error}>{error}</div>}
      </div>
    </div>
  ) : null;

  // ─── User pill (shown when signed in) ────────────────────────────────────
  const _pillDark = (() => { try { return localStorage.getItem('bp_theme_mode') === 'dark'; } catch { return false; } })();
  const _menuBg = _pillDark ? "#162034" : "#FFFFFF";
  const _menuBorder = _pillDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.10)";
  const _menuText = _pillDark ? "#EDEDED" : "#171717";
  const _menuMuted = _pillDark ? "#8A8F98" : "#737373";
  const userPill = user ? (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <button onClick={() => setPillOpen(o => !o)} title="Account" aria-label="Account" aria-haspopup="menu" aria-expanded={pillOpen} className="bp-user-pill" style={{ ...styles.userPill, cursor: "pointer" }}>
        {user.picture && <img src={user.picture} alt="" style={styles.avatar} referrerPolicy="no-referrer" />}
        {!user.picture && <span className="bp-acct-i">{(user.name || user.email || "?").trim()[0]?.toUpperCase()}</span>}
        <span className="bp-acct-n">{user.name?.split(" ")[0]}</span>
        <span className="bp-acct-n" style={{ fontSize: 8, opacity: 0.6, marginLeft: 1 }}>▾</span>
      </button>
      {pillOpen && (
        <>
          <div onClick={() => setPillOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 998 }} />
          <div style={{ position: "absolute", top: "calc(100% + 5px)", right: 0, minWidth: 160, background: _menuBg, border: `1px solid ${_menuBorder}`, borderRadius: 10, boxShadow: "0 8px 26px rgba(0,0,0,0.28)", zIndex: 999, padding: 5, fontFamily: "'Inter', system-ui, sans-serif" }}>
            <div style={{ padding: "5px 9px 7px", fontSize: 11, color: _menuMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 210 }}>{user.email || user.name}</div>
            <button onClick={() => { setPillOpen(false); handleSignOut(); }} style={{ display: "block", width: "100%", textAlign: "left", padding: "7px 9px", fontSize: 13, fontWeight: 500, color: _menuText, background: "transparent", border: "none", borderRadius: 6, cursor: "pointer" }}>Sign out</button>
          </div>
        </>
      )}
    </span>
  ) : null;

  // ─── Provide context to children ──────────────────────────────────────────
  const contextValue = {
    user,
    token,
    isAuthenticated: !!user && !!token,
    localMode,
    signOut: handleSignOut,
    // Exiting local mode here matters: the login modal is gated on
    // !localMode, and a stranded LO (expired token -> local mode) had no way
    // back in (bug found 2026-07-05 — "did borrower switching go away?").
    requestLogin: () => { setLocalMode(false); setShowLogin(true); },
    userPill,
  };

  return (
    <BlueprintAuthContext.Provider value={contextValue}>
      {children}
      {loginModal}
    </BlueprintAuthContext.Provider>
  );
}
