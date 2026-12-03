// What's in a new deploy, for the hover card on the topbar Update pill.
// The build (vite.releaseNotes.js) writes /version.json with this
// build's commit and the recent commits on main, turned into plain lines by
// noteFromSubject. A stale tab knows its own commit (__BUILD_SHA__), fetches
// the live version.json and shows the changes made after it (changesSince).
// Commit subjects are written to say what a member sees (CLAUDE.md), so they
// are the raw material; housekeeping commits are dropped like in the weekly
// product-updates email. Kept in step with loan-pipeline/src/utils/releaseNotes.js (Ops).

const HIDDEN_TYPES = new Set(["chore", "docs", "doc", "test", "tests", "ci", "build", "refactor", "style", "perf", "wip"]);
const KIND = { feat: "New", fix: "Fixed" };

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// One commit subject -> { kind, area, text }, or null when it isn't something a member would notice.
export function noteFromSubject(subject) {
  const s = String(subject || "").trim();
  if (!s) return null;
  if (/^merge\b/i.test(s) || /^revert\b/i.test(s)) return null;
  if (/^(COLUMN_RULES|CLAUDE\.md|README)\b/i.test(s)) return null;
  const m = s.match(/^([a-z]+)(?:\(([^)]*)\))?!?:\s*(.+)$/i);
  if (!m) return { kind: "Improved", area: "", text: cap(s) };
  const type = m[1].toLowerCase();
  if (HIDDEN_TYPES.has(type)) return null;
  const area = (m[2] || "").split(/[,/]/)[0].trim().replace(/[-_]+/g, " ");
  return { kind: KIND[type] || "Improved", area: cap(area), text: cap(m[3].trim()) };
}

// commits: [{ sha, subject }] newest first -> [{ sha, kind, area, text }]
export function notesFromCommits(commits) {
  const out = [];
  for (const c of commits || []) {
    const n = noteFromSubject(c && c.subject);
    if (n) out.push({ sha: String(c.sha || ""), ...n });
  }
  return out;
}

// The notes deployed after ownSha. complete=false means ownSha wasn't in the
// list (an old tab, or a short history), so the list may be missing older items.
export function changesSince(version, ownSha) {
  const notes = Array.isArray(version && version.notes) ? version.notes : [];
  const shas = Array.isArray(version && version.shas) ? version.shas : null;
  if (!ownSha) return { notes, complete: false };
  if (version && version.sha === ownSha) return { notes: [], complete: true };
  // shas lists every commit in the window (hidden ones too), newest first.
  const cut = shas ? shas.indexOf(ownSha) : -1;
  if (cut < 0) return { notes, complete: false };
  const newer = new Set(shas.slice(0, cut));
  return { notes: notes.filter(n => newer.has(n.sha)), complete: true };
}
