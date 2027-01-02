// src/lib/blueprintEmail.js
//
// The one email that hands a client their live Blueprint (2026-12-01). Used by
// Share → Email, the Share popup's Email Link and the Arive import, so the
// client gets the same message whichever door the loan officer used.
//
// Design rules (Chris 2026-12-01):
//  · Light, not dark: navy bar, white body, one Grange-blue pill button.
//    Dark cards get inverted or mangled by mail apps' own dark modes.
//  · Light on design. It goes from the LO's own mailbox to one person; a heavy
//    marketing layout pushes it to Promotions. Reads fine with images blocked
//    (there are none of ours — the wordmark is type).
//  · No loan numbers. The Blueprint is live, so a payment or rate in the email
//    is stale the moment either side edits.
//  · The default wording has to be true whether or not the file has been
//    updated with the client's real numbers yet — never claim it is final.
//  · One signature: the LO's Ops (Signature Studio) signature when there is
//    one, otherwise name / company / NMLS lines. Never both.
//
// The card is 600px wide with 20px beside the signature: Signature Studio
// signatures run to about 510px, and a table that is too narrow for one
// stretches. (EMAIL_CARD_WIDTH is what the in-app preview scales from.)
//
// Mail-client notes: tables + inline styles only; the button is a table cell
// with a background colour so it survives clients that drop CSS on links
// (Outlook on Windows squares the corners, nothing else changes). Body copy is
// in <div>s, not <p>s: Ops restyles every bare <p> on send (styleBodyText).

// Links and videos in the message: lib/emailLinks.js (the same file as Ops').
import { fmtPhone } from "./phone.js";
import { linkify, messageLineHtml, nameToToken, unlinkify } from "./emailLinks.js";
export { linkify, unlinkify };

export const BLUEPRINT_EMAIL_BUTTON = "Open your Blueprint";
export const EMAIL_CARD_WIDTH = 600;

const SANS = "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const LABEL = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";
const NAVY = "#0B2545";
const BLUE = "#3B6BF5";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));

// **words** in the message are bold (and plain words in a plain-text copy).
const BOLD_RE = /\*\*(?=\S)([^*\n]*[^*\s])\*\*/g;
const boldHtml = (html) => html.replace(BOLD_RE, `<strong style="font-weight:700;color:${NAVY};">$1</strong>`);
const unbold = (text) => text.replace(BOLD_RE, "$1");

const isHtml = (s) => /<[a-z][\s\S]*>/i.test(String(s || ""));

/** First name for the greeting. The app stores "First Last". */
export function firstNameOf(name) {
  return String(name || "").split(",")[0].trim().split(/\s+/)[0] || "";
}

export function defaultBlueprintSubject({ firstName = "", isRefi = false } = {}) {
  const what = `${isRefi ? "Refinance" : "Purchase"} Blueprint`;
  return firstName ? `${firstName}, your ${what} is ready` : `Your ${what} is ready`;
}

/** True before and after the file is updated with the client's real numbers. */
export function defaultBlueprintMessage({ firstName = "" } = {}) {
  return [
    firstName ? `Hi ${firstName},` : "Hi there,",
    "",
    "Here's your Mortgage Blueprint. It's a live file we both work in, so open it any time and try different prices, down payments and rates.",
    "",
    "I update it as your application and documents come in, so it always shows where things stand.",
    "",
    "Questions as you go through it? Reply here or call me.",
  ].join("\n");
}

// ── Past clients: "your spreadsheet is now an app" (Chris 2026-12-07) ───────
// Clients who were given a Google Sheets Blueprint get the app with this
// wording. The loan officer reviews the Blueprint first, so "I've moved your
// numbers into it" is true by the time it goes. The sheet stays theirs to use.
export function pastClientSubject({ firstName = "" } = {}) {
  return firstName ? `${firstName}, your Blueprint got an upgrade` : "Your Blueprint got an upgrade";
}

export function pastClientMessage({ firstName = "" } = {}) {
  return [
    firstName ? `Hi ${firstName},` : "Hi there,",
    "",
    "**Remember the Blueprint spreadsheet I built for you?** I've been turning it into a real app, and I've moved your numbers into it.",
    "",
    "**Same idea, a lot easier to use**",
    "Try a different price, down payment or a refinance in a few taps. It follows today's rates.",
    "",
    "**Want to talk something through?**",
    "We both see the same file, so we're looking at the same page.",
    "",
    "**Use it anywhere**",
    `It works on the web, on any computer or phone, and there's an iPhone app too (get [Mortgage Blueprint on the App Store](${APP_STORE_URL})).`,
    "",
    "**Your Google Sheet isn't going anywhere**",
    "If you like it, keep using it.",
    "",
    "**Anything changed on your end?**",
    "A move, a refinance question or a friend who's buying? Just reply here.",
    "",
    "I'm really excited about this one and I hope you are too. Take a look and tell me what you think.",
  ].join("\n");
}

