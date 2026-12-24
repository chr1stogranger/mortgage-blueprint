// src/lib/refiEmail.js
//
// The email that carries a refinance savings summary (Chris 2026-12-03), and
// from the Share tab a purchase fees worksheet in the same shell. Sent
// from Review & send, the last refinance step, with the Refi Summary PDF
// attached. Same shell as the live-Blueprint email (lib/blueprintEmail.js):
// navy bar, white body, the loan officer's Ops signature, tables and inline
// styles only. What it adds is a panel of headline figures, so the answer is
// in the email before the PDF is opened.
//
// Unlike the live-Blueprint email, this one carries numbers: it travels with a
// PDF that is a snapshot of the same moment, so the two cannot disagree.
import { signerLines } from "./blueprintEmail.js";
import { messageLineHtml, nameToToken, unlinkify } from "./emailLinks.js";

const SANS = "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const LABEL = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";
const NAVY = "#0B2545";
const GREEN = "#0E8A5F";
const INK = "#111827";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));
const isHtml = (s) => /<[a-z][\s\S]*>/i.test(String(s || ""));
const money = (v) => "$" + Math.round(Math.abs(Number(v) || 0)).toLocaleString("en-US");

export function defaultRefiSubject({ firstName = "" } = {}) {
  return firstName ? `${firstName}, your refinance savings summary` : "Your refinance savings summary";
}

/** Chris's working wording (doc 7.23): what is attached, next steps, timeline. */
export function defaultRefiMessage({ firstName = "" } = {}) {
  return [
    firstName ? `Hi ${firstName},` : "Hi there,",
    "",
    "Attached is your refinance savings summary: the full picture on one page.",
    "",
    "Next steps:",
    "1. Ask any questions.",
    "2. Confirm you'd like to move forward. If the rates are still available, we'll lock it in and get rolling.",
    "",
    "Once we lock, expect to close within 25 to 30 days. Please respond to any requests ASAP so we don't lose the deal.",
    "",
    "Take a look at the numbers and let me know if you want me to lock it in.",
  ].join("\n");
}

/**
 * A refinance the software built off the closed loan at a rate nobody has
 * quoted (calc has no such rate today): what it would look like, never an offer.
 */
export function illustrationSubject({ firstName = "", rate } = {}) {
  const what = `what a refinance at ${Number(rate) || 0}% would look like`;
  return firstName ? `${firstName}, ${what}` : `${what[0].toUpperCase()}${what.slice(1)}`;
}
export function illustrationMessage({ firstName = "", rate } = {}) {
  const at = `${Number(rate) || 0}%`;
  return [
    firstName ? `Hi ${firstName},` : "Hi there,",
    "",
    `Attached is what a refinance would look like if rates reach ${at}. That is not today's rate and it is not an offer. It shows where the numbers would start to work for you.`,
    "",
    "What happens next:",
    "1. I keep an eye on rates for you.",
    `2. If they get near ${at}, I run your loan again at the real rate that day and we look at it together.`,
    "",
    "Nothing to do for now. Reply with any questions.",
  ].join("\n");
}

export function defaultPurchaseSubject({ firstName = "" } = {}) {
  return firstName ? `${firstName}, your purchase fees worksheet` : "Your purchase fees worksheet";
}

export function defaultPurchaseMessage({ firstName = "" } = {}) {
  return [
    firstName ? `Hi ${firstName},` : "Hi there,",
    "",
    "Attached is your fees worksheet: the payment, the closing costs and the cash to close for this scenario on one page.",
    "",
    "Look it over and reply with any questions. Happy to walk through it together.",
  ].join("\n");
}

// The comparison PDF (lib/comparePdf.js): the options side by side.
export function defaultCompareSubject({ firstName = "" } = {}) {
  return firstName ? `${firstName}, your loan options side by side` : "Your loan options side by side";
}

