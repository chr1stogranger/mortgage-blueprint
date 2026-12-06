// ─── useScenarioNotes: load and autosave one scenario's notes ────────────────
// Owned by MortgageBlueprint (not NotesTab.jsx) so the notes survive tab
// switches, a borrower's tab can be gated on visibility before it renders,
// and the tab itself can load on demand.
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchScenarioNotes, saveScenarioNotes } from "../api.js";

const EMPTY = { v: 1, visibleToClient: false, blocks: [] };

// ── Data hook ────────────────────────────────────────────────────────────────
/**
 * Load and autosave one scenario's notes.
 *   scenarioId: cloud scenario id (null: nothing to load)
 *   shareToken: set for a share-link borrower (read-only)
 *   enabled:    false skips every request
 */
export function useScenarioNotes({ scenarioId, shareToken = null, enabled = true }) {
 const [state, setState] = useState({ status: "idle", notes: EMPTY, images: {} });
 const [save, setSave] = useState("saved"); // saved | pending | saving | error
 const sidRef = useRef(scenarioId);
 const timerRef = useRef(null);
 const latestRef = useRef(null); // { sid, notes } waiting to be written
 const readOnly = !!shareToken;

 const flush = useCallback(async () => {
  clearTimeout(timerRef.current);
  const job = latestRef.current;
  if (!job) return;
  latestRef.current = null;
  if (sidRef.current === job.sid) setSave("saving");
  try {
   // An image still uploading has no id yet: leave it out of this write
   // (the next edit after the upload lands saves it).
   const blocks = job.notes.blocks.filter((b) => b.type !== "image" || b.image);
   await saveScenarioNotes(job.sid, { ...job.notes, blocks });
   if (sidRef.current === job.sid && !latestRef.current) setSave("saved");
  } catch (e) {
   console.warn("[Blueprint] notes save failed:", e.message);
   if (sidRef.current === job.sid) { latestRef.current = latestRef.current || job; setSave("error"); }
  }
 }, []);

 // Scenario switched (or tab closed): write what's pending for the old one
 // first, then load the new one.
 useEffect(() => {
  sidRef.current = scenarioId;
  if (!enabled || !scenarioId) { setState({ status: "idle", notes: EMPTY, images: {} }); return undefined; }
  let stale = false;
  setState({ status: "loading", notes: EMPTY, images: {} });
  setSave("saved");
  fetchScenarioNotes(scenarioId, shareToken)
   .then((r) => {
    if (stale) return;
    const n = r?.notes && Array.isArray(r.notes.blocks) ? r.notes : EMPTY;
    setState({ status: "ready", notes: n, images: r?.images || {} });
   })
   .catch((e) => {
    if (stale) return;
    console.warn("[Blueprint] notes load failed:", e.message);
    setState({ status: "error", notes: EMPTY, images: {} });
   });
  return () => { stale = true; flush(); };
 }, [scenarioId, shareToken, enabled, flush]);

 // Last-chance write when the page is closing.
 useEffect(() => {
  const onHide = () => { if (latestRef.current) flush(); };
  window.addEventListener("pagehide", onHide);
  return () => window.removeEventListener("pagehide", onHide);
 }, [flush]);

 const update = useCallback((fn) => {
  if (readOnly) return;
  setState((prev) => {
   if (prev.status !== "ready") return prev;
   const notes = typeof fn === "function" ? fn(prev.notes) : fn;
   latestRef.current = { sid: sidRef.current, notes };
   setSave("pending");
   clearTimeout(timerRef.current);
   timerRef.current = setTimeout(flush, 800);
   return { ...prev, notes };
  });
 }, [readOnly, flush]);

 const addImageUrl = useCallback((id, url) => {
  setState((prev) => ({ ...prev, images: { ...prev.images, [id]: url } }));
 }, []);

 return { ...state, save, update, addImageUrl, retry: flush, readOnly };
}
