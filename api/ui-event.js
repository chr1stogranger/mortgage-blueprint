// api/ui-event.js — POST /api/ui-event: counts one moment on a small piece of
// UI (src/lib/uiEvent.js). Table: migrations/028_ui_events.sql.
//
// Always answers 204: counting must never get in the way of the tap.
// Counts only: no share token, borrower id, IP, user agent or ZIP is stored.
// Events and actions are an allowlist, so the table can't fill with junk.
import { applyCors } from './_cors.js';
import { rateLimited } from './_ratelimit.js';
import { getSupabaseAdmin } from './_handoffs.js';

const EVENTS = {
  pp_price_check: ['shown', 'tap', 'dismiss'],
  // The three-step start on an empty Blueprint (src/lib/quickStart.js).
  // "Request this city" where PricePoint has no homes yet (the Map button's
  // place in Quick Start). `market` carries the city and state as a slug
  // ("austin-texas"): a city name, never a ZIP or a person.
  pp_city_request: ['request'],
  quick_start: ['started', 'finished', 'skipped', 'no_price', 'explore', 'continued'],
};
const pick = (v, allowed) => (allowed.includes(v) ? v : null);

export default async function handler(req, res) {
  if (applyCors(req, res, { methods: 'POST, OPTIONS' })) return;
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
  if (rateLimited(req, res, { limit: 30 })) return;

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
  const actions = EVENTS[b?.event];
  const action = actions ? pick(b?.action, actions) : null;
  if (!action) { res.status(400).json({ error: 'fields' }); return; }

  const sb = getSupabaseAdmin();
  if (sb) {
    const market = typeof b.market === 'string' && /^[a-z0-9-]{1,40}$/.test(b.market) ? b.market : null;
    // Missing table (migration not run yet) or any other error: drop it.
    await sb.from('ui_events').insert({
      event: b.event, action,
      audience: pick(b.audience, ['borrower', 'visitor', 'lo']),
      device: pick(b.device, ['phone', 'desktop']),
      market,
    }).then(() => {}, () => {});
  }
  res.status(204).end();
}
