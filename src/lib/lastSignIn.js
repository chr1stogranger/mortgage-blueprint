// "Last used" badge on the sign-in screens: remembers which method this
// device last signed in with (google / microsoft / email). Per device on
// purpose and kept on sign-out, since the point is to show it on the NEXT
// sign-in. Only the method name is stored, never the email.
//
// Google OAuth and the emailed link leave the page before sign-in finishes,
// so the click saves a PENDING method and the Supabase SIGNED_IN event
// (supabaseClient.js) makes it the last-used one. A cancelled attempt never
// lands: the pending value expires after 30 minutes.
const KEY = 'rs_last_signin';
const PENDING = 'rs_last_signin_pending';
const PENDING_TTL = 30 * 60 * 1000;
const METHODS = ['google', 'microsoft', 'email'];

export function lastSignInMethod() {
  try {
    const m = localStorage.getItem(KEY);
    return METHODS.includes(m) ? m : null;
  } catch { return null; }
}

export function rememberSignInMethod(method) {
  if (!METHODS.includes(method)) return;
  try {
    localStorage.setItem(KEY, method);
    localStorage.removeItem(PENDING);
  } catch { /* ignore */ }
}

export function markSignInPending(method) {
  if (!METHODS.includes(method)) return;
  try { localStorage.setItem(PENDING, JSON.stringify({ method, at: Date.now() })); } catch { /* ignore */ }
}

/** Called on Supabase SIGNED_IN: the pending method, if fresh, becomes last used. */
export function confirmPendingSignIn() {
  try {
    const raw = localStorage.getItem(PENDING);
    if (!raw) return;
    localStorage.removeItem(PENDING);
    const { method, at } = JSON.parse(raw);
    if (Date.now() - at < PENDING_TTL) rememberSignInMethod(method);
  } catch { /* ignore */ }
}
