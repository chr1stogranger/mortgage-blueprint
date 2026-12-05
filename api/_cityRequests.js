// api/_cityRequests.js — "Request this city" email (not a function: the
// underscore keeps Vercel from routing it). Used by api/pp-city-request.js
// (the alert to us) and api/cron-deliver.js (the "your city is open" email).
// Table: migrations/030_pp_city_requests.sql.
import { isPricePointZip, marketForZip } from '../src/lib/ppMarkets.js';
import { unsubUrl, unsubHeaders, loadSender } from './_ppUnsub.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FROM = () => process.env.RESEND_FROM || 'PricePoint <blueprint@realstack.app>';

/** Where a new request is announced. */
export const alertAddress = () => String(process.env.CITY_REQUEST_ALERT_EMAIL || 'support@realstack.app').trim();

export async function resendSend(message) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { success: false, error: 'RESEND_API_KEY not configured' };
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM(), ...message }),
    });
    return { success: resp.ok, error: resp.ok ? null : `Resend ${resp.status}` };
  } catch (e) { return { success: false, error: e.message }; }
}

/** The note to us: someone asked for a city. Internal, so no unsubscribe. */
export function sendRequestAlert({ city, state, zip, email, audience, stored }) {
  const place = [city, state].filter(Boolean).join(', ') || zip || 'a city';
  const who = { lo: 'a loan officer', borrower: 'a borrower', visitor: 'a visitor' }[audience] || 'someone';
  return resendSend({
    to: alertAddress(),
    reply_to: email,
    subject: `PricePoint city request: ${place}`,
    html: `<div style="font-family:Inter,-apple-system,sans-serif;font-size:15px;line-height:1.6;color:#171717">
<p><strong>${esc(place)}</strong>${zip ? ` (ZIP ${esc(zip)})` : ''} was requested by ${esc(who)}: <a href="mailto:${esc(email)}">${esc(email)}</a>.</p>
<p>They were told a city usually opens in 24 to 48 hours and that they will get an email when it does. That email goes out by itself the morning after the city is added to PricePoint's markets.</p>
<p style="color:#737373;font-size:13px">${stored ? 'The request is on the City Requests tab in Ops.' : 'The request could NOT be stored (run migrations/030_pp_city_requests.sql), so this email is the only record and they will not be emailed automatically.'}</p>
</div>`,
  });
}

function openEmailHtml(r, marketName, sender) {
  const url = `https://blueprint.realstack.app/pricepoint`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f5f5f5;margin:0;padding:20px">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.08)"><div style="padding:32px 32px 36px">
  <div style="font-size:13px;font-weight:700;letter-spacing:2px;color:#3B6BF5;text-transform:uppercase;margin-bottom:20px">PricePoint</div>
  <h1 style="font-size:22px;font-weight:700;color:#171717;margin:0 0 10px">${esc(marketName)} is open</h1>
  <p style="font-size:15px;line-height:1.6;color:#525252;margin:0 0 20px">You asked for the map of homes for sale in ${esc(r.city || marketName)}. It is ready: open Mortgage Blueprint, press Map beside the address, and pick a home to see its payment.</p>
  <div style="margin-top:28px"><a href="${url}" style="display:inline-block;background-color:#3B6BF5;color:#fff;padding:14px 28px;border-radius:9999px;text-decoration:none;font-weight:600;font-size:15px">Open the map</a></div>
  <div style="border-top:1px solid #e5e5e5;margin-top:32px;padding-top:16px;font-size:11px;color:#999">
    <p>You're receiving this once because you asked us to open this city. <a href="${esc(unsubUrl(r.id))}">Unsubscribe</a></p>
    <p>PricePoint &mdash; powered by RealStack &middot; ${esc(sender.company)} NMLS #${esc(sender.companyNmls)} &middot; Chris Granger NMLS #${esc(sender.nmls)}${sender.address ? `<br>${esc(sender.address)}` : ''}</p>
  </div>
</div></div></body></html>`;
}

/**
 * Email everyone whose requested ZIP is now inside a PricePoint market, once.
 * Called from the daily cron; never throws (a missing table is just nothing
 * to do). Returns how many went out.
 */
export async function notifyOpenedCities(supabase) {
  try {
    const { data, error } = await supabase.from('pp_city_requests')
      .select('id, city, state, zip, email')
      .is('notified_at', null).is('unsubscribed_at', null)
      .order('created_at', { ascending: true }).limit(200);
    if (error || !data?.length) return 0;
    const ready = data.filter(r => isPricePointZip(r.zip));
    if (!ready.length) return 0;
    const sender = await loadSender(supabase);
    let sent = 0;
    for (const r of ready) {
      const m = marketForZip(r.zip);
      const name = m ? `${m.name}, ${m.state}` : (r.city || 'Your city');
      const out = await resendSend({ to: r.email, subject: `${m?.name || r.city || 'Your city'} is open on PricePoint`, html: openEmailHtml(r, name, sender), headers: unsubHeaders(r.id) });
      if (!out.success) { console.error('[city-requests] send failed:', out.error); continue; }
      await supabase.from('pp_city_requests').update({ notified_at: new Date().toISOString() }).eq('id', r.id);
      sent++;
    }
    return sent;
  } catch (e) {
    console.error('[city-requests] notify failed:', e.message);
    return 0;
  }
}
