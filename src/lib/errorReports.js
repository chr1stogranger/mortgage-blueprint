// Error tracking (Sentry), fetched beside the app instead of inside its first
// file: the library is about 100 KB that no screen needs in order to draw.
// With no VITE_SENTRY_DSN nothing is fetched and every call here does nothing.
//
// Nothing is lost while it loads: errors thrown before it is in are held here
// and handed over the moment it starts, then its own handlers take over.

const DSN = import.meta.env.VITE_SENTRY_DSN;
const HELD_MAX = 20;

let library = null;   // promise of the started library
const held = [];      // [error, hint] caught before it started

function hold(error, hint) {
  if (error && held.length < HELD_MAX) held.push([error, hint]);
}
const onError = (e) => hold(e?.error || (e?.message ? new Error(e.message) : null));
const onRejection = (e) => hold(e?.reason instanceof Error ? e.reason : (e?.reason != null ? new Error(String(e.reason)) : null));

/** Start error tracking. `options` are Sentry.init's, less the dsn. */
export function startErrorReports(options = {}) {
  if (!DSN || library || typeof window === 'undefined') return;
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  library = import('./errorReportsLib.js').then((Sentry) => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    Sentry.init({ dsn: DSN, ...options });
    held.splice(0).forEach(([error, hint]) => Sentry.captureException(error, hint));
    return Sentry;
  }).catch(() => null);
}

/** Report a caught error (a render crash). Does nothing when tracking is off. */
export function reportError(error, hint) {
  if (!DSN) return;
  if (!library) { hold(error, hint); return; }
  library.then((Sentry) => { if (Sentry) Sentry.captureException(error, hint); });
}
