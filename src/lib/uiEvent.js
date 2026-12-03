import { apiUrl } from "../apiBase";

/**
 * Count one moment on a small piece of UI: POST /api/ui-event →
 * public.ui_events (migration 028). The server keeps an allowlist of events
 * and actions (api/ui-event.js); add new ones there.
 *
 * Counts only, fire-and-forget with keepalive (a tap may navigate away).
 * `extra` may carry audience (borrower | visitor) and market.
 */
export function logUiEvent(event, action, extra = {}) {
  if (!import.meta.env.PROD) return; // the dev server has no /api
  try {
    const device = typeof window !== "undefined" && window.innerWidth < 900 ? "phone" : "desktop";
    fetch(apiUrl("/api/ui-event"), {
      method: "POST",
      keepalive: true,
      // text/plain: a "simple" request, no CORS preflight (see teamTap.js).
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ event, action, device, ...extra }),
    }).catch(() => {});
  } catch { /* counting must never block the tap */ }
}
