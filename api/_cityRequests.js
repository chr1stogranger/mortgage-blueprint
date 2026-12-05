// api/_cityRequests.js — "Request this city" email (not a function: the
// underscore keeps Vercel from routing it). Used by api/pp-city-request.js
// (the alert to us) and api/cron-deliver.js (the "your city is open" email).
// Table: migrations/030_pp_city_requests.sql.
import { isPricePointZip, marketForZip } from '../src/lib/ppMarkets.js';
import { unsubUrl, unsubHeaders, loadSender } from './_ppUnsub.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FROM = () => process.env.RESEND_FROM || 'PricePoint <blueprint@realstack.app>';

/** Where a new request is announced (Chris 2026-12-05: his Xpert inbox). */
export const alertAddress = () => String(process.env.CITY_REQUEST_ALERT_EMAIL || 'cgranger@xperthomelending.com').trim();

// Every email is the PricePoint card (Chris 2026-12-05: "every email should
// be a branded email"), the same one cron-deliver's notifications use: white
// card on gray, the PRICEPOINT overline in Grange blue, a pill button, and the
// powered-by line at the foot. `facts` are label / value tiles.
function card({ title, body, facts = [], cta, foot }) {
  const tile = ([label, value]) => `<td width="${Math.floor(100 / facts.length)}%" style="padding:14px 6px;text-align:center;vertical-align:top">
      <div style="font-size:10px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#737373;margin-bottom:6px">${esc(label)}</div>
      <div style="font-size:15px;font-weight:800;color:#171717;word-break:break-word">${esc(value)}</div></td>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f5f5f5;margin:0;padding:20px">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.08)">
<div style="height:6px;background-color:#3B6BF5;background:linear-gradient(135deg,#3B6BF5,#2B4FCE)"></div>
<div style="padding:32px 32px 36px">
  <div style="font-size:13px;font-weight:700;letter-spacing:2px;color:#3B6BF5;text-transform:uppercase;margin-bottom:20px">PricePoint</div>
  <h1 style="font-size:22px;font-weight:700;color:#171717;margin:0 0 10px">${esc(title)}</h1>
  <div style="font-size:15px;line-height:1.6;color:#525252;margin:0 0 20px">${body}</div>
  ${facts.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;background:#F7F8FA;border:1px solid #E5E7EB;border-radius:12px;margin:0 0 4px"><tr>${facts.map(tile).join('')}</tr></table>` : ''}
  ${cta ? `<div style="margin-top:28px"><a href="${esc(cta.url)}" style="display:inline-block;background-color:#3B6BF5;background:linear-gradient(135deg,#3B6BF5,#2B4FCE);color:#fff;padding:14px 28px;border-radius:9999px;text-decoration:none;font-weight:600;font-size:15px">${esc(cta.label)}</a></div>` : ''}
  <div style="border-top:1px solid #e5e5e5;margin-top:32px;padding-top:16px;font-size:11px;color:#999">${foot}</div>
</div></div></body></html>`;
}
const POWERED = (sender) => `<p>PricePoint &mdash; powered by RealStack${sender ? ` &middot; ${esc(sender.company)} NMLS #${esc(sender.companyNmls)} &middot; Chris Granger NMLS #${esc(sender.nmls)}${sender.address ? `<br>${esc(sender.address)}` : ''}` : ''}</p>`;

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
  const who = { lo: 'Loan officer', borrower: 'Borrower', visitor: 'Visitor' }[audience] || 'Someone';
  return resendSend({
    to: alertAddress(),
    reply_to: email,
    subject: `PricePoint city request: ${place}`,
    html: card({
      title: `${place} was requested`,
      body: `<p style="margin:0 0 12px"><a href="mailto:${esc(email)}" style="color:#3B6BF5;font-weight:600">${esc(email)}</a> asked for the map of homes for sale there. Reply to this email to write to them.</p>
<p style="margin:0">They were told a city usually opens in 24 to 48 hours. Once ${esc(city || 'the city')} is added to PricePoint, they are emailed the next morning without anyone sending it.</p>`,
      facts: [['City', place], ['ZIP', zip || 'Not given'], ['Asked by', who]],
      cta: stored ? { url: 'https://ops.realstack.app/#cityrequests', label: 'Open City Requests' } : null,
      foot: `${stored ? '' : '<p style="color:#C2410C">This request could not be stored (migrations/030_pp_city_requests.sql has not been run), so this email is the only record and they will not be emailed automatically.</p>'}<p>Sent to you because a city was requested in Mortgage Blueprint.</p>${POWERED(null)}`,
    }),
  });
}

function openEmailHtml(r, marketName, sender) {
  return card({
    title: `${marketName} is open`,
    body: `<p style="margin:0">You asked for the map of homes for sale in ${esc(r.city || marketName)}. It is ready: open Mortgage Blueprint, press Map beside the address, and pick a home to see its payment.</p>`,
    cta: { url: 'https://blueprint.realstack.app/', label: 'Open Mortgage Blueprint' },
    foot: `<p>You're receiving this once because you asked us to open this city. <a href="${esc(unsubUrl(r.id))}" style="color:#999">Unsubscribe</a></p>${POWERED(sender)}`,
  });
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