export function defaultCompareMessage({ firstName = "" } = {}) {
  return [
    firstName ? `Hi ${firstName},` : "Hi there,",
    "",
    "Attached are your options side by side: the payment, the cash to close and the cost over the first five years for each one, with the lowest in each marked in green.",
    "",
    "Have a look and tell me which one feels right, or what you'd change. Happy to walk through it together.",
  ].join("\n");
}

/** A purchase's headline figures, the same shape as refiEmailFigures. */
export function purchaseEmailFigures({ calc = {}, rate, term, loanType, salesPrice } = {}) {
  const out = [];
  const pay = Number(calc.housingPayment) || 0;
  if (!(Number(salesPrice) > 0) || pay <= 0) return out;
  out.push({ label: "Monthly payment", value: `${money(pay)}/mo`, sub: "Principal, interest, taxes, insurance and any mortgage insurance or HOA" });
  const cash = Number(calc.cashToClose) || 0;
  if (cash > 0) out.push({ label: "Cash to close", value: money(cash), sub: "Down payment, closing costs and prepaids" });
  const r = Number(rate) || 0;
  if (r > 0) out.push({ label: "Rate", value: `${r.toFixed(3)}%`, sub: [term ? `${term}-year` : "", loanType || ""].filter(Boolean).join(" · ") });
  const loan = Number(calc.loan) || 0;
  if (loan > 0) out.push({ label: "Loan amount", value: money(loan), sub: `On a ${money(salesPrice)} purchase` });
  return out;
}

/**
 * The headline figures, from the engine's own numbers. Each is
 * { label, value, sub?, tone? } with tone "good" for money the client keeps.
 * Nothing is shown until the current loan is entered.
 */
export function refiEmailFigures({ calc = {}, rate, term, loanType, currentRate, breakeven = true, illustration = false } = {}) {
  const out = [];
  const known = [calc.refiTest1Pass, calc.refiTest2Pass, calc.refiTest3Pass].some((t) => t === true || t === false);
  if (!known) return out;
  const sv = Number(calc.refiPiMiSavings) || 0;
  if (Math.abs(sv) >= 0.5) {
    out.push({
      label: sv > 0 ? "Monthly savings" : "Monthly increase",
      value: `${money(sv)}/mo`,
      sub: "Principal, interest and mortgage insurance",
      tone: sv > 0 ? "good" : undefined,
    });
  }
  const r = Number(rate) || 0;
  if (r > 0) {
    const was = Number(currentRate) || 0;
    out.push({
      label: illustration ? "Rate shown" : "New rate",
      value: `${r.toFixed(3)}%`,
      sub: [illustration ? "An illustration, not today's rate" : "", was > 0 && Math.abs(was - r) >= 0.001 ? `Current loan ${was.toFixed(3)}%` : "", term ? `${term}-year` : "", loanType || ""].filter(Boolean).join(" · "),
    });
  }
  const be = Number(calc.refiBreakevenMonths) || 0;
  // breakeven: false is the loan officer's switch on the send composer.
  if (breakeven !== false && be > 0) out.push({ label: "Breakeven", value: `${be} month${be === 1 ? "" : "s"}`, sub: "Until the savings cover the cost" });
  // Two different figures (Chris 2026-12-09/10). The closing box is the
  // closing table only (refiEstCashOut, the PDF's Cash to Close Summary):
  // "Cash to close" when they bring money, "Cash back" when they get it. Net
  // cash in hand (refiNetCashInHand) is its own box, after the dust settles:
  // the closing figure plus the skipped payments and the escrow refund. The
  // email once put the net figure in the closing box, under either label.
  const net = Number(calc.refiNetCashInHand) || 0;
  const est = calc.refiEstCashOut == null ? net : Number(calc.refiEstCashOut) || 0;
  if (est < -0.5) out.push({ label: "Cash to close", value: money(est), sub: "Due at signing" });
  else if (est > 0.5) out.push({ label: "Cash back", value: money(est), sub: "At closing", tone: "good" });
  else if (Math.abs(net - est) >= 0.5) out.push({ label: "Cash to close", value: "$0", sub: "Nothing due at signing" });
  if (Math.abs(net - est) >= 0.5) {
    const from = [Number(calc.refiSkipPmtAmt) > 0 && "skipped payments", Number(calc.refiEscrowRefund) > 0 && "the escrow refund"].filter(Boolean);
    out.push({
      label: "Net cash in hand",
      value: `${net < -0.5 ? "\u2212" : ""}${money(net)}`,
      sub: from.length ? `After ${from.join(" and ")}` : "After closing",
      tone: net > 0.5 ? "good" : undefined,
    });
  }
  // Four boxes: with the breakeven in, net cash in hand is the one left out.
  return out.slice(0, 4);
}

