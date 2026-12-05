import { createClient } from '@supabase/supabase-js';
import { enrichPoolRow, extractPhotos, isUsablePhoto } from './_enrich.js';
import { safeEq } from './_safeEq.js';

// Raise the function budget: this cron now resolves predictions AND runs the
// nightly Free Play photo backfill (folded in here to stay under the Hobby plan's
// 12-serverless-function limit — a standalone cron-enrich would be a 13th function).
// 300s (Pro tier) — 60s died with ~85 unresolved predictions at one sequential
// RapidAPI fetch per zpid.
export const config = { maxDuration: 300 };

// CORS configuration
const ALLOWED_ORIGINS = [
  'https://blueprint.realstack.app',
  'https://mortgage-blueprint.vercel.app',
  'http://localhost:5173',
];

// ── Free Play pool photo backfill ────────────────────────────────────────────
// County (RentCast) rows ship with photo=null, so Free Play cards look empty until
// a user opens one. This proactively enriches the freshest photo-less rows per
// market. Sized small so it shares the 60s budget with prediction resolution.
const ENRICH_MARKETS = ['sf', 'oakland', 'berkeley', 'alameda', 'la', 'sd', 'austin'];
const ENRICH_ROWS_PER_MARKET = 4;
const ENRICH_MAX_CALLS = 24;   // hard cap per run — protects the RapidAPI quota
const ENRICH_MAX_ATTEMPTS = 3; // skip rows that keep failing to resolve
const enrichSleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runEnrichPass(supabase) {
  const apiKey = process.env.RAPIDAPI_KEY;
  if (!apiKey) return { enriched: 0, attempted: 0, skipped: 'no_api_key' };
  const apiHost = process.env.RAPIDAPI_HOST || 'real-time-real-estate-data.p.rapidapi.com';
  let calls = 0, enriched = 0, attempted = 0;
  for (const market of ENRICH_MARKETS) {
    if (calls >= ENRICH_MAX_CALLS) break;
    const { data: rows } = await supabase
      .from('pp_property_pool')
      .select('id, zpid, address, city, state, zip, sold_price, year_built, enrich_attempts, photo')
      .eq('market_id', market)
      .or('photo.is.null,photo.eq.')
      .lt('enrich_attempts', ENRICH_MAX_ATTEMPTS)
      .order('sold_date', { ascending: false })
      .limit(ENRICH_ROWS_PER_MARKET);
    for (const row of (rows || [])) {
      if (calls >= ENRICH_MAX_CALLS) break;
      attempted++; calls++;
      const r = await enrichPoolRow(supabase, row, { apiKey, apiHost });
      if (r.enriched) enriched++;
      await enrichSleep(250);
    }
  }
  console.error(`[CronResolve] enrich pass: attempted=${attempted} enriched=${enriched} calls=${calls}`);
  return { enriched, attempted };
}

// ─── Daily fresh-search pump (folded in — Hobby 12-fn limit) ───
// Pumps /api/sold-comps?freshsearch=1 for each launch market: a search-ONLY
// discovery (Zillow recentlySold, no RentCast) so sales from the last few days
// flow into pp_property_pool every day, not just on the Monday pool-seed.
// County-record (RentCast) data lags 2-4 months — this is what keeps Free Play
// comps current.
// Small concurrency pool. Keeps allSettled semantics: one market failing
// never kills the others. Width 2 keeps RapidAPI under its per-second limit.
async function runPool(items, width, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try { results[i] = await fn(items[i], i); }
      catch (err) { results[i] = { error: err?.message || String(err) }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, worker));
  return results;
}

const PUMP_MARKETS = [
  'San Francisco', 'Alameda', 'Oakland', 'Berkeley',
  'Los Angeles', 'San Diego', 'Austin',
];

