// src/lib/emailCc.js
//
// Who is CC'd on the emails a loan officer sends a client from Blueprint
// (Chris 2026-12-01: "make sure Gina and Peter are on the emails as default,
// and the team address too").
//
// Two sources, both on by default:
//  · the client's loan team — the Team Loan Officer, LOA and Processor on the
//    Deal Team, or the ones the Ops roster links to the signed-in LO when the
//    Team tab was never opened (same rules as lib/dealTeamFill.js);
//  · the LO's own "always CC" addresses (a shared team inbox, say), saved on
//    the device.
// The LO can switch any of them off for one send, and save that as the default.
// The sender and the people in To are never CC'd.
import { rosterLoanTeamFills, myRosterEmails } from "./dealTeamFill.js";

export const CC_DEFAULTS_KEY = "bp_email_cc_defaults";
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const low = (v) => String(v || "").trim().toLowerCase();
const LOAN_ROLES = ["lo", "team_lo", "loa", "processor"];
const ROLE_LABEL = { lo: "Loan Officer", team_lo: "Team Loan Officer", loa: "Loan Officer Assistant", processor: "Loan Processor" };

/**
 * The loan-side teammates to CC for this client.
 * @param {object[]} dealTeam   the client's deal_team rows
 * @param {object[]} roster     directory.team (Ops team_members)
 * @param {string} signedInEmail
 * @param {string[]} exclude    addresses never to CC (the sender's other emails, the To line)
 * @returns {{ email: string, name: string, role: string, label: string }[]}
 */
export function loanTeamCc(dealTeam, roster, signedInEmail, exclude = []) {
  const team = Array.isArray(dealTeam) ? dealTeam : [];
  const all = [...team, ...rosterLoanTeamFills(team, roster, signedInEmail)];
  const skip = new Set([...myRosterEmails(roster, signedInEmail), ...exclude.map(low)].filter(Boolean));
  const out = [];
  for (const role of LOAN_ROLES) {
    for (const e of all) {
      const email = low(e?.email);
      if (e?.role !== role || !EMAIL_RE.test(email) || skip.has(email)) continue;
      skip.add(email);
      out.push({ email, name: String(e.name || "").trim(), role, label: ROLE_LABEL[role] });
    }
  }
  return out;
}

const cleanList = (list) => [...new Set((Array.isArray(list) ? list : []).map(low).filter((e) => EMAIL_RE.test(e)))];

/** { always: addresses CC'd on every send, off: teammates the LO turned off } */
export function loadCcDefaults() {
  try {
    const d = JSON.parse(localStorage.getItem(CC_DEFAULTS_KEY) || "null") || {};
    return { always: cleanList(d.always), off: cleanList(d.off) };
  } catch { return { always: [], off: [] }; }
}

export function saveCcDefaults({ always = [], off = [] } = {}) {
  const d = { always: cleanList(always), off: cleanList(off) };
  try { localStorage.setItem(CC_DEFAULTS_KEY, JSON.stringify(d)); } catch { /* private mode */ }
  return d;
}

/**
 * The chips to show and which start ticked.
 * @returns {{ chips: { email, name, label, kind: "team"|"always" }[], on: string[] }}
 */
export function ccChips(team, defaults, exclude = []) {
  const skip = new Set(exclude.map(low));
  const chips = [];
  const seen = new Set();
  for (const t of team || []) {
    if (skip.has(t.email) || seen.has(t.email)) continue;
    seen.add(t.email);
    chips.push({ ...t, kind: "team" });
  }
  for (const email of defaults?.always || []) {
    if (skip.has(email) || seen.has(email)) continue;
    seen.add(email);
    chips.push({ email, name: "", label: "Always CC", kind: "always" });
  }
  const off = new Set(defaults?.off || []);
  return { chips, on: chips.filter((c) => !off.has(c.email)).map((c) => c.email) };
}
