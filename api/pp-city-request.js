// api/pp-city-request.js — POST /api/pp-city-request: someone in Blueprint
// asked for PricePoint's map to open in their city ("Request this city",
// src/lib/cityRequest.js). Stores the request with the email they gave
// (migrations/030_pp_city_requests.sql), emails us once per person per city,
// and the daily cron emails them when the city opens (api/_cityRequests.js).
//
// Public: the email is typed (or confirmed) by the person asking. Rate
// limited; one row per city per email, so a repeat is quiet. The inbox alert
// stops after ALERT_CAP a day per market (every request is still stored, and
// Ops lists them): a burst of made-up emails for one city cannot flood the inbox.
import { applyCors } from './_cors.js';
import { rateLimited } from './_ratelimit.js';
import { getSupabaseAdmin, isMissingTable } from './_handoffs.js';
import { isPricePointZip } from '../src/lib/ppMarkets.js';
import { sendRequestAlert } from './_cityRequests.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

const ALERT_CAP = 5;
const dayStart = () => new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z';
// Without the table: a count per warm instance, reset at the UTC day.
const memCount = new Map(); // market -> { day, n }
function overCapInMemory(market) {
  const day = dayStart(), cur = memCount.get(market);
  const n = cur && cur.day === day ? cur.n + 1 : 1;
  memCount.set(market, { day, n });
  if (memCount.size > 500) memCount.clear();
  return n > ALERT_CAP;
}
// With the table: a fresh request is one row, so today's rows for the market
// are today's alerts (this one included).
async function overCap(sb, market, stored) {
  if (!sb || !stored) return overCapInMemory(market);
  const { count, error } = await sb.from('pp_city_requests')
    .select('id', { count: 'exact', head: true })
    .eq('market', market).gte('created_at', dayStart());
  if (error || typeof count !== 'number') return overCapInMemory(market);
  return count > ALERT_CAP;
}

export default async function handler(req, res) {
  if (applyCors(req, res, { methods: 'POST, OPTIONS' })) return;
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
  if (rateLimited(req, res, { limit: 6 })) return;

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
  const email = clean(b?.email, 200).toLowerCase();
  const city = clean(b?.city, 80), state = clean(b?.state, 40);
  const zip = /^\d{5}$/.test(String(b?.zip || '')) ? String(b.zip) : '';
  const market = `${city} ${state}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  if (!EMAIL_RE.test(email) || !city || !market) { res.status(400).json({ error: 'fields' }); return; }
  // Already open: nothing to ask for.
  if (zip && isPricePointZip(zip)) { res.status(200).json({ ok: true, open: true }); return; }
  const audience = ['lo', 'borrower', 'visitor'].includes(b?.audience) ? b.audience : null;

  let stored = false, fresh = true;
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb.from('pp_city_requests')
      .upsert({ market, city, state, zip: zip || null, email, audience }, { onConflict: 'market,email', ignoreDuplicates: true })
      .select('id');
    if (error) { if (!isMissingTable(error)) console.error('[pp-city-request]', error.message); }
    else { stored = true; fresh = (data || []).length > 0; }
  }
  // One alert per person per city, at most ALERT_CAP a day per market; if
  // storing failed the email is the record.
  if (fresh) {
    const capped = await overCap(sb, market, stored);
    if (capped) console.warn(`[pp-city-request] alert cap reached for ${market}, request stored without an alert`);
    const out = capped ? { success: true } : await sendRequestAlert({ city, state, zip, email, audience, stored });
    if (!out.success) console.error('[pp-city-request] alert failed:', out.error);
    if (!out.success && !stored) { res.status(503).json({ error: 'try again' }); return; }
  }
  res.status(200).json({ ok: true });
}