// ── Next steps: the first email to a new client (Chris 2026-12-07) ──────────
// A condensed version of Chris's "next steps" email: what the Blueprint is,
// then application → Blueprint → call. Two links, written [text](https://…)
// in the message and drawn as links by the email (`linkify`): the App Store
// listing and the loan officer's own application (bp_lo_info.applyUrl). No
// application link on file: the words stay, unlinked. True before and after
// the real numbers are in ("If they're not in yet").
export const APP_STORE_URL = "https://apps.apple.com/us/app/mortgage-blueprint/id6773117288";

export function nextStepsSubject({ firstName = "" } = {}) {
  return firstName ? `${firstName}, next steps and your Mortgage Blueprint` : "Next steps and your Mortgage Blueprint";
}

export function nextStepsMessage({ firstName = "", applyUrl = "" } = {}) {
  const url = String(applyUrl || "").trim();
  const app = /^https:\/\/\S+$/i.test(url)
    ? `[Complete the online loan application](${url})`
    : "Complete the online loan application";
  return [
    firstName ? `Hi ${firstName},` : "Hi there,",
    "",
    "**It's nice to meet you!** Here's your Mortgage Blueprint, an app I built so you can plan, stress-test and fully understand your mortgage options.",
    "",
    "**Use it anywhere**",
    `It works on your computer or your phone (get [Mortgage Blueprint on the App Store](${APP_STORE_URL})). We'll use it together to run scenarios so there are no surprises along the way.`,
    "",
    "Here's how the next steps go:",
    "",
    "**1. Your part: the application**",
    `${app}. When you submit it, you'll get a secure document portal with a checklist for your situation.`,
    "",
    "**2. My part: your real numbers**",
    "Once your application and documents are in, I update your Blueprint. If they're not in yet, the numbers you see are placeholders, so feel free to play with it.",
    "",
    "**3. Our call: we walk through it together**",
    "Plan on about 60 minutes (90 for first-time homebuyers). It usually answers about 95% of questions up front.",
    "",
    "**Questions in the meantime?**",
    "Reply here or call me.",
  ].join("\n");
}

// ── Pre-approved and house hunting (Chris 2026-12-17) ──────────────────────
// The same "your spreadsheet is now an app" news as the past-client email,
// for someone who is pre-approved and looking at homes right now: what the
// app does for a home search, and call before writing an offer. The loan
// officer reviews the Blueprint first, so "your numbers are already in it"
// is true by the time it goes. No loan numbers.
//
// Through January it opens as "New Year, New Look" (Chris 2026-12-31: the same
// news, so not a wording of its own), then goes back to the usual by itself.
export function isNewYearSeason(now = new Date()) {
  return now.getMonth() === 0 || (now.getMonth() === 11 && now.getDate() === 31);
}

export function preApprovedSubject({ firstName = "", now } = {}) {
  if (isNewYearSeason(now)) return "New Year, New Look: your Blueprint is now an app";
  return firstName ? `${firstName}, your Blueprint is now an app for your home search` : "Your Blueprint is now an app for your home search";
}

// Short pieces, each under a bold line (Chris 2027-01-01: "not a big blurb of
// sentences"). Keep it scannable: a new point gets its own bold line.
export function preApprovedMessage({ firstName = "", now } = {}) {
  return [
    firstName ? `Hi ${firstName},` : "Hi there,",
    "",
    isNewYearSeason(now)
      ? "**New year, new look!** The Blueprint spreadsheet I built for you is now a real app, and your pre-approval numbers are already in it."
      : "I have something new for your home search. **The Blueprint spreadsheet I built for you is now a real app**, and your pre-approval numbers are already in it.",
    "",
    "**Take it to an open house**",
    "Type in the price of any home and you'll see your monthly payment and cash to close in a few taps. It follows today's rates.",
    "",
    "**Found a home you like?**",
    "Send me the address and I'll dial in the numbers. We both see the same file.",
    "",
    "**Ready to write an offer?**",
    "Call me first so we can get your numbers and your pre-approval letter ready.",
    "",
    "**Use it anywhere**",
    `It works on the web, on any computer or phone, and there's an iPhone app too (get [Mortgage Blueprint on the App Store](${APP_STORE_URL})).`,
    "",
    "**Your Google Sheet isn't going anywhere**",
    "If you like it, keep using it.",
    "",
    "I'm really excited about this one and I hope you are too. Take a look and tell me what you think.",
  ].join("\n");
}

/** The line under the button: a New Year wish in season, else nothing. */
export function preApprovedClosing({ now = new Date() } = {}) {
  if (!isNewYearSeason(now)) return "";
  return `Happy New Year! Here's to a great ${now.getFullYear() + (now.getMonth() === 11 ? 1 : 0)}.`;
}