async function runFreshSearchPump() {
  const secret = process.env.CRON_SECRET;
  if (!secret) return { skipped: 'no_cron_secret' };
  // Canonical domain, NOT VERCEL_URL. The per-deployment URL sits behind
  // Vercel deployment protection, which returns an HTML SSO page instead of
  // JSON ("Unexpected token '<'" in the cron logs).
  const baseUrl = 'https://blueprint.realstack.app';
  // One market at a time (was 2-wide, and before that a 6-wide Promise.all).
  // Each market runs in its own lambda, so _rapid.js's per-second pacer cannot
  // span them; two lambdas each paging search-sold back-to-back was still the
  // Oct 22 / Oct 24 08:00 UTC Redfin 429. Six markets at 5-35 s each fits the
  // 300 s maxDuration with room.
  const results = await runPool(PUMP_MARKETS, 1, async (market) => {
    const t0 = Date.now();
    try {
      const r = await fetch(
        `${baseUrl}/api/sold-comps?city=${encodeURIComponent(market)}&freshsearch=1`,
        { headers: { Authorization: `Bearer ${secret}` } }
      );
      const j = await r.json();
      return {
        market,
        status: r.status,
        newlyAdded: j.newlyAdded ?? 0,
        poolPrimeSize: j.poolPrimeSize,
        latencyMs: Date.now() - t0,
      };
    } catch (err) {
      return { market, error: err.message, latencyMs: Date.now() - t0 };
    }
  });
  console.error(`[CronResolve] fresh-search pump: ${JSON.stringify(results)}`);
  return results;
}

// Get Supabase admin client
function getSupabaseAdmin() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

// Extract sold price and date from priceHistory
// RapidAPI uses `event` field (not `eventType`) — matches sold-comps.js pattern
function extractSoldEvent(priceHistory) {
  if (!priceHistory || !Array.isArray(priceHistory)) return null;

  const soldEvent = priceHistory.find(
    (evt) =>
      evt.event === 'Sold' ||
      evt.event === 'SOLD' ||
      (evt.event && evt.event.toLowerCase().includes('sold')) ||
      evt.event === 'Closed'
  );

  if (soldEvent && soldEvent.price) {
    return {
      soldPrice: soldEvent.price,
      soldDate: soldEvent.date || soldEvent.priceChangeDate || new Date().toISOString(),
    };
  }

  return null;
}

// Fetch property details from RapidAPI
async function fetchPropertyDetails(zpid) {
  if (!process.env.RAPIDAPI_KEY) {
    console.error('[CronResolve] RAPIDAPI_KEY not set');
    throw new Error('RAPIDAPI_KEY missing');
  }

  // /property-details is the path this host actually serves (same one
  // propertydetails.js and _enrich.js use). The original /property?zpid=
  // 404'd on every call, so no prediction ever resolved.
  const apiHost = process.env.RAPIDAPI_HOST || 'real-time-real-estate-data.p.rapidapi.com';
  const options = {
    method: 'GET',
    headers: {
      'X-RapidAPI-Key': process.env.RAPIDAPI_KEY,
      'X-RapidAPI-Host': apiHost,
    },
  };

  try {
    // One retry on transient upstream failures (429/5xx). Five zpids fetch in
    // parallel, so a single RapidAPI blip used to drop the whole chunk until
    // the next day's run.
    const RETRYABLE = new Set([429, 500, 502, 503, 504]);
    let response;
    for (let attempt = 0; attempt < 2; attempt++) {
      response = await fetch(
        `https://${apiHost}/property-details?zpid=${zpid}`,
        options
      );
      if (response.ok || !RETRYABLE.has(response.status) || attempt === 1) break;
      console.warn(`[CronResolve] RapidAPI ${response.status} for zpid ${zpid}, retrying once`);
      await enrichSleep(1500 + Math.floor(Math.random() * 500));
    }

    if (!response.ok) {
      console.error(`[CronResolve] RapidAPI error for zpid ${zpid}: ${response.status}`);
      return null;
    }

    const raw = await response.json();
    return raw.data || raw;
  } catch (error) {
    console.error(`[CronResolve] Failed to fetch zpid ${zpid}: ${error.message}`);
    return null;
  }
}

