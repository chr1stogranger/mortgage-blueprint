// ─── Links and videos in the emails we send (Chris 2026-12-11) ──────────────
// "Any time that we send emails, we should have the ability to link it": every
// email window in Ops and Blueprint has a Link and a Video button. This file is
// the pure half and is THE SAME FILE in both apps (Ops src/utils/emailLinks.js,
// Blueprint src/lib/emailLinks.js): change one, copy it to the other.
//
// In a plain-text message box a link is written [words](https://…) and a video
// is the same thing with "video:" in front, on a line of its own:
//   [video: Here's a run-through](https://www.loom.com/share/…)
// The email draws the first as a link and the second as a card with a play
// button. Editors that hold real HTML insert the same card directly.
//
// The card has no picture on purpose: mail apps block images until asked, and a
// thumbnail would have to be fetched from the video's host. It is a table with
// its colors on `bgcolor`, so Outlook and the Gmail API keep it. Fonts are set
// on the <a> only: Ops reads the first font on a block tag as the email's font.

export const VIDEO_TITLE = "Here's a run-through of what this looks like";
const INK = "#111827";
const LINK = "#2B4FCE";
const BLUE = "#3B6BF5";
const SANS = "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const escHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));

/**
 * An address someone typed or pasted, made safe to link: https:// is added (or
 * replaces http://) and characters that would end the link early are encoded.
 * "" when it is not a web address. `rich` also allows mailto:, tel: and a CRM
 * merge field such as {{link.schedule}}.
 */