/** The wordings the composer offers. */
export const EMAIL_WORDINGS = [
  { key: "new", label: "New client" },
  { key: "past", label: "Past client" },
  { key: "preapp", label: "Pre-approved" },
  { key: "next", label: "Next steps" },
];

/** Subject, built-in message and (Pre-approved over New Year) the line under the button. */
export function wordingDefaults(kind, { firstName = "", isRefi = false, applyUrl = "", now } = {}) {
  if (kind === "past") return { subject: pastClientSubject({ firstName }), message: pastClientMessage({ firstName }) };
  if (kind === "preapp") return { subject: preApprovedSubject({ firstName, now }), message: preApprovedMessage({ firstName, now }), closing: preApprovedClosing({ now }) };
  if (kind === "next") return { subject: nextStepsSubject({ firstName }), message: nextStepsMessage({ firstName, applyUrl }) };
  return { subject: defaultBlueprintSubject({ firstName, isRefi }), message: defaultBlueprintMessage({ firstName }) };
}

/** The sign-in line. One address is named; with several, each uses their own. */
export function signInLine(signInEmails = []) {
  const list = (signInEmails || []).filter(Boolean);
  return list.length === 1
    ? `Sign in with ${list[0]}. It only opens for the people it's shared with.`
    : "Sign in with the email address this was sent to. It only opens for the people it's shared with.";
}

/** Name / company / NMLS sign-off for LOs with no Ops signature (and mailto). */
export function signerLines(loInfo = {}) {
  return [
    [loInfo.loanOfficer || "Your loan officer", loInfo.loNmls ? `NMLS #${loInfo.loNmls}` : ""].filter(Boolean).join(", "),
    [loInfo.companyName, loInfo.companyNmls ? `NMLS #${loInfo.companyNmls}` : ""].filter(Boolean).join(", "),
    [fmtPhone(loInfo.loPhone), loInfo.loEmail].filter(Boolean).join(" · "),
  ].filter(Boolean);
}

