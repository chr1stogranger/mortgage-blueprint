// The last pipeline Ops answered with, kept so the Pipeline tab opens on it at
// once and refreshes behind it (Chris 2026-12-31: every click waited about
// three seconds on a full Arive scan).
//
// It names clients, so it is only ever handed back to the person who loaded
// it, in the book it was loaded for, while they are signed in, for a day.
// Sign-out removes every copy.
import { bookKey, pickedBook } from "./book.js";

const KEY = "bp_pipeline_copy";
export const COPY_MAX_MS = 24 * 60 * 60 * 1000;

/** Whose pipeline this is: the signed-in address and the open book. '' = nobody signed in. */
export function pipelineOwner() {
  try {
    if (!localStorage.getItem("bp_token")) return "";
    const email = String(JSON.parse(localStorage.getItem("bp_user") || "null")?.email || "").trim().toLowerCase();
    return email ? `${email}|${pickedBook()}` : "";
  } catch { return ""; }
}

/** { at, res } or null. */
export function readPipelineCopy(now = Date.now()) {
  const owner = pipelineOwner();
  if (!owner) return null;
  try {
    const c = JSON.parse(localStorage.getItem(bookKey(KEY)) || "null");
    if (!c || c.owner !== owner || !Array.isArray(c.res?.loans)) return null;
    const age = now - c.at;
    return age >= 0 && age < COPY_MAX_MS ? { at: c.at, res: c.res } : null;
  } catch { return null; }
}

/** `owner` is who asked: an answer that lands after a sign-out or a book switch is not kept. */
export function writePipelineCopy(res, owner, at = Date.now()) {
  if (!owner || owner !== pipelineOwner() || !Array.isArray(res?.loans)) return;
  try { localStorage.setItem(bookKey(KEY), JSON.stringify({ owner, at, res })); } catch { /* full or private: memory still has it */ }
}

export function clearPipelineCopies() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k); } catch { /* ignore */ }
}