/**
 * [opening, rest]: the message up to its second blank line (greeting and first
 * paragraph), and what follows. A message with fewer breaks is all opening.
 */
export function splitOpening(message) {
  const lines = String(message || "").replace(/\s+$/, "").split("\n");
  let gaps = 0;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "" && lines[i - 1].trim() !== "") {
      gaps += 1;
      if (gaps === 2) {
        const rest = lines.slice(i + 1).join("\n").replace(/^\s*\n/, "");
        return [lines.slice(0, i).join("\n"), rest];
      }
    }
  }
  return [lines.join("\n"), ""];
}

// The comparison's at-a-glance board (Chris 2026-12-22), in place of the
// boxes: one block per option, its name on a line of its own and then its
// figures across, each over a bar on its column's scale, the lowest in green.
// Tables and bgcolor only, no image (mail apps hide images) and no media
// query (Gmail drops them): the name-over-figures block is what lets the same
// markup fit a phone, where a name column would squeeze the figures.
const BAR = "#8FA8F2", TRACK = "#E1E6EE";
function boardHtml(board) {
  const n = board.heads.length, w = `${Math.floor(100 / n)}%`;
  // A phone gives each figure about 65px: seven-figure dollars get smaller type.
  const longest = Math.max(...board.rows.flatMap((r) => r.cells.map((c) => String(c.text).length)));
  const fz = longest >= 10 ? 12 : 13.5;
  // The gutter is what keeps one column's bar from reading as the start of
  // the next (Chris 2026-12-22: "the down is floating into the payment").
  const gap = 14;
  const more = board.more > 0
    ? `<tr><td colspan="${n}" style="padding:9px 6px 10px;border-top:1px solid ${TRACK};font-family:${SANS};font-size:11.5px;line-height:1.4;color:#6B7280;">${board.more} more ${board.more === 1 ? "option is" : "options are"} on the attached PDF.</td></tr>`
    : "";
  const head = `<tr>${board.heads.map((h) => `<td width="${w}" valign="bottom" style="padding:0 ${gap}px 7px 6px;font-family:${LABEL};font-size:9px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#6B7280;line-height:1.3;">${esc(h)}</td>`).join("")}</tr>`;
  const bar = (c) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:5px;"><tr>
<td width="${c.fill}%" height="4" bgcolor="${c.best ? GREEN : BAR}" style="background:${c.best ? GREEN : BAR};height:4px;line-height:4px;font-size:4px;border-radius:2px;">&nbsp;</td>${c.fill < 100 ? `
<td height="4" bgcolor="${TRACK}" style="background:${TRACK};height:4px;line-height:4px;font-size:4px;">&nbsp;</td>` : ""}
</tr></table>`;
  const rows = board.rows.map((r) => `<tr><td colspan="${n}" style="padding:11px 6px 5px;border-top:1px solid ${TRACK};">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="20" height="20" align="center" bgcolor="#E3EAFB" style="background:#E3EAFB;border-radius:6px;font-family:${SANS};font-size:11px;font-weight:700;color:#2B4FCE;line-height:20px;">${esc(r.letter)}</td>
<td style="padding-left:8px;font-family:${SANS};font-size:14px;font-weight:700;color:${INK};line-height:1.3;">${esc(r.name)}</td>
</tr></table>
</td></tr>
<tr>${r.cells.map((c) => `<td width="${w}" valign="top" style="padding:0 ${gap}px 11px 6px;">
<div style="font-family:${SANS};font-size:${fz}px;font-weight:700;letter-spacing:-0.02em;line-height:1.3;color:${c.best ? GREEN : INK};white-space:nowrap;">${esc(c.text)}${c.unit ? `<span style="font-size:10px;font-weight:500;color:#6B7280;">${esc(c.unit)}</span>` : ""}</div>
${bar(c)}
<div style="font-family:${SANS};font-size:10.5px;line-height:1.4;color:${c.best ? GREEN : "#6B7280"};${c.best ? "font-weight:600;" : ""}padding-top:3px;white-space:nowrap;">${c.note ? esc(c.note) : "&nbsp;"}</div>
</td>`).join("")}</tr>`).join("\n");
  return `<tr><td style="padding:18px 20px 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F6F8FB" style="background:#F6F8FB;border:1px solid ${TRACK};border-radius:12px;border-collapse:separate;">
<tr><td style="padding:12px 8px 2px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="table-layout:fixed;">
${head}
${rows}
${more}
</table>
</td></tr>
</table>
</td></tr>`;
}

// The way back to the live numbers (Chris 2026-12-22): one line saying the
// options are the ones in the client's Blueprint, and the same big button the
// live-Blueprint email has. Only with an https link; none, no block.
const BLUE = "#3B6BF5";
export const BLUEPRINT_LINE = "These are the options saved in your Blueprint. See the details in the attached PDF, or open your Blueprint to change any number and watch them update.";
const safeLink = (u) => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || "")) ? String(u) : "");
// Compare's down payment recap (Chris 2026-12-22), when the loan officer adds
// it: the why lines from "What if they put less down?" as a panel under the
// board (downPricing.js clientWhy; never the figures, the board has them).
// The greeting goes (the email has its own) and each "15% down" leads in bold.
export const recapLines = (text) => String(text || "").replace(/^\s*Hi [^,\n]{1,60},\s*here\b/, "Here").split("\n").map((l) => l.trim());
function recapHtml(text) {
  const ls = recapLines(text);
  if (!ls.some(Boolean)) return "";
  const row = (l) => {
    if (!l) return '<div style="height:9px;line-height:9px;font-size:9px;">&nbsp;</div>';
    const m = /^(\d+(?:\.\d+)?% down)(.*)$/.exec(l);
    return `<div style="padding:2px 0;">${m ? `<span style="font-weight:700;color:#111827;">${esc(m[1])}</span>${esc(m[2])}` : esc(l)}</div>`;
  };
  return `<tr><td style="padding:14px 20px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F6F8FB" style="background:#F6F8FB;border:1px solid #E1E6EE;border-radius:12px;border-collapse:separate;">
<tr><td style="padding:13px 16px 12px;">
<div style="font-family:${LABEL};font-size:9px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#6B7280;line-height:1.3;padding-bottom:6px;">Why the cost changes with the down payment</div>
<div style="font-family:${SANS};font-size:13px;line-height:1.55;color:#374151;">${ls.map(row).join("")}</div>
</td></tr></table>
</td></tr>`;
}
function blueprintHtml(url) {
  const href = esc(safeLink(url));
  if (!href) return "";
  return `<tr><td align="center" style="padding:16px 28px 0;">
<div style="font-family:${SANS};font-size:14px;line-height:1.55;color:#374151;">${esc(BLUEPRINT_LINE)}</div>
</td></tr>
<tr><td align="center" style="padding:14px 28px 6px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr>
<td align="center" bgcolor="${BLUE}" style="background:${BLUE};border-radius:9999px;">
<a href="${href}" target="_blank" style="display:inline-block;padding:14px 36px;font-family:${SANS};font-size:16px;font-weight:600;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:9999px;">Open your Blueprint</a>
</td></tr></table>
</td></tr>`;
}

function figuresHtml(figures) {
  if (!figures.length) return "";
  if (figures.board && figures.board.rows && figures.board.rows.length) return boardHtml(figures.board);
  const cell = (f, i, n) => {
    if (!f) return '<td width="50%" style="padding:0;">&nbsp;</td>';
    const left = i % 2 === 0;
    const lastRow = i >= n - (n % 2 === 0 ? 2 : 1);
    return `<td width="50%" valign="top" style="padding:13px 14px;${left ? "border-right:1px solid #E1E6EE;" : ""}${lastRow ? "" : "border-bottom:1px solid #E1E6EE;"}">
<div style="font-family:${LABEL};font-size:10px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#6B7280;line-height:1.4;">${esc(f.label)}</div>
<div style="font-family:${SANS};font-size:22px;font-weight:700;letter-spacing:-0.02em;line-height:1.25;color:${f.tone === "good" ? GREEN : INK};padding-top:2px;">${esc(f.value)}</div>
${f.sub ? `<div style="font-family:${SANS};font-size:12px;line-height:1.45;color:#6B7280;padding-top:2px;">${esc(f.sub)}</div>` : ""}
</td>`;
  };
  const rows = [];
  for (let i = 0; i < figures.length; i += 2) {
    rows.push(`<tr>${cell(figures[i], i, figures.length)}${cell(figures[i + 1], i + 1, figures.length)}</tr>`);
  }
  return `<tr><td style="padding:18px 28px 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F6F8FB" style="background:#F6F8FB;border:1px solid #E1E6EE;border-radius:12px;border-collapse:separate;">
${rows.join("\n")}
</table>
</td></tr>`;
}

/**
 * @param {object} o
 * @param {string} o.message         the loan officer's words (plain text; escaped here)
 * @param {object[]} o.figures       from refiEmailFigures; [] leaves the panel out
 * @param {string|string[]} o.attachmentName  the PDF's file name, or one per
 *                                  scenario when several ride along; "" leaves the line out
 * @param {boolean} o.includeFees    the closing costs page rides along
 * @param {string} o.overline        the small heading over the message
 * @param {string} o.attachmentNote  what the attachment is; "" = the refinance wording
 * @param {string} o.signature       Ops signature (HTML) or a plain-text one; "" = signer lines
 * @param {object} o.loInfo          { loanOfficer, loNmls, companyName, companyNmls, loPhone, loEmail }
 */
export function buildRefiEmailHtml({ message = "", figures = [], attachmentName = "", includeFees = false, overline = "Refinance savings summary", attachmentNote = "", signature = "", loInfo = {}, blueprintLink = "", recap = "" } = {}) {
  // The figures sit under the opening (greeting, then the first paragraph),
  // ahead of the next steps: the answer first, then what to do about it.
  const [opening, rest] = splitOpening(message);
  const lines = (text) => esc(text).split("\n")
    .map((ln) => (ln.trim() === "" ? '<div style="height:12px;line-height:12px;font-size:12px;">&nbsp;</div>' : `<div>${messageLineHtml(ln)}</div>`))
    .join("");
  const body = (text, pad) => (text
    ? `<tr><td style="padding:${pad};"><div style="font-family:${SANS};font-size:15px;line-height:1.6;color:#1F2937;">${lines(text)}</div></td></tr>`
    : "");
  const sigHtml = isHtml(signature)
    ? signature
    : `<div style="font-family:${SANS};font-size:13px;line-height:1.6;color:#4B5563;">${
      (String(signature || "").trim() ? String(signature).trim().split("\n") : signerLines(loInfo))
        .map((ln, i) => (i === 0 ? `<div style="font-weight:600;color:#111827;">${esc(ln)}</div>` : `<div>${esc(ln)}</div>`)).join("")
    }</div>`;
  const names = (Array.isArray(attachmentName) ? attachmentName : [attachmentName]).filter(Boolean);
  const what = names.length > 1
    ? (includeFees ? "A savings summary for each scenario, each with its closing costs on the page after it." : "A savings summary for each scenario, one page each.")
    : (attachmentNote || (includeFees ? "The savings summary, with your closing costs on page 2." : "The full savings summary on one page."));
  const attached = names.length
    ? `<tr><td style="padding:14px 28px 2px;">
<div style="font-family:${SANS};font-size:12.5px;line-height:1.55;color:#6B7280;"><span style="font-weight:600;color:#374151;">Attached:</span> ${names.map(esc).join(", ")}. ${esc(what)}</div>
</td></tr>`
    : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0;padding:0;font-family:${SANS};">
<tr><td align="left" style="padding:4px 0 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #DDE2EA;border-radius:14px;overflow:hidden;">
<tr><td bgcolor="${NAVY}" style="background:${NAVY};padding:18px 28px 16px;">
<div style="font-family:${SANS};font-size:19px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;line-height:1.2;">Mortgage Blueprint</div>
<div style="font-family:${LABEL};font-size:10px;font-weight:600;letter-spacing:0.15em;text-transform:uppercase;color:#9FB3D1;line-height:1.4;padding-top:3px;">Powered by RealStack</div>
</td></tr>
<tr><td style="padding:24px 28px 0;">
<div style="font-family:${LABEL};font-size:10px;font-weight:600;letter-spacing:0.15em;text-transform:uppercase;color:#2B4FCE;line-height:1.4;">${esc(overline)}</div>
</td></tr>
${body(opening, "10px 28px 0")}
${figuresHtml(figures)}
${recapHtml(recap)}
${blueprintHtml(blueprintLink)}
${body(rest, "18px 28px 0")}
${attached}
<tr><td style="padding:18px 20px 0;"><div style="height:1px;line-height:1px;font-size:1px;background:#E5E8EE;">&nbsp;</div></td></tr>
<tr><td style="padding:18px 20px 22px;">${sigHtml}</td></tr>
<tr><td align="center" bgcolor="#F6F8FB" style="background:#F6F8FB;padding:12px 28px;">
<div style="font-family:${SANS};font-size:11.5px;line-height:1.5;color:#6B7280;">An estimate from today's figures. Not a rate lock or a loan approval.</div>
</td></tr>
</table>
</td></tr>
</table>`;
}

