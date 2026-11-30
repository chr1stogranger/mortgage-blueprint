// ─── Notes tab — the LO's scratch page for a client (2026-11-29) ─────────────
// A page of blocks: text, calc lines (src/lib/noteCalc.js) and pasted
// screenshots, like pasting a tax bill into a spreadsheet tab and working the
// numbers underneath it.
//
// Storage: Ops' private `scenario-notes` bucket through /api/notes (see
// loan-pipeline api/notes.js), never the scenario's state_data — share links
// and live co-editing hand state_data to the borrower, and these notes stay
// the LO's own until the LO turns on "Visible to client". Then the borrower
// gets a read-only copy of the page on their link, and the tab appears for
// them; with it off they can't tell the page exists.
//
// MortgageBlueprint owns the hook (useScenarioNotes) so the notes survive tab
// switches and a borrower's tab can be gated on visibility before it renders.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon";
import { evalCalcLines, formatCalc } from "../lib/noteCalc.js";
import { fetchScenarioNotes, saveScenarioNotes, uploadNoteImage, deleteNoteImage } from "../api.js";

const EMPTY = { v: 1, visibleToClient: false, blocks: [] };
const LINE = 24; // calc line height, shared by the textarea and the results column
const newId = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ── Data hook ────────────────────────────────────────────────────────────────
/**
 * Load and autosave one scenario's notes.
 *   scenarioId — cloud scenario id (null: nothing to load)
 *   shareToken — set for a share-link borrower (read-only)
 *   enabled    — false skips every request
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

// ── Image helpers ────────────────────────────────────────────────────────────
const MAX_UPLOAD = 9.5 * 1024 * 1024;
async function prepareImage(file) {
 // Natural size for the placeholder, and a re-encode only when the file is
 // over the 10MB bucket cap (a big Retina PNG). Screenshots stay PNG otherwise
 // so small print on a tax bill stays sharp.
 const url = URL.createObjectURL(file);
 try {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  let blob = file;
  let w = img.naturalWidth, h = img.naturalHeight;
  if (file.size > MAX_UPLOAD || !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
   const scale = Math.min(1, 3000 / Math.max(w, h));
   w = Math.round(w * scale); h = Math.round(h * scale);
   const c = document.createElement("canvas");
   c.width = w; c.height = h;
   c.getContext("2d").drawImage(img, 0, 0, w, h);
   blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.9));
   if (!blob) throw new Error("Could not read that image");
  }
  return { blob, w, h };
 } finally {
  URL.revokeObjectURL(url);
 }
}

// ── Styles ───────────────────────────────────────────────────────────────────
const micro = (T) => ({ fontFamily: MONO, fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase", color: T.textTertiary });
const pill = (T, active) => ({
 display: "inline-flex", alignItems: "center", gap: 6, height: 32, padding: "0 14px", borderRadius: 9999,
 border: `1px solid ${active ? T.accent : T.inputBorder}`, background: active ? T.accent : T.card,
 color: active ? "#fff" : T.text, fontFamily: FONT, fontSize: 13, fontWeight: 600, cursor: "pointer",
});
const iconBtn = (T) => ({
 width: 28, height: 28, borderRadius: 9999, border: "none", background: "transparent", color: T.textTertiary,
 display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0,
});

function AutoTextarea({ value, onChange, placeholder, style, onFocus, wrap, minRows = 1, ariaLabel, autoFocus }) {
 const ref = useRef(null);
 const fit = useCallback(() => {
  const el = ref.current;
  if (!el) return;
  el.style.height = "0px";
  el.style.height = `${el.scrollHeight}px`;
 }, []);
 useEffect(fit, [value, fit]);
 // Width changes rewrap the text (and a first measure can land before layout
 // has a width), so fit again whenever the width moves.
 useEffect(() => {
  const el = ref.current;
  if (!el || typeof ResizeObserver === "undefined") return undefined;
  let w = el.clientWidth;
  const ro = new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; fit(); } });
  ro.observe(el);
  return () => ro.disconnect();
 }, [fit]);
 return (
  <textarea ref={ref} value={value} rows={minRows} wrap={wrap} placeholder={placeholder} aria-label={ariaLabel} autoFocus={autoFocus}
   onChange={(e) => onChange(e.target.value)} onFocus={onFocus} spellCheck={wrap !== "off"}
   style={{ display: "block", width: "100%", resize: "none", overflow: "hidden", border: "none", outline: "none", background: "transparent", padding: 0, margin: 0, ...style }} />
 );
}

// ── Blocks ───────────────────────────────────────────────────────────────────
function CalcBlock({ T, block, vars, readOnly, onChange, onFocus, autoFocus }) {
 const rows = useMemo(() => evalCalcLines(block.text, vars), [block.text, vars]);
 const [copied, setCopied] = useState(-1);
 const copy = (i, text) => {
  navigator.clipboard?.writeText(text).then(() => { setCopied(i); setTimeout(() => setCopied(-1), 1200); }).catch(() => {});
 };
 const lines = String(block.text || "").split("\n");
 const result = (r, i) => {
  const shown = r.value != null ? formatCalc(r.value, r.kind) : "";
  if (shown) {
   return (
    <button type="button" onClick={() => copy(i, shown)} title="Copy"
     style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer", fontFamily: FONT, fontSize: 14, fontWeight: 700, color: copied === i ? T.green : (r.name ? T.accent : T.text) }}>
     {copied === i ? "Copied" : shown}
    </button>
   );
  }
  return r.error && !readOnly ? <span style={{ fontSize: 12, color: T.textTertiary }}>{r.error}</span> : null;
 };
 const box = { background: T.inputBg, borderRadius: 12, padding: "10px 14px" };
 // Read-only (the client's copy): one row per line, so a long line wraps on a
 // phone instead of running under its result.
 if (readOnly) {
  return (
   <div style={box}>
    {lines.map((l, i) => (
     <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, minHeight: LINE, lineHeight: `${LINE}px`, fontFamily: FONT, fontSize: 14 }}>
      <span style={{ minWidth: 0, color: T.text, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{l || " "}</span>
      <span style={{ flexShrink: 0, whiteSpace: "nowrap" }}>{rows[i] ? result(rows[i], i) : null}</span>
     </div>
    ))}
   </div>
  );
 }
 // Editing: the textarea and the results column share a fixed line height so
 // each result sits beside its line; long lines scroll sideways, never wrap.
 const text = { fontFamily: FONT, fontSize: 14, lineHeight: `${LINE}px`, color: T.text, whiteSpace: "pre", overflowX: "auto", overflowY: "hidden" };
 return (
  <div style={{ ...box, display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", columnGap: 16 }}>
   <AutoTextarea value={block.text} onChange={onChange} onFocus={onFocus} autoFocus={autoFocus} wrap="off" ariaLabel="Calc lines"
    placeholder={"price = 1,250,000\ntaxRate = 1% + 0.1188%\nprice * taxRate + 3,798.24"} style={text} minRows={3} />
   <div aria-live="polite" style={{ minWidth: 96, textAlign: "right" }}>
    {rows.map((r, i) => (
     <div key={i} style={{ height: LINE, lineHeight: `${LINE}px`, whiteSpace: "nowrap", fontFamily: FONT, fontSize: 14 }}>{result(r, i)}</div>
    ))}
   </div>
  </div>
 );
}

// Screenshot size is a share of the card's width (`scale`, 15–100%), so it
// looks the same on a laptop and in the Ops side panel. Unset = natural size
// capped at the card width. Drag any corner, or pick a preset. Clicking the
// image does nothing (Christo 2026-11-29: no opening it in a new tab).
const SIZE_PRESETS = [["S", 33], ["M", 50], ["L", 75], ["Full", 100]];
const clampScale = (v) => Math.max(15, Math.min(100, Math.round(v)));

function ImageBlock({ T, block, url, readOnly, onCaption, onScale, onFocus }) {
 const ratio = block.w && block.h ? `${block.w} / ${block.h}` : "16 / 9";
 const boxRef = useRef(null);
 const [drag, setDrag] = useState(null); // live scale while dragging
 const scale = drag ?? block.scale ?? null;
 const width = scale ? `${scale}%` : (block.w ? Math.min(block.w, 1600) : "100%");

 // Any corner resizes. The image stays anchored left, so a right corner grows
 // as you drag right and a left corner grows as you drag left.
 const startDrag = (e, fromLeft) => {
  const box = boxRef.current;
  if (!box) return;
  e.preventDefault(); e.stopPropagation();
  const full = box.parentElement.getBoundingClientRect().width || 1;
  const startW = box.getBoundingClientRect().width;
  const startX = e.clientX;
  let last = null;
  const move = (ev) => {
   const dx = (ev.clientX - startX) * (fromLeft ? -1 : 1);
   last = clampScale(((startW + dx) / full) * 100);
   setDrag(last);
  };
  const up = () => {
   window.removeEventListener("pointermove", move);
   window.removeEventListener("pointerup", up);
   window.removeEventListener("pointercancel", up);
   setDrag(null);
   if (last != null) onScale(last);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
 };

 const CORNERS = [
  ["top-left", { left: -7, top: -7 }, "nwse-resize", true],
  ["top-right", { right: -7, top: -7 }, "nesw-resize", false],
  ["bottom-left", { left: -7, bottom: -7 }, "nesw-resize", true],
  ["bottom-right", { right: -7, bottom: -7 }, "nwse-resize", false],
 ];
 const handle = (pos, cursor) => ({
  position: "absolute", ...pos, width: 18, height: 18, borderRadius: 9999,
  background: T.card, border: `2px solid ${T.blue}`, cursor, touchAction: "none",
  boxShadow: "0 1px 4px rgba(0,0,0,0.25)",
 });
 const preset = (active) => ({
  border: `1px solid ${active ? T.blue : T.cardBorder}`, background: active ? T.blue : "transparent",
  color: active ? "#fff" : T.textSecondary, borderRadius: 9999, padding: "2px 9px",
  fontFamily: FONT, fontSize: 12, cursor: "pointer", lineHeight: "18px",
 });

 return (
  <div>
   {url
    ? <div ref={boxRef} style={{ position: "relative", width, maxWidth: "100%", minWidth: "min(100%, 160px)" }}>
       <img src={url} alt={block.caption || "Pasted screenshot"} loading="lazy" draggable={false}
        style={{ display: "block", width: "100%", height: "auto", borderRadius: 10, border: `1px solid ${T.cardBorder}` }} />
       {!readOnly && CORNERS.map(([name, pos, cursor, fromLeft]) => (
        <span key={name} role="slider" aria-label={`Resize screenshot (${name} corner)`} aria-valuemin={15} aria-valuemax={100} aria-valuenow={scale || 100} tabIndex={0}
         title="Drag to resize" style={handle(pos, cursor)} onPointerDown={(e) => startDrag(e, fromLeft)}
         onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); onScale(clampScale((scale || 100) - 5)); }
          if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); onScale(clampScale((scale || 100) + 5)); }
         }} />
       ))}
       {drag != null && <div style={{ position: "absolute", top: 8, right: 8, padding: "2px 8px", borderRadius: 9999, background: "rgba(0,0,0,0.65)", color: "#fff", fontSize: 12, fontFamily: FONT }}>{drag}%</div>}
      </div>
    : <div style={{ aspectRatio: ratio, maxHeight: 420, width: "100%", borderRadius: 10, background: T.inputBg, display: "flex", alignItems: "center", justifyContent: "center", color: T.textTertiary, fontSize: 13 }}>
       {block.uploading ? "Uploading…" : "Image unavailable"}
      </div>}
   {readOnly
    ? (block.caption ? <div style={{ marginTop: 6, fontSize: 13, color: T.textSecondary }}>{block.caption}</div> : null)
    : <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
       <input value={block.caption || ""} onChange={(e) => onCaption(e.target.value)} onFocus={onFocus} placeholder="Add a caption" aria-label="Caption"
        style={{ flex: "1 1 160px", minWidth: 0, border: "none", outline: "none", background: "transparent", fontFamily: FONT, fontSize: 13, color: T.textSecondary, padding: 0 }} />
       {url && <div role="group" aria-label="Screenshot size" style={{ display: "flex", gap: 4 }}>
        {SIZE_PRESETS.map(([label, v]) => (
         <button key={label} type="button" style={preset(scale === v)} onClick={() => onScale(v)} aria-pressed={scale === v}>{label}</button>
        ))}
       </div>}
      </div>}
  </div>
 );
}

// ── Tab ──────────────────────────────────────────────────────────────────────
export default function NotesTab({ T, isDesktop, isBorrower, clientName, scenarioId, notesApi, vars }) {
 const { status, notes, images, save, update, addImageUrl, retry, readOnly } = notesApi;
 const [focusId, setFocusId] = useState(null);
 const [newBlockId, setNewBlockId] = useState(null); // focus a block the LO just added
 const [uploadErr, setUploadErr] = useState("");
 const [dragOver, setDragOver] = useState(false);
 const [showVars, setShowVars] = useState(false);
 const fileRef = useRef(null);
 const focusRef = useRef(null);
 focusRef.current = focusId;

 const blocks = notes.blocks || [];
 const setBlock = (id, patch) => update((n) => ({ ...n, blocks: n.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
 // New blocks go after the block being edited, else at the end.
 const insert = useCallback((block) => update((n) => {
  const at = n.blocks.findIndex((b) => b.id === focusRef.current);
  const list = [...n.blocks];
  list.splice(at < 0 ? list.length : at + 1, 0, block);
  return { ...n, blocks: list };
 }), [update]);
 const addBlock = (type) => { const id = newId(); insert({ id, type, text: "" }); setFocusId(id); setNewBlockId(id); };
 const move = (id, dir) => update((n) => {
  const i = n.blocks.findIndex((b) => b.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= n.blocks.length) return n;
  const list = [...n.blocks];
  [list[i], list[j]] = [list[j], list[i]];
  return { ...n, blocks: list };
 });
 const remove = (b) => {
  if (b.type !== "text" && b.type !== "calc" && !window.confirm("Delete this screenshot?")) return;
  if ((b.type === "text" || b.type === "calc") && (b.text || "").trim() && !window.confirm("Delete this block?")) return;
  update((n) => ({ ...n, blocks: n.blocks.filter((x) => x.id !== b.id) }));
  if (b.type === "image" && b.image) deleteNoteImage(scenarioId, b.image).catch((e) => console.warn("[Blueprint] note image delete failed:", e.message));
 };

 const uploadFiles = useCallback(async (files) => {
  const list = [...files].filter((f) => f && f.type?.startsWith("image/"));
  if (!list.length || readOnly || !scenarioId) return;
  setUploadErr("");
  for (const file of list) {
   const id = newId();
   try {
    const { blob, w, h } = await prepareImage(file);
    // Placeholder first so the page shows where it will land; the block is
    // only saved with its real image id.
    insert({ id, type: "image", image: "", w, h, uploading: true });
    const { image, url } = await uploadNoteImage(scenarioId, blob);
    addImageUrl(image, url);
    update((n) => ({ ...n, blocks: n.blocks.map((b) => (b.id === id ? { id, type: "image", image, w, h } : b)) }));
   } catch (e) {
    console.warn("[Blueprint] note image upload failed:", e.message);
    setUploadErr(e.message || "Upload failed");
    update((n) => ({ ...n, blocks: n.blocks.filter((b) => b.id !== id) }));
   }
  }
 }, [readOnly, scenarioId, insert, update, addImageUrl]);

 // ⌘V anywhere on the tab: an image on the clipboard becomes a block; text
 // pastes into whatever field has focus as usual.
 useEffect(() => {
  if (readOnly) return undefined;
  const onPaste = (e) => {
   const files = [...(e.clipboardData?.items || [])].filter((it) => it.kind === "file" && it.type.startsWith("image/")).map((it) => it.getAsFile()).filter(Boolean);
   if (!files.length) return;
   e.preventDefault();
   uploadFiles(files);
  };
  document.addEventListener("paste", onPaste);
  return () => document.removeEventListener("paste", onPaste);
 }, [readOnly, uploadFiles]);

 const card = { background: T.card, borderRadius: 16, boxShadow: T.cardShadow, border: `1px solid ${dragOver ? T.accent : T.cardBorder}` };
 const saveText = { saved: "Saved", pending: "Editing…", saving: "Saving…", error: "Not saved" }[save];

 const varList = Object.entries(vars || {}).filter(([, x]) => Number.isFinite(x?.v) && x.v !== 0);

 if (status === "loading" || status === "idle") {
  return <div style={{ marginTop: 20, padding: 24, color: T.textTertiary, fontFamily: FONT, fontSize: 14 }}>{status === "idle" ? "Save this scenario to a client to keep notes on it." : "Loading notes…"}</div>;
 }
 if (status === "error") {
  return <div style={{ marginTop: 20, padding: 24, color: T.textSecondary, fontFamily: FONT, fontSize: 14 }}>Notes didn't load. Check your connection and open the tab again.</div>;
 }

 return (
  <div data-notes-tab style={{ marginTop: 20, fontFamily: FONT }}>
   {/* Header */}
   <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 12, marginBottom: 16, padding: "0 4px" }}>
    <div style={{ minWidth: 0 }}>
     <div style={{ ...micro(T), fontSize: 11, marginBottom: 6 }}>Notes{!isBorrower && clientName ? ` · ${clientName}` : ""}</div>
     <h1 style={{ margin: 0, fontSize: isDesktop ? 28 : 23, lineHeight: 1.15, fontWeight: 700, letterSpacing: "-0.02em", color: T.text }}>
      {isBorrower ? "Notes from your loan officer" : "Notes"}
     </h1>
     {!readOnly && (
      <div style={{ marginTop: 6, fontSize: 13, color: T.textSecondary, display: "flex", alignItems: "center", gap: 6 }}>
       <Icon name={notes.visibleToClient ? "eye" : "lock"} size={14} style={{ color: T.textTertiary }} />
       {notes.visibleToClient ? "Your client can see this page (read-only) on their link." : "Only you and your team can see this page."}
      </div>
     )}
    </div>
    {!readOnly && (
     <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <span style={{ fontSize: 12, color: save === "error" ? T.red : T.textTertiary }}>
       {saveText}{save === "error" && <> · <button type="button" onClick={retry} style={{ border: "none", background: "none", color: T.accent, cursor: "pointer", padding: 0, fontSize: 12, fontFamily: FONT }}>Retry</button></>}
      </span>
      <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13, fontWeight: 600, color: T.text }}>
       <span>Visible to client</span>
       <button type="button" role="switch" aria-checked={!!notes.visibleToClient}
        onClick={() => update((n) => ({ ...n, visibleToClient: !n.visibleToClient }))}
        style={{ width: 40, height: 24, borderRadius: 9999, border: "none", padding: 2, cursor: "pointer", background: notes.visibleToClient ? T.accent : T.ringTrack, transition: "background 0.15s" }}>
        <span style={{ display: "block", width: 20, height: 20, borderRadius: 9999, background: "#fff", boxShadow: "0 1px 2px rgba(0,0,0,0.2)", transform: `translateX(${notes.visibleToClient ? 16 : 0}px)`, transition: "transform 0.15s" }} />
       </button>
      </label>
     </div>
    )}
   </div>

   {/* Page */}
   <div style={{ ...card, padding: isDesktop ? "20px 24px" : "16px 14px" }}
    onDragOver={readOnly ? undefined : (e) => { if ([...e.dataTransfer.items].some((i) => i.kind === "file")) { e.preventDefault(); setDragOver(true); } }}
    onDragLeave={readOnly ? undefined : () => setDragOver(false)}
    onDrop={readOnly ? undefined : (e) => { e.preventDefault(); setDragOver(false); uploadFiles(e.dataTransfer.files); }}>
    {blocks.length === 0 && (
     <div style={{ padding: "28px 8px", textAlign: "center", color: T.textSecondary, fontSize: 14, lineHeight: 1.6 }}>
      <Icon name="image" size={26} style={{ color: T.textTertiary }} />
      <div style={{ marginTop: 8, fontWeight: 600, color: T.text }}>Paste a screenshot here</div>
      <div>Press {/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘V" : "Ctrl+V"} with a screenshot copied, drop an image on this card, or add a note or a calc below.</div>
     </div>
    )}
    {blocks.map((b, i) => (
     <div key={b.id} style={{ position: "relative", padding: "10px 0", borderTop: i ? `1px solid ${T.separator}` : "none" }}>
      {!readOnly && (
       <div style={{ position: "absolute", top: 4, right: -6, display: "flex", gap: 0, opacity: focusId === b.id ? 1 : 0.55, zIndex: 1 }}>
        {b.type === "calc" && <button type="button" style={iconBtn(T)} title="What can I use?" aria-label="Calc help" onClick={() => setShowVars((v) => !v)}><Icon name="info" size={14} /></button>}
        <button type="button" style={iconBtn(T)} title="Move up" aria-label="Move up" disabled={i === 0} onClick={() => move(b.id, -1)}><span style={{ fontSize: 14, lineHeight: 1 }}>↑</span></button>
        <button type="button" style={iconBtn(T)} title="Move down" aria-label="Move down" disabled={i === blocks.length - 1} onClick={() => move(b.id, 1)}><span style={{ fontSize: 14, lineHeight: 1 }}>↓</span></button>
        <button type="button" style={iconBtn(T)} title="Delete" aria-label="Delete block" onClick={() => remove(b)}><Icon name="trash" size={14} /></button>
       </div>
      )}
      {!readOnly && <div style={{ ...micro(T), height: 22, lineHeight: "22px", marginBottom: 4 }}>{{ text: "Note", calc: "Calc", image: "Screenshot" }[b.type]}</div>}
      {b.type === "text" && (readOnly
       ? <div style={{ fontSize: 15, lineHeight: 1.55, color: T.text, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{b.text}</div>
       : <AutoTextarea value={b.text || ""} onChange={(v) => setBlock(b.id, { text: v })} onFocus={() => setFocusId(b.id)} autoFocus={newBlockId === b.id} ariaLabel="Note"
          placeholder="Write a note…" style={{ fontFamily: FONT, fontSize: 15, lineHeight: 1.55, color: T.text }} />)}
      {b.type === "calc" && (
       <div>
        <CalcBlock T={T} block={b} vars={vars} readOnly={readOnly} onChange={(v) => setBlock(b.id, { text: v })} onFocus={() => setFocusId(b.id)} autoFocus={newBlockId === b.id} />
       </div>
      )}
      {b.type === "image" && (
       <div>
        <ImageBlock T={T} block={b} url={images[b.image]} readOnly={readOnly} onCaption={(v) => setBlock(b.id, { caption: v })} onScale={(v) => setBlock(b.id, { scale: v })} onFocus={() => setFocusId(b.id)} />
       </div>
      )}
     </div>
    ))}

    {showVars && !readOnly && (
     <div style={{ marginTop: 10, padding: "12px 14px", borderRadius: 12, background: T.inputBg, fontSize: 13, color: T.textSecondary, lineHeight: 1.6 }}>
      <div style={{ fontWeight: 600, color: T.text, marginBottom: 4 }}>Calc lines</div>
      <div><code>name = math</code> saves a value · <code>Label: math</code> · <code># comment</code> · <code>ans</code> is the line above</div>
      <div>Type <code>$5,263</code>, <code>1.1188%</code>, <code>850k</code> · <code>20% of price</code> · <code>round()</code> <code>sum()</code> <code>min()</code> <code>max()</code> · <code>pmt(6.5%, 30, loan)</code> monthly P&amp;I · click a result to copy it</div>
      {varList.length > 0 && <div style={{ marginTop: 6 }}>From this scenario: {varList.map(([k, x]) => <span key={k} style={{ display: "inline-block", marginRight: 10, whiteSpace: "nowrap" }}><code>{k}</code> {formatCalc(x.v, x.k)}</span>)}</div>}
     </div>
    )}

    {!readOnly && (
     <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: blocks.length ? 14 : 4, justifyContent: blocks.length ? "flex-start" : "center" }}>
      <button type="button" style={pill(T)} onClick={() => addBlock("text")}><Icon name="edit" size={14} />Note</button>
      <button type="button" style={pill(T)} onClick={() => addBlock("calc")}><Icon name="calculator" size={14} />Calc</button>
      <button type="button" style={pill(T)} onClick={() => fileRef.current?.click()}><Icon name="image" size={14} />Screenshot</button>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { uploadFiles(e.target.files); e.target.value = ""; }} />
     </div>
    )}
    {uploadErr && <div style={{ marginTop: 10, fontSize: 13, color: T.red }}>{uploadErr}</div>}
   </div>
  </div>
 );
}