const httpsUrl = (url) => {
  const u = String(url || "").trim();
  if (/^https:\/\//i.test(u)) return u;
  return `https://${u.replace(/^[a-z]+:\/\//i, "")}`;
};

/**
 * @param {object} o
 * @param {string} o.message        the LO's words (plain text; escaped here)
 * @param {string} o.buttonLabel    the pill's label
 * @param {string} o.closing        one line under the button (plain text); "" = none
 * @param {string} o.shareUrl       the sign-in page
 * @param {string[]} o.signInEmails who it is going to (names the sign-in email)
 * @param {string} o.signature      Ops signature (HTML) or a plain-text one; "" = signer lines
 * @param {object} o.loInfo         { loanOfficer, loNmls, companyName, companyNmls, loPhone, loEmail }
 */
export function buildBlueprintEmailHtml({ message = "", buttonLabel, closing = "", shareUrl, signInEmails = [], signature = "", loInfo = {} } = {}) {
  const href = esc(httpsUrl(shareUrl));
  const shown = esc(httpsUrl(shareUrl).replace(/^https:\/\//i, "").replace(/[/?].*$/, ""));
  const label = esc(String(buttonLabel || "").trim() || BLUEPRINT_EMAIL_BUTTON);
  const closeText = String(closing || "").trim();
  // A narrow phone breaks the line between sentences, never before its last word.
  const closeHtml = closeText.split(/(?<=[.!?])\s+/).map((t) => `<span style="display:inline-block;">${esc(t)}</span>`).join(" ");
  const msgHtml = esc(String(message).replace(/\s+$/, "")).split("\n")
    .map((ln) => (ln.trim() === "" ? '<div style="height:12px;line-height:12px;font-size:12px;">&nbsp;</div>' : `<div>${boldHtml(messageLineHtml(ln))}</div>`))
    .join("");
  const sigHtml = isHtml(signature)
    ? signature
    : `<div style="font-family:${SANS};font-size:13px;line-height:1.6;color:#4B5563;">${
      (String(signature || "").trim() ? String(signature).trim().split("\n") : signerLines(loInfo))
        .map((ln, i) => (i === 0 ? `<div style="font-weight:600;color:#111827;">${esc(ln)}</div>` : `<div>${esc(ln)}</div>`)).join("")
    }</div>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0;padding:0;font-family:${SANS};">
<tr><td align="left" style="padding:4px 0 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #DDE2EA;border-radius:14px;overflow:hidden;">
<tr><td bgcolor="${NAVY}" style="background:${NAVY};padding:18px 28px 16px;">
<div style="font-family:${SANS};font-size:19px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;line-height:1.2;">Mortgage Blueprint</div>
<div style="font-family:${LABEL};font-size:10px;font-weight:600;letter-spacing:0.15em;text-transform:uppercase;color:#9FB3D1;line-height:1.4;padding-top:3px;">Powered by RealStack</div>
</td></tr>
<tr><td style="padding:26px 28px 4px;">
<div style="font-family:${SANS};font-size:15px;line-height:1.6;color:#1F2937;">${msgHtml}</div>
</td></tr>
<tr><td align="center" style="padding:20px 28px 10px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr>
<td align="center" bgcolor="${BLUE}" style="background:${BLUE};border-radius:9999px;">
<a href="${href}" target="_blank" style="display:inline-block;padding:14px 36px;font-family:${SANS};font-size:16px;font-weight:600;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:9999px;">${label}</a>
</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:4px 28px 22px;">
<div style="font-family:${SANS};font-size:12.5px;line-height:1.55;color:#6B7280;">${esc(signInLine(signInEmails))}</div>
</td></tr>${closeText ? `
<tr><td align="center" style="padding:0 12px 24px;">
<div style="font-family:${SANS};font-size:15px;font-weight:700;line-height:1.4;color:${NAVY};">${closeHtml}</div>
</td></tr>` : ""}
<tr><td style="padding:0 20px;"><div style="height:1px;line-height:1px;font-size:1px;background:#E5E8EE;">&nbsp;</div></td></tr>
<tr><td style="padding:18px 20px 22px;">${sigHtml}</td></tr>
<tr><td align="center" bgcolor="#F6F8FB" style="background:#F6F8FB;padding:12px 28px;">
<div style="font-family:${SANS};font-size:11.5px;line-height:1.5;color:#6B7280;">Button not working? Go to <a href="${href}" target="_blank" style="color:#2B4FCE;text-decoration:underline;">${shown}</a> and sign in.</div>
</td></tr>
</table>
</td></tr>
</table>`;
}

/** Plain-text twin for the mail-app fallback (a mailto: can't carry HTML). */
export function buildBlueprintEmailText({ message = "", buttonLabel, closing = "", shareUrl, signInEmails = [], loInfo = {} } = {}) {
  const label = String(buttonLabel || "").trim() || BLUEPRINT_EMAIL_BUTTON;
  return [
    unbold(unlinkify(String(message).replace(/\s+$/, ""))),
    "",
    `${label}: ${httpsUrl(shareUrl)}`,
    "",
    signInLine(signInEmails),
    "",
    ...(String(closing || "").trim() ? [String(closing).trim(), ""] : []),
    signerLines(loInfo).join("\n"),
  ].join("\n");
}

export function buildBlueprintMailto({ to = [], subject, cc = [], bcc, ...rest } = {}) {
  const list = (Array.isArray(to) ? to : [to]).filter(Boolean);
  const body = buildBlueprintEmailText({ signInEmails: list, ...rest });
  const ccList = (Array.isArray(cc) ? cc : [cc]).filter(Boolean);
  const ccParam = ccList.length ? `&cc=${ccList.map(encodeURIComponent).join(",")}` : "";
  const bccParam = bcc ? `&bcc=${encodeURIComponent(bcc)}` : "";
  return `mailto:${list.map(encodeURIComponent).join(",")}?subject=${encodeURIComponent(subject || "")}&body=${encodeURIComponent(body)}${ccParam}${bccParam}`;
}

// ── The LO's own default wording (this device) ──────────────────────────────
// Saved with the client's first name swapped for {first}, so one template
// serves every client.
const TPL_KEY = "bp_share_email_tpl";
// Each wording keeps its own saved default. "new" has the plain key (it came first).
const tplKey = (kind = "new") => (kind === "new" ? TPL_KEY : `${TPL_KEY}_${kind}`);

export function loadEmailTemplate(kind = "new") {
  try {
    const t = JSON.parse(localStorage.getItem(tplKey(kind)) || "null");
    return t && typeof t.message === "string" && t.message.trim() ? t : null;
  } catch { return null; }
}

export function saveEmailTemplate({ message, buttonLabel, firstName = "", kind = "new" }) {
  const tpl = { message: nameToToken(message, firstName), buttonLabel: String(buttonLabel || "").trim() };
  try { localStorage.setItem(tplKey(kind), JSON.stringify(tpl)); } catch { /* private mode */ }
  return tpl;
}

export function clearEmailTemplate(kind = "new") {
  try { localStorage.removeItem(tplKey(kind)); } catch { /* private mode */ }
}

export function fillEmailTemplate(tpl, { firstName = "" } = {}) {
  return {
    message: String(tpl?.message || "").replace(/\{first\}/g, firstName || "there"),
    buttonLabel: String(tpl?.buttonLabel || "").trim() || BLUEPRINT_EMAIL_BUTTON,
  };
}