export function cleanUrl(raw, { rich = false } = {}) {
  const s = String(raw ?? "").trim().replace(/^<|>$/g, "");
  if (!s) return "";
  if (rich && /^\{\{[^{}<>"]+\}\}$/.test(s)) return s;
  if (rich && /^(mailto:[^\s<>"]+@[^\s<>"]+|tel:[+\d().-]+)$/i.test(s)) return s;
  if (/\s/.test(s)) return "";
  const rest = s.replace(/^https?:\/\//i, "");
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(rest)) return ""; // javascript:, data:, ftp: …
  let u;
  try { u = new URL(`https://${rest}`); } catch { return ""; }
  if (!/^[^.\s]+(\.[^.\s]+)+$/.test(u.hostname) || u.username || u.password) return "";
  return u.href.replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/"/g, "%22").replace(/'/g, "%27");
}

/** "loom.com" for the card's second line; "" for a merge field. */
export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

/** The video card. `title` is plain text (escaped here); `url` from cleanUrl. */
export function videoCard({ url, title = "", font = SANS } = {}) {
  const href = escHtml(url);
  const host = hostOf(url);
  const a = (style, inner) => `<a href="${href}" target="_blank" style="font-family:${font};text-decoration:none;${style}">${inner}</a>`;
  return `<table data-rs-video="1" role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 12px;max-width:460px;border-collapse:separate;">`
    + `<tr><td bgcolor="#F1F5FF" style="background-color:#F1F5FF;border:1px solid #D5DFFB;border-radius:14px;padding:12px 18px 12px 12px;">`
    + `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr>`
    // The button is a table of its own, so a title on two lines never stretches the circle.
    + `<td width="44" valign="middle" style="width:44px;">`
    + `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr>`
    + `<td width="44" height="44" align="center" valign="middle" bgcolor="${BLUE}" style="width:44px;height:44px;min-width:44px;background-color:${BLUE};border-radius:22px;">`
    + `${a("display:block;width:44px;font-size:17px;line-height:44px;color:#ffffff;text-align:center;", "&#9654;&#65038;")}</td></tr></table></td>`
    + `<td valign="middle" style="padding-left:14px;">`
    + `${a(`display:block;font-size:15px;font-weight:600;line-height:1.35;color:${INK};`, escHtml(String(title).trim() || VIDEO_TITLE))}`
    + `${a(`display:block;font-size:13px;line-height:1.5;color:${LINK};`, `Watch the video${host ? ` on ${escHtml(host)}` : ""}`)}</td>`
    + `</tr></table></td></tr></table>`;
}

// ── Plain-text messages ─────────────────────────────────────────────────────
// Only https links. The same patterns work before and after HTML escaping.
const LINK_RE = /\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g;
const VIDEO_LINE_RE = /^\s*\[video:\s*([^\]\n]*)\]\((https:\/\/[^\s)]+)\)\s*$/i;
const bare = (words) => words.replace(/^video:\s*/i, "");
const anchor = (url, words) => `<a href="${url}" target="_blank" style="color:${LINK};text-decoration:underline;">${words}</a>`;
const unesc = (s) => String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/** Escaped text with no [words](…) links in it: a bare https address becomes a link too. */
function linkBare(escaped) {
  return escaped.replace(/https:\/\/[^\s<]+/g, (m) => {
    // Stop at an escaped quote or bracket, and leave the sentence's own punctuation out.
    const url = m.split(/&(?:quot|lt|gt|#39);/)[0].replace(/[.,;:!?)\]]+$/, "");
    return url.length > "https://".length ? anchor(url, url) + m.slice(url.length) : m;
  });
}

/** One escaped message line with its [words](https://…) links drawn as anchors. */
export function linkify(escapedLine) {
  const s = String(escapedLine);
  let out = "";
  let at = 0;
  for (const m of s.matchAll(LINK_RE)) {
    out += linkBare(s.slice(at, m.index)) + anchor(m[2], bare(m[1]) || m[2]);
    at = m.index + m[0].length;
  }
  return out + linkBare(s.slice(at));
}

/** One escaped message line: a video on its own line is the card, anything else linkify. */
export function messageLineHtml(escapedLine, { font } = {}) {
  const v = VIDEO_LINE_RE.exec(String(escapedLine));
  if (!v) return linkify(escapedLine);
  return videoCard({ title: unesc(v[1]), url: unesc(v[2]), ...(font ? { font } : {}) });
}

/** Plain text (a mailto: can't carry HTML): [words](url) reads "words (url)", a video "words: url". */
export function unlinkify(text) {
  return String(text).split("\n").map((ln) => {
    const v = VIDEO_LINE_RE.exec(ln);
    if (v) return `${v[1].trim() || VIDEO_TITLE}: ${v[2]}`;
    return ln.replace(LINK_RE, (_, words, url) => `${bare(words)} (${url})`);
  }).join("\n");
}

/**
 * Swap a client's first name for {first} in a wording being saved as the
 * default, leaving web addresses alone (a name inside one would break it).
 */
export function nameToToken(text, firstName = "") {
  const name = String(firstName || "").trim();
  if (!name) return String(text);
  const re = new RegExp(`https:\\/\\/[^\\s)]+|\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
  return String(text).replace(re, (m) => (m.startsWith("https://") ? m : "{first}"));
}

// ── Editing a message box ───────────────────────────────────────────────────

/** The link or video the caret (or selection) is in: { start, end, words, url, video } or null. */
export function linkAt(text, start, end = start) {
  for (const m of String(text).matchAll(LINK_RE)) {
    const s = m.index;
    const e = s + m[0].length;
    if (start >= s && end <= e && (start < e || start !== end)) return { start: s, end: e, words: bare(m[1]), url: m[2], video: /^video:/i.test(m[1]) };
  }
  return null;
}

const label = (s) => String(s).replace(/[[\]]/g, "").replace(/\s+/g, " ").trim();

/** Put a link over [start, end). → { text, caret } */
export function putLink(text, start, end, words, url) {
  const t = String(text);
  const link = `[${label(words) || hostOf(url)}](${url})`;
  return { text: t.slice(0, start) + link + t.slice(end), caret: start + link.length };
}

/** Put a video on its own line under the caret's line, with a blank line either side. → { text, caret } */
export function putVideo(text, at, title, url) {
  const t = String(text);
  const eol = t.indexOf("\n", at);
  const cut = eol < 0 ? t.length : eol;
  const before = t.slice(0, cut).replace(/\s+$/, "");
  const after = t.slice(cut).replace(/^\s+/, "");
  const head = `${before}${before ? "\n\n" : ""}[video: ${label(title) || VIDEO_TITLE}](${url})`;
  return { text: `${head}${after ? `\n\n${after}` : ""}`, caret: head.length };
}

/** Where a video goes when nobody has clicked in the message: after the greeting and first paragraph. */
export function openingEnd(text) {
  const lines = String(text).split("\n");
  let at = 0;
  let paragraphs = 0;
  for (let i = 0; i < lines.length; i++) {
    const end = at + lines[i].length;
    if (lines[i].trim() && !(lines[i + 1] || "").trim()) {
      paragraphs += 1;
      if (paragraphs === 2 || i === lines.length - 1) return end;
    }
    at = end + 1;
  }
  return String(text).length;
}

/** Take a link back to its words, or a video out of the message. → { text, caret } */
export function dropLink(text, hit) {
  const t = String(text);
  if (!hit.video) return { text: t.slice(0, hit.start) + hit.words + t.slice(hit.end), caret: hit.start + hit.words.length };
  const before = t.slice(0, hit.start).replace(/\s+$/, "");
  const after = t.slice(hit.end).replace(/^\s+/, "");
  return { text: before + (before && after ? "\n\n" : "") + after, caret: before.length };
}