/** Plain-text twin for the mail-app fallback (a mailto: can't carry HTML or the PDF). */
export function buildRefiEmailText({ message = "", figures = [], loInfo = {}, blueprintLink = "", recap = "" } = {}) {
  return [
    unlinkify(String(message).replace(/\s+$/, "")),
    ...(figures.length ? ["", ...figures.map((f) => `${f.label}: ${f.value}`)] : []),
    ...(String(recap).trim() ? ["", ...recapLines(recap)] : []),
    ...(safeLink(blueprintLink) ? ["", BLUEPRINT_LINE, `Open your Blueprint: ${safeLink(blueprintLink)}`] : []),
    "",
    signerLines(loInfo).join("\n"),
  ].join("\n");
}

// ── The loan officer's own default wording (this device) ────────────────────
// Saved with the client's first name swapped for {first}, like the
// live-Blueprint email's template, under its own key.
const tplKey = (kind) => (kind === "fees" ? "bp_fees_email_tpl" : kind === "compare" ? "bp_compare_email_tpl" : "bp_refi_email_tpl");

export function loadRefiTemplate(kind = "refi") {
  try {
    const t = JSON.parse(localStorage.getItem(tplKey(kind)) || "null");
    return t && typeof t.message === "string" && t.message.trim() ? t : null;
  } catch { return null; }
}

export function saveRefiTemplate({ message, firstName = "", kind = "refi" }) {
  const tpl = { message: nameToToken(message, firstName) };
  try { localStorage.setItem(tplKey(kind), JSON.stringify(tpl)); } catch { /* private mode */ }
  return tpl;
}

export function clearRefiTemplate(kind = "refi") {
  try { localStorage.removeItem(tplKey(kind)); } catch { /* private mode */ }
}

export function fillRefiTemplate(tpl, { firstName = "" } = {}) {
  return String(tpl?.message || "").replace(/\{first\}/g, firstName || "there");
}