// ── Redfin-sourced For Sale homes (rf_<id>, the pending set /api/pricepoint
// merges in) have no Zillow zpid, and resolution reads Zillow property-details.
// Map once by address → Zillow zpid via /search, cached in pp_city_cache
// ("zmap:rf_…"), so each predicted home costs one extra call, ever. ──
const MARKET_CITY = { sf: 'San Francisco', oakland: 'Oakland', berkeley: 'Berkeley', alameda: 'Alameda', la: 'Los Angeles', sd: 'San Diego', austin: 'Austin' };
const streetCanon = (s) => String(s || '').toLowerCase().replace(/\b(avenue)\b/g, 'ave').replace(/\b(street)\b/g, 'st').replace(/[^a-z0-9# ]/g, ' ').replace(/\s+/g, ' ').trim();
async function zillowZpidForRedfin(rfId, supabase) {
  const key = `zmap:${rfId}`;
  try {
    const { data: row } = await supabase.from('pp_city_cache').select('data').eq('cache_key', key).maybeSingle();
    if (row?.data?.zpid) return String(row.data.zpid);
  } catch { /* look it up */ }
  const { data: pred } = await supabase.from('pp_predictions').select('address, market_id, guess_id').eq('zpid', rfId).limit(1).maybeSingle();
  if (!pred?.address) return null;
  let city = MARKET_CITY[pred.market_id] || '', zip = '', state = '';
  if (pred.guess_id) {
    const { data: g } = await supabase.from('pp_guesses').select('city, zip, state').eq('id', pred.guess_id).maybeSingle();
    city = g?.city || city; zip = g?.zip || ''; state = g?.state || '';
  }
  // The state used to be hard-coded CA, so a pending home in Miami, Seattle or
  // any other non-CA market never found its zpid and never resolved.
  if (!state && pred.market_id) {
    const { data: m } = await supabase.from('pp_markets').select('name, state').eq('id', pred.market_id).maybeSingle();
    state = m?.state || ''; city = city || m?.name || '';
  }
  state = state || 'CA';
  const apiHost = process.env.RAPIDAPI_HOST || 'real-time-real-estate-data.p.rapidapi.com';
  try {
    const q = [pred.address, city, `${state} ${zip}`.trim()].filter(Boolean).join(', ');
    const r = await fetch(`https://${apiHost}/search?location=${encodeURIComponent(q)}`, { headers: { 'X-RapidAPI-Key': process.env.RAPIDAPI_KEY, 'X-RapidAPI-Host': apiHost } });
    const j = await r.json().catch(() => null);
    const list = (j && (Array.isArray(j.data) ? j.data : j.data?.results)) || [];
    const want = streetCanon(pred.address);
    const hit = list.find(x => streetCanon(String(x?.streetAddress || x?.address || '').split(',')[0]) === want);
    if (!hit?.zpid) { console.warn(`[CronResolve] no Zillow match for ${rfId} (${q})`); return null; }
    await supabase.from('pp_city_cache').upsert({ cache_key: key, data: { zpid: String(hit.zpid) }, updated_at: new Date().toISOString() }, { onConflict: 'cache_key' });
    return String(hit.zpid);
  } catch (e) {
    console.error(`[CronResolve] zpid lookup failed for ${rfId}: ${e.message}`);
    return null;
  }
}

// Process a batch of zpids
async function processBatch(zpids, supabase) {
  const results = {
    resolved: 0,
    errors: [],
    resolvedPredictions: [],
  };

  for (const zpid of zpids) {
    try {
      // Fetch property details (rf_ rows: via their mapped Zillow zpid; the
      // predictions keep their rf_ zpid, which the queries below match on)
      const lookupZpid = String(zpid).startsWith('rf_') ? await zillowZpidForRedfin(zpid, supabase) : zpid;
      if (!lookupZpid) { results.errors.push(`No Zillow zpid for ${zpid} yet`); continue; }
      const propertyData = await fetchPropertyDetails(lookupZpid);

      if (!propertyData) {
        results.errors.push(`Failed to fetch zpid ${zpid}`);
        continue;
      }

      // Check for sold status via priceHistory
      const soldEvent = extractSoldEvent(propertyData.priceHistory);

      if (!soldEvent) {
        // Property not yet sold
        continue;
      }

      const soldPrice = soldEvent.soldPrice;
      const soldDate = soldEvent.soldDate;

      // Get all unresolved predictions for this zpid
      const { data: allPredictions, error: selectError } = await supabase
        .from('pp_predictions')
        .select('id, player_id, predicted_price, list_price, address, predicted_at')
        .eq('zpid', zpid)
        .eq('resolved', false);

      if (selectError) {
        results.errors.push(`Failed to fetch predictions for zpid ${zpid}: ${selectError.message}`);
        continue;
      }

      // Only score predictions made ON OR BEFORE the sold date — an active
      // listing's priceHistory still carries its PREVIOUS sale, and scoring
      // against that resolves a call the moment it's made (found 2026-08-25:
      // a fresh call on an active $945k listing "resolved" against the home's
      // 2021 $780k sale). A prediction that postdates the newest Sold event
      // is waiting on the NEXT close — leave it unresolved.
      const soldDay = String(soldDate).slice(0, 10);
      const predictions = (allPredictions || []).filter((p) => {
        if (!p.predicted_at) return true; // legacy rows: no timestamp to gate on
        return new Date(p.predicted_at).toISOString().slice(0, 10) <= soldDay;
      });

      if (predictions.length === 0) {
        continue;
      }

      // Score EACH prediction on its own guess (the old code scored only
      // predictions[0] and applied that to everyone), then rank so we can tell
      // each player where they landed. These are everyone who predicted this
      // listing — a challenge pair, plus any other players who called it.
      const soldStr = `$${(soldPrice / 1000000).toFixed(2)}M`;
      // Hero photo for the result email/push — we already have the listing.
      const photo = extractPhotos(propertyData).find(isUsablePhoto) || null;
      const scored = predictions.map((p) => ({
        ...p,
        pctOff: Math.abs((p.predicted_price - soldPrice) / soldPrice * 100),
      }));
      const ranked = [...scored].sort((a, b) => a.pctOff - b.pctOff);
      const n = scored.length;
      const rankOf = (id) => ranked.findIndex((r) => r.id === id) + 1;

      // Update each prediction with its OWN accuracy.
      let updateError = null;
      for (const p of scored) {
        const { error } = await supabase
          .from('pp_predictions')
          .update({
            resolved: true,
            sold_price: soldPrice,
            pct_off: parseFloat(p.pctOff.toFixed(2)),
            resolved_at: new Date().toISOString(),
          })
          .eq('id', p.id);
        if (error) { updateError = error; break; }
      }

      if (updateError) {
        results.errors.push(`Failed to update predictions for zpid ${zpid}: ${updateError.message}`);
        continue;
      }

      // Per-player notification. With 2+ callers we frame it as a result
      // ("closest of N" / a win); solo, it's just how their own call did.
      const notificationInserts = scored.map((pred) => {
        const rank = rankOf(pred.id);
        const won = n > 1 && rank === 1;
        const off = pred.pctOff.toFixed(1);
        const body = n > 1
          ? (won
              ? `${pred.address} sold for ${soldStr}. You were ${off}% off — closest of ${n}! 🏆`
              : `${pred.address} sold for ${soldStr}. You were ${off}% off — #${rank} of ${n}.`)
          : `${pred.address} sold for ${soldStr} — you were ${off}% off!`;
        return {
          player_id: pred.player_id,
          type: 'prediction_resolved',
          title: won ? 'You won the call! 🏆' : 'Your prediction resolved!',
          body,
          payload: {
            zpid,
            address: pred.address,
            predicted_price: pred.predicted_price,
            sold_price: soldPrice,
            pct_off: parseFloat(pred.pctOff.toFixed(2)),
            list_price: pred.list_price,
            rank,
            of: n,
            photo,
          },
        };
      });

      const { data: notifications, error: notifError } = await supabase
        .from('pp_notifications')
        .insert(notificationInserts)
        .select('id, player_id');

      if (notifError) {
        results.errors.push(`Failed to insert notifications for zpid ${zpid}: ${notifError.message}`);
        continue;
      }

      // For each notification, create queue entries per enabled channel.
      // No 'in_app' rows: migration 010's channel CHECK only allows
      // push/email/sms, and an in_app row would poison the whole batched
      // insert — in-app delivery is just the pp_notifications row itself,
      // which the client polls directly.
      const queueEntries = [];

      // Fetch every player's notification preferences in ONE query instead of
      // one round trip per notification (was an N+1 inside this loop).
      const playerIds = [...new Set(notifications.map((n) => n.player_id))];
      const prefsById = new Map();
      if (playerIds.length > 0) {
        const { data: prefRows, error: prefError } = await supabase
          .from('pp_players')
          .select('id, push_enabled, email_enabled, sms_enabled')
          .in('id', playerIds);

        if (prefError) {
          console.error(`[CronResolve] Failed to fetch player prefs for zpid ${zpid}: ${prefError.message}`);
        } else {
          for (const row of prefRows || []) prefsById.set(row.id, row);
        }
      }

      for (const notif of notifications) {
        const playerPrefs = prefsById.get(notif.player_id);

        // Same outcome as the old .single() error path: no player row, no
        // queue entries for that notification.
        if (!playerPrefs) {
          console.error(`[CronResolve] No player prefs found for user ${notif.player_id}; skipping queue entries`);
          continue;
        }

        for (const channel of ['push', 'email', 'sms']) {
          if (playerPrefs?.[`${channel}_enabled`]) {
            queueEntries.push({
              notification_id: notif.id,
              player_id: notif.player_id,
              channel,
              status: 'pending',
            });
          }
        }
      }

      // Insert all queue entries in batch. The live table may still be on
      // migration 010, which has no player_id column — strip and retry on
      // PGRST204 rather than losing the queue rows (cron-deliver resolves the
      // player via notification_id anyway).
      if (queueEntries.length > 0) {
        let { error: queueError } = await supabase
          .from('pp_notification_queue')
          .insert(queueEntries);

        if (queueError && queueError.code === 'PGRST204') {
          ({ error: queueError } = await supabase
            .from('pp_notification_queue')
            .insert(queueEntries.map(({ player_id, ...rest }) => rest)));
        }

        if (queueError) {
          results.errors.push(`Failed to insert queue entries for zpid ${zpid}: ${queueError.message}`);
          continue;
        }
        results.queued = (results.queued || 0) + queueEntries.length;
      }

      results.resolved += 1;
      results.resolvedPredictions.push({
        zpid,
        address: predictions[0].address,
        soldPrice,
        predictionCount: predictions.length,
      });

    } catch (error) {
      results.errors.push(`Unexpected error processing zpid ${zpid}: ${error.message}`);
    }
  }

  return results;
}

// Verify CORS origin
function verifyCORS(origin) {
  return ALLOWED_ORIGINS.includes(origin);
}

export default async function handler(req, res) {
  const origin = req.headers.origin || '';

  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', verifyCORS(origin) ? origin : '');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Authentication: Check CRON_SECRET
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    console.error('[CronResolve] CRON_SECRET not configured');
    return res.status(500).json({ error: 'Server misconfiguration' });
  }

  // Accept secret from Authorization header (Vercel cron sends this)
  // or as query param (for manual testing)
  const authHeader = req.headers.authorization || '';
  const querySecret = req.query.secret || '';
  const providedSecret = authHeader.replace('Bearer ', '') || querySecret;

  if (!safeEq(providedSecret, cronSecret)) {
    console.error('[CronResolve] Unauthorized request');
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      console.error('[CronResolve] Supabase configuration missing');
      return res.status(500).json({ error: 'Database configuration missing' });
    }

    // ── Fast health check (?check=1) ──
    // Verifies every table/column the resolver touches EXISTS and is queryable,
    // WITHOUT the slow RapidAPI resolve + photo backfill + fresh-search (that
    // full pass can exceed the gateway timeout → 504 from a browser). This is
    // what the in-app "Check resolver" button hits — a schema smoke test.
    if (String(req.query.check) === '1') {
      const errors = [];
      const tables = {};
      const probe = async (label, q) => {
        const { error } = await q;
        tables[label] = error ? `ERR: ${error.message}` : 'ok';
        if (error) errors.push(`${label}: ${error.message}`);
      };
      await probe('pp_predictions', supabase.from('pp_predictions').select('id,player_id,predicted_price,list_price,zpid,resolved,sold_price,pct_off,resolved_at').limit(1));
      await probe('pp_notifications', supabase.from('pp_notifications').select('id,player_id,type,title,body,payload').limit(1));
      await probe('pp_notification_queue', supabase.from('pp_notification_queue').select('id,notification_id,channel,status').limit(1));
      await probe('pp_players.prefs', supabase.from('pp_players').select('push_enabled,email_enabled,sms_enabled').limit(1));
      let unresolved = null;
      try {
        const { count } = await supabase.from('pp_predictions').select('id', { count: 'exact', head: true }).eq('resolved', false);
        unresolved = count ?? null;
      } catch { /* count is best-effort */ }
      return res.status(200).json({ mode: 'check', ok: errors.length === 0, unresolved, tables, errors, timestamp: new Date().toISOString() });
    }

    // ── Repair pass (?repair=1) ──
    // Un-resolves predictions that were scored against a sale PREDATING the
    // prediction (the active-listing/previous-sale bug above), and deletes
    // their wrong notifications before delivery picks them up (queue rows
    // cascade off the notification). Scans resolutions from the last 48h.
    if (String(req.query.repair) === '1') {
      const cutoff = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
      const { data: recent, error: repErr } = await supabase
        .from('pp_predictions')
        .select('id, player_id, zpid, predicted_at, sold_price')
        .eq('resolved', true)
        .gte('resolved_at', cutoff);
      if (repErr) return res.status(500).json({ error: repErr.message });

      const byZpid = {};
      for (const p of (recent || [])) (byZpid[p.zpid] = byZpid[p.zpid] || []).push(p);

      let unresolvedAgain = 0, kept = 0, notifsDeleted = 0;
      const reverted = [];
      for (const [zpid, preds] of Object.entries(byZpid)) {
        const propertyData = await fetchPropertyDetails(zpid);
        const soldEvent = propertyData ? extractSoldEvent(propertyData.priceHistory) : null;
        const soldDay = soldEvent ? String(soldEvent.soldDate).slice(0, 10) : null;
        for (const p of preds) {
          const predDay = p.predicted_at ? new Date(p.predicted_at).toISOString().slice(0, 10) : null;
          // Valid only when a Sold event exists on/after the prediction date.
          // No predicted_at (legacy) → keep; refetch failure → keep (do not
          // destroy resolutions on a flaky fetch).
          const valid = !predDay || (propertyData && soldDay && predDay <= soldDay);
          if (valid) { kept++; continue; }

          const { error: unErr } = await supabase
            .from('pp_predictions')
            .update({ resolved: false, sold_price: null, pct_off: null, resolved_at: null })
            .eq('id', p.id);
          if (unErr) { console.error(`[CronResolve] repair un-resolve failed for ${p.id}: ${unErr.message}`); continue; }
          unresolvedAgain++;
          reverted.push({ zpid, predictionId: p.id, wrongSoldPrice: p.sold_price });

          const { data: badNotifs } = await supabase
            .from('pp_notifications')
            .select('id')
            .eq('player_id', p.player_id)
            .eq('type', 'prediction_resolved')
            .gte('created_at', cutoff)
            .filter('payload->>zpid', 'eq', String(zpid));
          for (const n of (badNotifs || [])) {
            const { error: delErr } = await supabase.from('pp_notifications').delete().eq('id', n.id);
            if (!delErr) notifsDeleted++;
          }
        }
      }
      console.error(`[CronResolve] repair: kept=${kept} unresolvedAgain=${unresolvedAgain} notifsDeleted=${notifsDeleted}`);
      return res.status(200).json({ mode: 'repair', kept, unresolvedAgain, notifsDeleted, reverted, timestamp: new Date().toISOString() });
    }

    // Get distinct zpids with unresolved predictions
    const { data: predictions, error: selectError } = await supabase
      .from('pp_predictions')
      .select('zpid')
      .eq('resolved', false)
      .order('zpid');

    if (selectError) {
      console.error(`[CronResolve] Failed to fetch unresolved predictions: ${selectError.message}`);
      return res.status(500).json({ error: selectError.message });
    }

    // Extract unique zpids
    const uniqueZpids = [...new Set(predictions.map((p) => p.zpid))];

    if (uniqueZpids.length === 0) {
      console.error('[CronResolve] No unresolved predictions found');
      // Still run the Free Play photo backfill + fresh-search pump even when
      // there's nothing to resolve. Parallel — they hit different APIs and
      // must share the 60s budget.
      let enrich = null, freshSearch = null;
      const [enrichR, pumpR] = await Promise.allSettled([
        runEnrichPass(supabase),
        runFreshSearchPump(),
      ]);
      if (enrichR.status === 'fulfilled') enrich = enrichR.value;
      else console.error(`[CronResolve] enrich pass failed: ${enrichR.reason?.message}`);
      if (pumpR.status === 'fulfilled') freshSearch = pumpR.value;
      else console.error(`[CronResolve] fresh-search pump failed: ${pumpR.reason?.message}`);
      return res.status(200).json({
        resolved: 0,
        checked: 0,
        errors: [],
        enrich,
        freshSearch,
        timestamp: new Date().toISOString(),
      });
    }

    // Process in batches of 10 (max per invocation)
    const batchSize = 10;
    const allResults = {
      resolved: 0,
      checked: 0,
      queued: 0,
      errors: [],
      resolvedPredictions: [],
    };

    for (let i = 0; i < uniqueZpids.length; i += batchSize) {
      const batch = uniqueZpids.slice(i, i + batchSize);
      allResults.checked += batch.length;

      // Process batch in parallel chunks of 5
      const chunkSize = 5;
      for (let j = 0; j < batch.length; j += chunkSize) {
        const chunk = batch.slice(j, j + chunkSize);
        const batchResults = await processBatch(chunk, supabase);

        allResults.resolved += batchResults.resolved;
        allResults.queued += batchResults.queued || 0;
        allResults.errors.push(...batchResults.errors);
        allResults.resolvedPredictions.push(...batchResults.resolvedPredictions);
      }
    }

    // Chain-fire delivery so the payoff notification lands minutes after the
    // sale resolves instead of at the next 9:00 UTC cron-deliver run. Best
    // effort — the daily cron still sweeps anything this misses.
    let deliver = null;
    if (allResults.queued > 0) {
      try {
        // Canonical domain, NOT VERCEL_URL — the per-deployment URL sits
        // behind Vercel deployment protection, which eats the call.
        const r = await fetch(`https://blueprint.realstack.app/api/cron-deliver`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${cronSecret}` },
        });
        deliver = await r.json();
        console.error(`[CronResolve] chained deliver: ${JSON.stringify(deliver)}`);
      } catch (err) {
        console.error(`[CronResolve] chained deliver failed: ${err.message}`);
      }
    }

    // Log summary
    console.error(
      `[CronResolve] Checked ${allResults.checked} zpids, resolved ${allResults.resolved} predictions for ${allResults.resolvedPredictions.length} properties`
    );

    // Free Play photo backfill + fresh-search pump (folded in). Non-fatal,
    // parallel to share the 60s budget.
    let enrich = null, freshSearch = null;
    const [enrichR, pumpR] = await Promise.allSettled([
      runEnrichPass(supabase),
      runFreshSearchPump(),
    ]);
    if (enrichR.status === 'fulfilled') enrich = enrichR.value;
    else console.error(`[CronResolve] enrich pass failed: ${enrichR.reason?.message}`);
    if (pumpR.status === 'fulfilled') freshSearch = pumpR.value;
    else console.error(`[CronResolve] fresh-search pump failed: ${pumpR.reason?.message}`);

    return res.status(200).json({
      resolved: allResults.resolved,
      checked: allResults.checked,
      queued: allResults.queued,
      errors: allResults.errors,
      resolvedPredictions: allResults.resolvedPredictions,
      deliver,
      enrich,
      freshSearch,
      timestamp: new Date().toISOString(),
    });

  } catch (error) {
    console.error(`[CronResolve] Unexpected error: ${error.message}`);
    return res.status(500).json({
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
}
