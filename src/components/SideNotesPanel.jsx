import { Fragment, createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon";
import { taxPaidText, toYmd, parseYmd, inDays, SIDE_CARDS_KEY, cardLayout, moveCard, SIDE_PANEL_MIN_W, SIDE_PANEL_MAX_W, SIDE_PANEL_W_KEY } from "../lib/sideNotes.js";
import { evalCalcLines, formatCalc } from "../lib/noteCalc.js";
import { SHEET_COLS, evalSheet, sheetRows } from "../lib/miniSheet.js";
import { DOCK_Z, dockHost } from "../lib/layers.js";
import FlipWorkup from "./FlipWorkup.jsx";
import TaxBillPull from "./TaxBillPull.jsx";
import { highRiskPct, insuranceTrendPct, estimateForCoverage } from "../lib/homeInsurance.js";
import { SEO_ORIGIN, caInsurancePath } from "../lib/seoPaths.js";
import { useInsUplift, upliftAmount } from "../lib/insUplift.js";
import { UpliftBox, floodColor } from "./InsuranceAreaLine.jsx";
import { canFrameTaxSite, openTaxSitePanel } from "./TaxSitePanel.jsx";
import { commaEdit, restoreCaret } from "../lib/liveComma.js";

// A dollar box that redraws itself grouped from the number (2026-12-08):
// keep the caret after the same digit once the commas move.
const keepCaret = (el) => {
 const digits = el.value.replace(/[^0-9]/g, "");
 const before = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/[^0-9]/g, "").length;
 restoreCaret(el, commaEdit(digits, before).caret);
};

// A dollar box that takes cents (Chris 2026-12-15: the seller's bill is
// $8,685.98, and the digits-only box turned a typed "8685.98" into 868,598).
// While focused it keeps what is typed, so "8685." can become "8685.9";
// otherwise it shows the figure grouped, with cents only when there are cents.
const centsText = (n) => n === null || n === undefined || !Number.isFinite(Number(n)) ? ""
 : Number(n).toLocaleString("en-US", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
function CentsInput({ value, onValue, ...rest }) {
 const [draft, setDraft] = useState(null);
 return (
  <input type="text" inputMode="decimal" {...rest}
   value={draft ?? centsText(value)}
   onFocus={() => setDraft(centsText(value))}
   onBlur={() => setDraft(null)}
   onChange={(e) => {
    let t = e.target.value.replace(/[^0-9.]/g, "");
    const dot = t.indexOf(".");
    if (dot >= 0) t = t.slice(0, dot + 1) + t.slice(dot + 1).replace(/\./g, "").slice(0, 2);
    // Commas while typing, caret kept after the same digit.
    const el = e.target;
    const keep = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/[^0-9.]/g, "").length;
    const r = commaEdit(t, Math.min(keep, t.length));
    setDraft(r.text); restoreCaret(el, r.caret);
    onValue(t === "" || t === "." ? null : Math.round(Number(t) * 100) / 100);
   }} />
 );
}

// ── Side Notes — the docked right panel (Chris 2026-12-01) ──
// The old spreadsheet's "Side Notes" column: reference cards that sit beside
// the Blueprint instead of inside it: Property tax, Escrow account, Mortgage
// insurance, Dates, Assets, Income, Area median income, Seller net (when a
// home is being sold), Loan notes and a Calculator.
//
// Each card folds shut from its header and moves up or down with its arrows.
// That arrangement is the person's own, kept on the device (lib/sideNotes.js
// cardLayout); it never travels with the scenario or to a follower.
//
// Views, not copies. Every figure is one the Blueprint already calculates
// (MortgageBlueprint hands them in as `tax`, `escrow`, `mi`, `dates`,
// `assets`, `income`, `ami`, `seller`); the only new inputs are the handful under the scenario's
// `sideNotes` (lib/sideNotes.js), which save and sync like any other field.
// Loan notes is a window onto the Notes tab's own page (components/NotesTab):
// same storage, same "Visible to client" switch, so a borrower's panel has the
// card only when that switch is on.
//
// It docks like the property-tax site and the Live PDF: the page squeezes to
// make room, a window too narrow to spare ~760px floats it over the right
// edge, and phones get it full screen. One dock at a time; MortgageBlueprint
// decides which.
//
// Live co-editing: onLocal({ card, off }) reports the card at the top of the
// panel and how far through it I've scrolled; `follow` is the presenter's
// { card, off } and the panel moves with it. `strip` says who's along.

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const fmtDay = (d) => (d ? d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) }) : "");

const fmtMonth = (d) => (d ? d.toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "");
const yearsIn = (n) => { const y = Math.floor(n / 12), m = n % 12; return [y ? `${y} yr` : "", m ? `${m} mo` : ""].filter(Boolean).join(" "); };

const CHIP = { notes: "Notes", flip: "Flip", tax: "Taxes", ins: "Insurance", escrow: "Escrow", mi: "PMI", dates: "Dates", assets: "Assets", income: "Income", ami: "AMI", seller: "Seller", calc: "Calc" };
const readLayout = () => { try { return cardLayout(JSON.parse(localStorage.getItem(SIDE_CARDS_KEY) || "null")); } catch { return cardLayout(null); } };
// How a row of income was averaged, in the Income tab's own words.
const INCOME_METHOD = { override: "set by hand", YTD: "YTD", "1Y+": "1-yr avg", "2Y+": "2-yr avg", "1Y_YTD": "1-yr + YTD", "2Y_YTD": "2-yr + YTD", auto: "average" };

// ── Small pieces ──
// Module-level on purpose: defined inside the panel they would be new
// component types on every render, and each keystroke would remount the
// field being typed in.
const Look = createContext(null);
const labelOf = (T) => ({ fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.12em", color: T.textTertiary, textTransform: "uppercase" });
const fieldOf = (T) => ({ fontFamily: FONT, fontSize: 13, fontWeight: 600, color: T.text, background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 8, padding: "3px 8px", boxSizing: "border-box", outline: "none" });

function Row({ l, sub, children, strong, last }) {
 const { T } = useContext(Look);
 return (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "6px 14px", minHeight: 32, boxSizing: "border-box", borderBottom: last ? "none" : `1px solid ${T.separator}` }}>
   <span style={{ color: T.textSecondary, minWidth: 0 }}>{l}{sub ? <span style={{ color: T.textTertiary, fontSize: 12 }}> {sub}</span> : null}</span>
   <span style={{ fontWeight: strong ? 800 : 600, color: T.text, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 6 }}>{children}</span>
  </div>
 );
}
function Empty() {
 const { T } = useContext(Look);
 return <span style={{ color: T.textTertiary, fontWeight: 500 }}>Not set</span>;
}
function DateField({ value, onChange, aria }) {
 const { T, darkMode } = useContext(Look);
 return (
  <input type="date" aria-label={aria} value={value || ""} onChange={(e) => onChange(e.target.value)}
   style={{ ...fieldOf(T), width: 146, colorScheme: darkMode ? "dark" : "light" }} />
 );
}
function DaysField({ value, onChange, aria }) {
 const { T } = useContext(Look);
 return (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: T.textTertiary, fontSize: 12, fontWeight: 500 }}>
   <input type="number" min={0} max={365} inputMode="numeric" aria-label={aria} value={value}
    onChange={(e) => { const n = parseInt(e.target.value, 10); onChange(Number.isFinite(n) ? Math.max(0, Math.min(365, n)) : 0); }}
    style={{ ...fieldOf(T), width: 54, textAlign: "right" }} />
   days
  </span>
 );
}
function Group({ children }) {
 const { T } = useContext(Look);
 return <div style={{ ...labelOf(T), color: T.subHeadText, padding: "9px 14px 3px" }}>{children}</div>;
}
function Stat({ k, v, color }) {
 const { T } = useContext(Look);
 return (
  <div style={{ minWidth: 0 }}>
   <div style={labelOf(T)}>{k}</div>
   <div style={{ fontSize: 14, fontWeight: 800, color: color || T.text }}>{v}</div>
  </div>
 );
}
// Loan notes can't sit in the header: adding one mustn't lose its text when
// the panel re-renders, so it keeps its own draft.
function QuickNote({ onAdd }) {
 const { T } = useContext(Look);
 const [text, setText] = useState("");
 const add = () => { const t = text.trim(); if (!t) return; onAdd(t); setText(""); };
 return (
  <div style={{ display: "flex", alignItems: "flex-end", gap: 8, padding: "8px 12px", borderTop: `1px solid ${T.separator}` }}>
   <textarea aria-label="Add a note" placeholder="Add a note" rows={1} value={text} onChange={(e) => setText(e.target.value)}
    onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); add(); } }}
    style={{ ...fieldOf(T), flex: 1, minWidth: 0, fontWeight: 500, padding: "6px 9px", resize: "vertical", minHeight: 32, maxHeight: 160, lineHeight: 1.4 }} />
   <button type="button" onClick={add} disabled={!text.trim()}
    style={{ height: 32, border: "none", borderRadius: 9999, padding: "0 14px", background: T.cta || T.blue, color: "#fff", fontFamily: FONT, fontSize: 12, fontWeight: 700, cursor: text.trim() ? "pointer" : "default", opacity: text.trim() ? 1 : 0.45, flexShrink: 0 }}>
    Add
   </button>
  </div>
 );
}
function Card({ id, title, sub, jump, jumpLabel, tag, children }) {
 const { T, docked, closed, onFold, onMove, firstId, lastId } = useContext(Look);
 // tag: Loan notes says who sees it ("private" / "shared"). Every other card
 // is covered by the one line at the top of the panel.
 const shut = closed.has(id);
 const size = docked ? 26 : 34;
 const tagStyle = { display: "inline-flex", alignItems: "center", gap: 4, fontFamily: MONO, fontSize: 9, letterSpacing: "0.12em", color: T.textSecondary, whiteSpace: "nowrap", flexShrink: 0 };
 const round = { width: size, height: size, border: "none", borderRadius: 9999, display: "grid", placeItems: "center", padding: 0, flexShrink: 0 };
 const mover = (dir, edge) => (
  <button type="button" onClick={() => onMove(id, dir)} disabled={edge} aria-label={`Move ${title} ${dir < 0 ? "up" : "down"}`} title={dir < 0 ? "Move up" : "Move down"}
   style={{ ...round, background: "transparent", color: T.textSecondary, opacity: edge ? 0.28 : 1, cursor: edge ? "default" : "pointer" }}>
   <Icon name={dir < 0 ? "arrow-up" : "arrow-down"} size={14} />
  </button>
 );
 return (
  <section data-side-card={id} aria-label={title}
   style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 12, boxShadow: T.cardShadow, overflow: "hidden", flexShrink: 0 }}>
   <div style={{ display: "flex", alignItems: "center", gap: 4, background: T.subHead, borderBottom: shut ? "none" : `1px solid ${T.subHeadBorder}`, padding: "6px 8px 6px 8px", minHeight: 40, boxSizing: "border-box" }}>
    <button type="button" onClick={() => onFold(id)} aria-expanded={!shut} title={shut ? "Show this card" : "Hide this card"}
     style={{ flex: 1, minWidth: 0, minHeight: size, display: "flex", alignItems: "center", gap: 6, border: "none", background: "transparent", padding: "0 4px 0 2px", textAlign: "left", fontFamily: FONT, fontSize: 13, fontWeight: 700, color: T.subHeadText, cursor: "pointer" }}>
     <Icon name={shut ? "chevron-right" : "chevron-down"} size={15} />
     <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
      {title}{sub ? <span style={{ fontWeight: 500, color: T.textSecondary }}> {sub}</span> : null}
     </span>
    </button>
    {tag === "shared" && (
     <span title="Visible to client is on in Notes, so the client sees this card too" style={tagStyle}>
      <Icon name="eye" size={12} />CLIENT SEES THIS
     </span>
    )}
    {tag === "private" && (
     <span title="Only you see this card. Turn on Visible to client in Notes to share it." style={tagStyle}>
      <Icon name="lock" size={12} />ONLY YOU
     </span>
    )}
    {jump && (
     <button type="button" onClick={jump} aria-label={jumpLabel} title={jumpLabel}
      style={{ ...round, background: `${T.blue}1F`, color: T.blue, cursor: "pointer" }}>
      <Icon name="arrow-right" size={13} />
     </button>
    )}
    {mover(-1, id === firstId)}
    {mover(1, id === lastId)}
   </div>
   {shut ? null : children}
  </section>
 );
}
// ── Calculator: a three-column sheet (lib/miniSheet.js) ──
// A cell shows its answer until it is clicked, then what was typed. The text
// being typed lives here and is handed up when the cell is left, so a
// keystroke never re-renders the Blueprint.
function Sheet({ cells, vars, readOnly, onSet, onClear }) {
 const { T } = useContext(Look);
 const [edit, setEdit] = useState(null);   // { ref, text } while a cell has focus
 const gridRef = useRef(null);
 const results = useMemo(() => evalSheet(cells, vars), [cells, vars]);
 const rows = sheetRows(cells);
 const used = Object.keys(cells).length > 0;
 const commit = (ref, text) => { const t = text.trim(); if ((cells[ref] || "") !== t) onSet(ref, t); };
 const focusCell = (ref) => requestAnimationFrame(() => gridRef.current?.querySelector(`[data-cell="${ref}"]`)?.focus());
 // Entering a cell selects what it holds, so typing replaces it. In a layout
 // effect, not a frame later: a frame later it would swallow the first keys
 // of someone typing straight after Enter.
 const editRef = edit?.ref;
 useLayoutEffect(() => {
  if (editRef) gridRef.current?.querySelector(`[data-cell="${editRef}"]`)?.select();
 }, [editRef]);
 const line = `1px solid ${T.separator}`;
 const head = { ...labelOf(T), fontSize: 9, textAlign: "center", padding: "3px 0", background: T.subFoot };
 return (
  <>
   <div ref={gridRef} role="grid" aria-label="Calculator" style={{ display: "grid", gridTemplateColumns: `26px repeat(${SHEET_COLS.length}, minmax(0, 1fr))`, borderBottom: line }}>
    <span style={{ ...head, borderBottom: line }} />
    {SHEET_COLS.map((c) => <span key={c} style={{ ...head, borderLeft: line, borderBottom: line }}>{c}</span>)}
    {Array.from({ length: rows }, (_, i) => i + 1).map((row) => (
     <Fragment key={row}>
      <span style={{ ...head, display: "grid", placeItems: "center", borderBottom: row === rows ? "none" : line }}>{row}</span>
      {SHEET_COLS.map((col) => {
       const ref = col + row;
       const r = results[ref];
       const mine = edit?.ref === ref;
       const shownText = mine ? edit.text : !r ? "" : r.type === "text" ? cells[ref] : r.type === "error" ? "?" : formatCalc(r.value, r.kind);
       const numeric = !mine && r && r.type !== "text";
       return (
        <input key={ref} data-cell={ref} type="text" aria-label={`Cell ${ref}`} readOnly={readOnly} autoComplete="off" spellCheck={false}
         title={!mine && r?.type === "error" ? `Can't work this out: ${r.error}` : !mine && r?.type === "formula" ? cells[ref] : undefined}
         value={shownText}
         onFocus={() => { if (!readOnly) setEdit({ ref, text: cells[ref] || "" }); }}
         onChange={(e) => setEdit({ ref, text: e.target.value.slice(0, 200) })}
         onBlur={() => { if (mine) { commit(ref, edit.text); setEdit(null); } }}
         onKeyDown={(e) => {
          if (readOnly) return;
          if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); commit(ref, mine ? edit.text : cells[ref] || ""); if (row < 40) focusCell(col + (row + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); if (row > 1) focusCell(col + (row - 1)); }
          else if (e.key === "Escape") { e.preventDefault(); setEdit(null); e.currentTarget.blur(); }
         }}
         style={{ width: "100%", minWidth: 0, height: 30, boxSizing: "border-box", border: "none", borderLeft: line, borderBottom: row === rows ? "none" : line, borderRadius: 0,
          outline: mine ? `2px solid ${T.blue}` : "none", outlineOffset: -2, background: mine ? T.inputBg : "transparent", padding: "0 7px",
          fontFamily: FONT, fontSize: 12.5, fontWeight: numeric && r.type === "formula" ? 700 : 500, textAlign: numeric ? "right" : "left",
          color: !mine && r?.type === "error" ? T.orange : T.text }} />
       );
      })}
     </Fragment>
    ))}
   </div>
   <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", fontSize: 12, color: T.textSecondary }}>
    <span style={{ flex: 1, minWidth: 0 }}>
     {readOnly ? "Bold figures are worked out from the other cells."
      : <>Start a cell with = to do the math: <strong>=B1+B2</strong>, <strong>=B1*B3</strong>, <strong>=sum(B1:B5)</strong>.{vars && Object.keys(vars).length ? <> The loan's figures work by name: <strong>=price*20%</strong>.</> : null}</>}
    </span>
    {!readOnly && used && (
     <button type="button" onClick={() => { if (window.confirm("Clear the calculator?")) onClear(); }}
      style={{ minHeight: 28, border: `1px solid ${T.inputBorder}`, background: T.card, color: T.text, borderRadius: 9999, padding: "0 12px", fontFamily: FONT, fontSize: 12, fontWeight: 600, cursor: "pointer", flexShrink: 0 }}>
      Clear
     </button>
    )}
   </div>
  </>
 );
}

export default function SideNotesPanel({
 T, darkMode, docked, squeezes, width, setWidth, onClose,
 who = "",               // "DALLAS DEAN · PURCHASE" microline under the title
 isRefi = false, california = false,
 readOnly = false,       // a borrower reads; the loan officer (or the owner) edits
 showShared = false,     // the loan officer sees which cards the client sees
 fmt2, tax, escrow, dates, notes, ariveLock, setNote, setClosing,
 mi, assets, income, ami,
 seller = null,          // the home being sold, or null when there isn't one
 loanNotes = null,       // the Notes tab's page, or null when this person has none to see
 sheet = null,           // the Calculator's cells, or null when this person has none to see
 flip = null,            // the Fix & Flip workup (components/FlipWorkup.jsx), only on a Fix & Flip loan
 insurance = null,       // home insurance where the property is (California, lib/useHomeInsurance.js), or null
 focus = null,           // { id, at }: a link elsewhere opened the panel at this card
 onJump, onOpenRates, strip = null, onLocal, follow = null, Note,
 host,                   // the shell's dock layer (lib/layers.js), where a docked panel mounts
}) {
 const bodyRef = useRef(null);
 const chipsRef = useRef(null);
 const pickedRef = useRef(null);   // the chip last tapped, until the next scroll by hand
 const [dragging, setDragging] = useState(false);
 const [insUplift, setInsUplift] = useInsUplift();

 // ── My own arrangement: card order, and which are folded shut ──
 const [layout, setLayout] = useState(readLayout);
 useEffect(() => { try { localStorage.setItem(SIDE_CARDS_KEY, JSON.stringify(layout)); } catch { /* ignore */ } }, [layout]);
 // A Fix & Flip loan has no escrow, mortgage insurance or income to qualify
 // on: its workup takes their place.
 const has = { notes: !!loanNotes, seller: !!seller, calc: !!sheet, flip: !!flip, ins: !!insurance, escrow: !flip, mi: !flip, income: !flip, ami: !flip };
 const order = layout.order.filter((id) => has[id] !== false);
 const closed = useMemo(() => new Set(layout.closed), [layout.closed]);
 const [active, setActive] = useState(order[0]);
 const onFold = (id) => setLayout((l) => ({ ...l, closed: l.closed.includes(id) ? l.closed.filter((x) => x !== id) : [...l.closed, id] }));
 // A moved card stays under the pointer: its neighbours trade places around it.
 const movedRef = useRef(null);
 const onMove = (id, dir) => {
  const card = bodyRef.current?.querySelector(`[data-side-card="${id}"]`);
  movedRef.current = card ? { id, top: card.getBoundingClientRect().top } : null;
  setLayout((l) => ({ ...l, order: moveCard(l.order, id, dir, order) }));
 };
 useLayoutEffect(() => {
  const m = movedRef.current;
  movedRef.current = null;
  const card = m && bodyRef.current?.querySelector(`[data-side-card="${m.id}"]`);
  if (card) bodyRef.current.scrollTop += card.getBoundingClientRect().top - m.top;
 }, [layout.order]);

 // ── Where am I in the panel / follow the presenter ──
 const onLocalRef = useRef(onLocal);
 onLocalRef.current = onLocal;
 const cardEls = () => [...(bodyRef.current?.querySelectorAll("[data-side-card]") || [])];
 useEffect(() => {
  const el = bodyRef.current;
  if (!el) return;
  let t = null;
  const report = () => {
   t = null;
   const top = el.scrollTop;
   const cards = cardEls();
   const cur = cards.find((c) => c.offsetTop + c.offsetHeight > top + 8) || cards[cards.length - 1];
   if (!cur) return;
   const off = Math.max(0, Math.min(1, (top - cur.offsetTop) / Math.max(1, cur.offsetHeight)));
   // The last cards can't always reach the top. At the bottom it's the
   // chip just tapped, when its card is one of those in view; else the last.
   const atEnd = top > 0 && top + el.clientHeight >= el.scrollHeight - 4;
   const picked = atEnd && pickedRef.current ? cards.find((c) => c.dataset.sideCard === pickedRef.current && c.offsetTop >= cur.offsetTop) : null;
   setActive((picked || (atEnd ? cards[cards.length - 1] : cur)).dataset.sideCard);
   onLocalRef.current?.({ card: cur.dataset.sideCard, off: Math.round(off * 1000) / 1000 });
  };
  const onScroll = () => { if (!t) t = setTimeout(report, 250); };
  // Scrolling by hand lets go of the tapped chip.
  const letGo = () => { pickedRef.current = null; };
  el.addEventListener("scroll", onScroll, { passive: true });
  el.addEventListener("wheel", letGo, { passive: true });
  el.addEventListener("touchmove", letGo, { passive: true });
  report();
  return () => {
   el.removeEventListener("scroll", onScroll);
   el.removeEventListener("wheel", letGo);
   el.removeEventListener("touchmove", letGo);
   if (t) clearTimeout(t);
  };
 }, []); // eslint-disable-line react-hooks/exhaustive-deps
 const scrollToCard = (id, off = 0, smooth = true) => {
  const el = bodyRef.current;
  const card = cardEls().find((c) => c.dataset.sideCard === id);
  if (!el || !card) return;
  el.scrollTo({ top: Math.max(0, card.offsetTop - 12 + off * card.offsetHeight), behavior: smooth ? "smooth" : "auto" });
 };
 useEffect(() => {
  if (follow?.card) scrollToCard(follow.card, follow.off || 0);
 }, [follow?.card, follow?.off]); // eslint-disable-line react-hooks/exhaustive-deps
 // Opened from a link at one card: unfold it and bring it to the top.
 useEffect(() => {
  if (!focus?.id) return;
  setLayout((l) => (l.closed.includes(focus.id) ? { ...l, closed: l.closed.filter((x) => x !== focus.id) } : l));
  pickedRef.current = focus.id;
  // Cards above it (the Fix & Flip workup) can still be growing on a fresh
  // open: aim again as the panel settles, unless the person has scrolled by hand.
  const ts = [60, 450, 1100].map((ms, i) => setTimeout(() => {
   if (pickedRef.current === focus.id) scrollToCard(focus.id, 0, i === 0);
  }, ms));
  return () => ts.forEach(clearTimeout);
 }, [focus?.at]); // eslint-disable-line react-hooks/exhaustive-deps
 // More chips than fit: keep the active one in sight.
 useEffect(() => {
  const row = chipsRef.current;
  const chip = row?.querySelector('[aria-pressed="true"]');
  if (!row || !chip) return;
  const left = chip.offsetLeft - 12, right = chip.offsetLeft + chip.offsetWidth + 12;
  if (left < row.scrollLeft) row.scrollTo({ left, behavior: "smooth" });
  else if (right > row.scrollLeft + row.clientWidth) row.scrollTo({ left: right - row.clientWidth, behavior: "smooth" });
 }, [active]);

 const startResize = (e) => {
  e.preventDefault();
  setDragging(true);
  const move = (ev) => setWidth(Math.min(SIDE_PANEL_MAX_W, Math.max(SIDE_PANEL_MIN_W, window.innerWidth - ev.clientX)));
  const up = () => {
   setDragging(false);
   window.removeEventListener("pointermove", move);
   window.removeEventListener("pointerup", up);
   setWidth((w) => { try { localStorage.setItem(SIDE_PANEL_W_KEY, String(w)); } catch { /* ignore */ } return w; });
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
 };

 // The panel's header continues the top bar: deep navy in light mode (both
 // brands), the old dark bar in dark mode.
 const H = darkMode
  ? { bg: T.card, text: T.text, sub: T.textTertiary, line: T.separator, chip: T.pillBg, chipText: T.textSecondary, on: T.cta || T.blue, onText: "#fff", btn: "transparent" }
  : { bg: "#0B2545", text: "#fff", sub: "rgba(255,255,255,0.72)", line: "rgba(255,255,255,0.14)", chip: "rgba(255,255,255,0.12)", chipText: "#fff", on: "#fff", onText: "#0B2545", btn: "rgba(255,255,255,0.1)" };

 const look = { T, darkMode, docked, closed, onFold, onMove, firstId: order[0], lastId: order[order.length - 1] };
 const label = labelOf(T);
 const fieldStyle = fieldOf(T);

 // ── Property tax ──
 const pctOf = (r, d = 4) => `${(r * 100).toFixed(d)}%`;
 const sup = tax.supplemental;
 const taxCard = (
  <Card id="tax" title="Property tax" sub={tax.place} jump={onJump ? () => onJump("tax") : null} jumpLabel="Go to property taxes in the Blueprint">
   {tax.breakdown ? (<>
    <Row l={isRefi ? "Home value" : "Sales price"}>{fmt2(tax.price).replace(/\.00$/, "")}</Row>
    {tax.exemption > 0 && <Row l="Homeowner exemption">{`−${fmt2(tax.exemption).replace(/\.00$/, "")}`}</Row>}
    <Row l="Taxable value">{fmt2(tax.taxable).replace(/\.00$/, "")}</Row>
    <Row l="Base tax rate">{pctOf(tax.rate)}</Row>
    <Row l="Base tax">{fmt2(tax.baseTax)}</Row>
    <Row l="Fixed assessments" last>{fmt2(tax.fixed)}</Row>
   </>) : null}
   <div style={{ display: "grid", gridTemplateColumns: tax.breakdown ? "repeat(3, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))", gap: 8, padding: "8px 14px", background: T.subFoot, borderTop: tax.breakdown ? `1px solid ${T.separator}` : "none" }}>
    <Stat k="Yearly" v={fmt2(tax.yearly)} />
    <Stat k="Monthly" v={fmt2(tax.monthly)} color={T.blue} />
    {tax.breakdown && <Stat k="Effective rate" v={pctOf(tax.effective)} />}
   </div>
   {tax.showSupplemental && (!readOnly || sup) && (<>
    <div style={{ borderTop: `1px solid ${T.cardBorder}` }}><Group>First year: supplemental bill</Group></div>
    <Row l="New yearly taxes">{fmt2(tax.yearly)}</Row>
    <Row l="Seller's current yearly taxes">
     {readOnly ? fmt2(notes.sellerTaxes) : (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: T.textTertiary }}>
       $<CentsInput aria-label="Seller's current yearly taxes" placeholder="From their tax bill"
        value={notes.sellerTaxes} onValue={(v) => setNote({ sellerTaxes: v })}
        style={{ ...fieldStyle, width: 128, textAlign: "right" }} />
      </span>
     )}
    </Row>
    {!readOnly && tax.bill && <TaxBillPull T={T} taxBill={tax.bill} isRefi={false} compact />}
    {readOnly && taxPaidText(notes.taxPaid) && <Row l="This year's bill">{taxPaidText(notes.taxPaid)}</Row>}
    {sup ? (<>
     <Row l="Supplemental owed" sub="first 12 months" strong>{fmt2(sup.total)}</Row>
     <Row l="Bill 1 of 2" sub="date set by the county">{fmt2(sup.each)}</Row>
     <Row l="Bill 2 of 2" sub="date set by the county" last>{fmt2(sup.each)}</Row>
     <div style={{ padding: "8px 14px", fontSize: 12, color: T.textSecondary, borderTop: `1px solid ${T.separator}` }}>
      An estimate. Not part of the monthly escrow payment: the county mails these bills to the owner.
     </div>
    </>) : (
     <div style={{ padding: "8px 14px", fontSize: 12, color: T.textSecondary }}>
      Add the seller's yearly tax bill to estimate the supplemental bill the county sends in the first year.
     </div>
    )}
   </>)}
   {onOpenRates && (
    <button type="button" onClick={onOpenRates}
     style={{ width: "100%", display: "flex", alignItems: "center", gap: 8, border: "none", borderTop: `1px solid ${T.separator}`, background: T.card, padding: "9px 14px", textAlign: "left", fontFamily: FONT, fontSize: 13, fontWeight: 600, color: T.blue, cursor: "pointer" }}>
     <span style={{ flex: 1 }}>All cities' rates</span>
     <Icon name="chevron-right" size={14} />
    </button>
   )}
  </Card>
 );

 // ── Escrow account ──
 const sch = escrow.schedule;
 const cols = "44px minmax(0, 1fr) minmax(0, 1.1fr) minmax(0, 1.15fr) 34px";
 const escrowCard = (
  <Card id="escrow" title="Escrow account" sub={escrow.on ? "first 12 payments" : ""} jump={onJump ? () => onJump("escrow") : null} jumpLabel="Go to initial escrow in Closing Costs">
   {!escrow.on ? (
    <div style={{ padding: "10px 14px", color: T.textSecondary }}>No escrow account: taxes and insurance are paid directly, not through the monthly payment.</div>
   ) : (<>
    {escrow.taxOn
     ? <Row l="Tax installments" sub={california ? "Dec 10, Apr 10" : "assumed Dec and Apr"}>{`${fmt2(sch.annualTax / 2)} each`}</Row>
     : <Row l="Property taxes"><span style={{ color: T.textTertiary, fontWeight: 500 }}>Not escrowed</span></Row>}
    {escrow.insOn
     ? <Row l="Homeowner's insurance" sub={`yearly, ${MONTHS[sch.insMonthIdx]}`} last>{fmt2(sch.annualIns)}</Row>
     : <Row l="Homeowner's insurance" last><span style={{ color: T.textTertiary, fontWeight: 500 }}>Not escrowed</span></Row>}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, padding: "8px 14px", background: T.subFoot, borderTop: `1px solid ${T.separator}`, borderBottom: `1px solid ${T.separator}` }}>
     <Stat k="Monthly deposit" v={fmt2(sch.monthlyDeposit)} />
     <Stat k="Starting balance" v={fmt2(sch.startingBalance)} />
    </div>
    <div style={{ display: "grid", gridTemplateColumns: cols, columnGap: 6, alignItems: "center", padding: "5px 14px", borderBottom: `1px solid ${T.separator}`, ...label, fontSize: 9 }}>
     <span>Month</span>
     <span style={{ textAlign: "right" }}>Deposit</span>
     <span style={{ textAlign: "right" }}>Paid out</span>
     <span style={{ textAlign: "right" }}>Balance</span>
     <span />
    </div>
    {sch.rows.map((r, i) => {
     const low = i === sch.lowIdx;
     return (
      <div key={i} style={{ display: "grid", gridTemplateColumns: cols, columnGap: 6, alignItems: "center", padding: "4px 14px", fontSize: 12, borderBottom: `1px solid ${T.separator}`, background: low ? `${T.orange}1F` : "transparent" }}>
       <span style={{ fontWeight: 600, color: T.text }}>{MONTHS[r.monthIdx].slice(0, 3)}</span>
       <span style={{ textAlign: "right", color: T.textSecondary }}>{fmt2(r.deposit)}</span>
       <span style={{ textAlign: "right", fontWeight: 700, color: T.text }}>{r.disbursement > 0 ? fmt2(r.disbursement) : ""}</span>
       <span style={{ textAlign: "right", fontWeight: low ? 800 : 600, color: T.text }}>{fmt2(r.balance)}</span>
       <span aria-hidden="true" style={{ display: "block", height: 6, borderRadius: 3, background: T.ringTrack, overflow: "hidden" }}>
        <span style={{ display: "block", height: 6, borderRadius: 3, width: `${sch.peak > 0 ? Math.max(0, Math.round((r.balance / sch.peak) * 100)) : 0}%`, background: low ? T.orange : T.blue }} />
       </span>
      </div>
     );
    })}
    <div style={{ padding: "8px 14px", fontSize: 12, color: T.textSecondary }}>
     Lowest balance: {fmt2(sch.rows[sch.lowIdx].balance)} in {MONTHS[sch.rows[sch.lowIdx].monthIdx]}. Deposits start with the first payment.
    </div>
   </>)}
  </Card>
 );

 // ── Mortgage insurance ──
 const fmt0 = (v) => fmt2(Math.round(Number(v) || 0)).replace(/\.00$/, "");   // whole dollars
 const pad = { padding: "10px 14px", color: T.textSecondary };
 const miCols = "minmax(0, 0.8fr) minmax(0, 1.2fr) minmax(0, 0.9fr) minmax(0, 1fr)";
 const miCard = (
  <Card id="mi" title={mi.kind === "mip" ? "FHA mortgage insurance" : mi.kind === "usda" ? "USDA annual fee" : "Mortgage insurance"} sub={mi.kind === "pmi" ? "PMI" : ""}
   jump={onJump ? () => onJump("mi") : null} jumpLabel="Go to the monthly payment in the Blueprint">
   {mi.kind === "none" ? <div style={pad}>{mi.why}</div> : (<>
    <Row l="Loan amount">{fmt0(mi.loan)}</Row>
    <Row l="Loan to value">{pctOf(mi.ltv, 2)}</Row>
    {mi.kind === "pmi" && <Row l="Credit score" sub={mi.ficoNote}>{mi.fico}</Row>}
    <Row l={mi.kind === "pmi" ? "PMI rate" : "Yearly rate"} sub={mi.rateNote} last>{pctOf(mi.rate, 2)}</Row>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, padding: "8px 14px", background: T.subFoot, borderTop: `1px solid ${T.separator}` }}>
     <Stat k="Monthly" v={fmt2(mi.monthly)} color={T.blue} />
     <Stat k="Yearly" v={fmt2(mi.monthly * 12)} />
    </div>
    {mi.byDown && (<>
     <div style={{ borderTop: `1px solid ${T.cardBorder}` }}><Group>PMI by down payment</Group></div>
     <div style={{ display: "grid", gridTemplateColumns: miCols, columnGap: 6, padding: "4px 14px", borderBottom: `1px solid ${T.separator}`, ...label, fontSize: 9 }}>
      <span>Down</span><span style={{ textAlign: "right" }}>Loan</span><span style={{ textAlign: "right" }}>Rate</span><span style={{ textAlign: "right" }}>Monthly</span>
     </div>
     {mi.byDown.map((r, i) => {
      const cur = r.downPct === mi.curDown;
      return (
       <div key={r.downPct} style={{ display: "grid", gridTemplateColumns: miCols, columnGap: 6, alignItems: "center", padding: "5px 14px", fontSize: 12, borderBottom: i === mi.byDown.length - 1 ? "none" : `1px solid ${T.separator}`, background: cur ? `${T.blue}14` : "transparent", fontWeight: cur ? 800 : 500 }}>
        <span style={{ color: T.text }}>{r.downPct}%</span>
        <span style={{ textAlign: "right", color: T.textSecondary }}>{fmt0(r.loan)}</span>
        <span style={{ textAlign: "right", color: T.textSecondary }}>{r.rate > 0 ? pctOf(r.rate, 2) : ""}</span>
        <span style={{ textAlign: "right", color: T.text, fontWeight: cur ? 800 : 700 }}>{r.rate > 0 ? fmt2(r.monthly) : "None"}</span>
       </div>
      );
     })}
    </>)}
    {mi.drop && (mi.drop.at80 || mi.drop.at78) && (<>
     <div style={{ borderTop: `1px solid ${T.cardBorder}` }}><Group>When it comes off</Group></div>
     {mi.drop.at80 && <Row l="You can ask to drop it" sub="at 80% of the value">{mi.drop.at80.date ? fmtMonth(mi.drop.at80.date) : yearsIn(mi.drop.at80.n)}</Row>}
     {mi.drop.at78 && <Row l="Ends on its own" sub="at 78%" last>{mi.drop.at78.date ? fmtMonth(mi.drop.at78.date) : yearsIn(mi.drop.at78.n)}</Row>}
     <div style={{ padding: "8px 14px", fontSize: 12, color: T.textSecondary, borderTop: `1px solid ${T.separator}` }}>
      On the regular payment schedule. Extra principal or a new appraisal can get there sooner.
     </div>
    </>)}
    {mi.lifeNote && <div style={{ padding: "8px 14px", fontSize: 12, color: T.textSecondary, borderTop: `1px solid ${T.separator}` }}>{mi.lifeNote}</div>}
    {mi.removal && (<>
     <div style={{ borderTop: `1px solid ${T.cardBorder}` }}><Group>{mi.kind === "pmi" ? "The removal rules" : "How it comes off"}</Group></div>
     {mi.removal.rules.map((r, k) => (
      <div key={k} style={{ padding: "6px 14px", borderTop: k ? `1px solid ${T.separator}` : "none" }}>
       <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{r.head}{r.common && <span style={{ marginLeft: 6, fontFamily: MONO, fontSize: 9, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: T.green, border: `1px solid ${T.green}66`, borderRadius: 9999, padding: "1px 6px", verticalAlign: "1px" }}>Most common</span>}</div>
       <div style={{ fontSize: 11.5, color: T.textSecondary, lineHeight: 1.45, marginTop: 1 }}>{r.body}</div>
      </div>
     ))}
    </>)}
   </>)}
  </Card>
 );

 // ── Dates ──
 const byId = (list, id) => list.find((r) => r.id === id);
 const shown = (r) => (r?.date ? fmtDay(r.date) : <Empty />);
 const closingRow = byId(dates.contract, "coe");
 const closingField = readOnly || !setClosing ? shown(closingRow) : (
  <DateField aria={isRefi ? "Closing date" : "Close of escrow date"} value={closingRow?.date ? toYmd(closingRow.date) : ""}
   onChange={(v) => { const d = parseYmd(v); if (d) setClosing(d); }} />
 );
 const afterRows = dates.after;
 const datesCard = (
  <Card id="dates" title="Dates" sub={isRefi ? "closing, lock, first payment" : "contract, lock, first payment"}>
   {isRefi ? (<>
    <Group>Closing</Group>
    <Row l="Closing">{closingField}</Row>
   </>) : (<>
    <Group>Contract</Group>
    <Row l="Ratified">
     {readOnly ? shown(byId(dates.contract, "ratified")) : <DateField aria="Contract ratified date" value={notes.ratified} onChange={(v) => setNote({ ratified: v })} />}
    </Row>
    <Row l="Appraisal contingency" sub={readOnly ? `${notes.apprDays} days` : null}>
     {!readOnly && <DaysField aria="Appraisal contingency days" value={notes.apprDays} onChange={(n) => setNote({ apprDays: n })} />}
     {shown(byId(dates.contract, "appr"))}
    </Row>
    <Row l="Loan contingency" sub={readOnly ? `${notes.loanDays} days` : null}>
     {!readOnly && <DaysField aria="Loan contingency days" value={notes.loanDays} onChange={(n) => setNote({ loanDays: n })} />}
     {shown(byId(dates.contract, "loan"))}
    </Row>
    <Row l="Close of escrow" sub={closingRow?.days != null ? `${closingRow.days} days` : null}>{closingField}</Row>
   </>)}
   <Group>Rate lock</Group>
   <Row l="Locked">
    {readOnly || ariveLock?.on ? shown(byId(dates.lock, "locked")) : <DateField aria="Rate locked date" value={notes.lockDate} onChange={(v) => setNote({ lockDate: v })} />}
   </Row>
   <Row l="Lock expires" sub={readOnly || ariveLock?.on ? `${notes.lockDays} days` : null} strong>
    {!readOnly && !ariveLock?.on && <DaysField aria="Lock period in days" value={notes.lockDays} onChange={(n) => setNote({ lockDays: n })} />}
    {shown(byId(dates.lock, "expires"))}
   </Row>
   {!readOnly && ariveLock?.has && (
    <div style={{ padding: "2px 14px 8px", fontSize: 12, color: T.textTertiary }}>
     {ariveLock.on ? "From Arive. " : "Arive has this lock too. "}
     <button type="button" onClick={() => ariveLock.use(!ariveLock.on)} style={{ background: "none", border: "none", padding: "4px 0", cursor: "pointer", color: T.blue, fontWeight: 600, fontSize: 12, fontFamily: FONT }}>{ariveLock.on ? "Type them instead" : "Use Arive's dates"}</button>
    </div>
   )}
   {dates.lockShort > 0 && Note && (
    <div style={{ padding: "8px 12px 2px" }}>
     <Note label="Rate lock · short" color={T.orange} title="The lock runs out before closing" style={{ marginBottom: 0 }}>
      It expires {dates.lockShort} day{dates.lockShort === 1 ? "" : "s"} before {isRefi ? "closing" : "close of escrow"}. Extend the lock or move closing up.
     </Note>
    </div>
   )}
   {afterRows.length > 0 && (<>
    <Group>After closing</Group>
    {afterRows.map((r, i) => (
     <Row key={r.id} l={r.label} sub={r.sub} last={i === afterRows.length - 1 && !dates.next}>{fmtDay(r.date)}</Row>
    ))}
   </>)}
   {dates.next && (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 14px", background: T.subFoot, fontWeight: 700 }}>
     <span style={{ color: T.text }}>Next up</span>
     <span style={{ color: T.blue, textAlign: "right" }}>{dates.next.label}, {inDays(dates.next.days)}</span>
    </div>
   )}
  </Card>
 );

 // ── Assets ──
 const quiet = (t) => <span style={{ color: T.textTertiary, fontWeight: 500 }}>{t}</span>;
 const covered = (gap) => (gap >= 0
  ? <span style={{ color: T.green }}>Covered</span>
  : <span style={{ color: T.orange }}>{`Short ${fmt0(-gap)}`}</span>);
 const assetCols = "minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr)";
 const hasAssets = assets.rows.length > 0 || assets.saleProceeds > 0;
 const assetsCard = (
  <Card id="assets" title="Assets" sub={assets.rows.length ? `${assets.rows.length} account${assets.rows.length === 1 ? "" : "s"}` : ""}
   jump={onJump ? () => onJump("assets") : null} jumpLabel="Go to Assets in the Blueprint">
   {!hasAssets ? (
    <div style={pad}>No accounts entered yet. Add them under Assets to see what covers closing and reserves.</div>
   ) : (<>
    <div style={{ display: "grid", gridTemplateColumns: assetCols, columnGap: 6, padding: "5px 14px", borderBottom: `1px solid ${T.separator}`, ...label, fontSize: 9 }}>
     <span>Account</span><span style={{ textAlign: "right" }}>Value</span><span style={{ textAlign: "right" }}>For closing</span>
    </div>
    {assets.rows.map((r) => (
     <div key={r.id} style={{ display: "grid", gridTemplateColumns: assetCols, columnGap: 6, alignItems: "center", padding: "5px 14px", fontSize: 12.5, borderBottom: `1px solid ${T.separator}` }}>
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: T.text, fontWeight: 600 }}>
       {r.name}{r.type && r.type !== r.name ? <span style={{ color: T.textTertiary, fontWeight: 500, fontSize: 11.5 }}> {r.type}</span> : null}
      </span>
      <span style={{ textAlign: "right", color: T.textSecondary }}>{fmt0(r.value)}</span>
      <span style={{ textAlign: "right", fontWeight: 700, color: T.text }}>{r.forClosing > 0 ? fmt0(r.forClosing) : ""}</span>
     </div>
    ))}
    {assets.saleProceeds > 0 && (
     <div style={{ display: "grid", gridTemplateColumns: assetCols, columnGap: 6, alignItems: "center", padding: "5px 14px", fontSize: 12.5, borderBottom: `1px solid ${T.separator}` }}>
      <span style={{ color: T.text, fontWeight: 600 }}>Sale proceeds <span style={{ color: T.textTertiary, fontWeight: 500, fontSize: 11.5 }}>home being sold</span></span>
      <span style={{ textAlign: "right", color: T.textSecondary }}>{fmt0(assets.saleProceeds)}</span>
      <span style={{ textAlign: "right", fontWeight: 700, color: T.text }}>{fmt0(assets.saleProceeds)}</span>
     </div>
    )}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, padding: "8px 14px", background: T.subFoot, borderBottom: `1px solid ${T.separator}` }}>
     <Stat k="Total" v={fmt0(assets.total)} />
     <Stat k="For closing" v={fmt0(assets.forClosing)} color={T.blue} />
     <Stat k="Reserves counted" v={fmt0(assets.reserves)} />
    </div>
    <Row l="Cash to close" sub={assets.need > 0 ? `needs ${fmt0(assets.need)}` : null}>
     {assets.need <= 0 ? quiet("None needed") : assets.forClosing <= 0 ? quiet("Nothing marked for closing") : covered(assets.forClosing - assets.need)}
    </Row>
    <Row l="Reserves" sub={assets.reserveMonths > 0 ? `${assets.reserveMonths} months, ${fmt0(assets.reservesReq)}` : null} last>
     {assets.reserveMonths <= 0 ? quiet("None required") : assets.reserves <= 0 ? quiet("None counted yet") : covered(assets.reserves - assets.reservesReq)}
    </Row>
   </>)}
  </Card>
 );

 // ── Loan notes: the Notes tab's page, read here, edited there ──
 const notesCard = loanNotes ? (
  <Card id="notes" title="Loan notes" tag={loanNotes.mine ? (loanNotes.visible ? "shared" : "private") : undefined}
   jump={loanNotes.onOpen || null} jumpLabel="Open the Notes page">
   {loanNotes.status === "loading" ? <div style={pad}>Loading notes…</div>
    : loanNotes.status === "error" ? <div style={pad}>The notes didn't load. Open the Notes page to try again.</div>
    : loanNotes.blocks.length === 0 ? <div style={pad}>No notes on this scenario yet.</div>
    : loanNotes.blocks.map((b, i) => (
     <div key={b.id || i} style={{ padding: "8px 14px", borderBottom: i === loanNotes.blocks.length - 1 ? "none" : `1px solid ${T.separator}` }}>
      {b.type === "image" ? (<>
       {loanNotes.images[b.image]
        ? <img src={loanNotes.images[b.image]} alt={b.caption || "Screenshot"} style={{ display: "block", maxWidth: "100%", height: "auto", borderRadius: 8, border: `1px solid ${T.separator}` }} />
        : quiet("Screenshot (open Notes to see it)")}
       {b.caption ? <div style={{ fontSize: 12, color: T.textSecondary, marginTop: 4 }}>{b.caption}</div> : null}
      </>) : b.type === "calc" ? (() => {
       const res = evalCalcLines(b.text, loanNotes.vars);
       return String(b.text || "").split("\n").map((line, j) => (line.trim() ? (
        <div key={j} style={{ display: "flex", justifyContent: "space-between", gap: 12, minHeight: 20 }}>
         <span style={{ color: T.textSecondary, minWidth: 0, overflowWrap: "anywhere" }}>{line}</span>
         <span style={{ fontWeight: 700, color: res[j]?.error ? T.orange : T.text, whiteSpace: "nowrap" }}>{res[j]?.error ? "?" : formatCalc(res[j]?.value, res[j]?.kind)}</span>
        </div>
       ) : null));
      })() : (
       <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", color: T.text }}>{b.text}</div>
      )}
     </div>
    ))}
   {loanNotes.onAdd && loanNotes.status === "ready" && <QuickNote onAdd={loanNotes.onAdd} />}
  </Card>
 ) : null;

 // ── Income: what counts toward qualifying ──
 const pct1 = (r) => `${Number((r * 100).toFixed(1))}%`;
 const smallPrint = { padding: "8px 14px", fontSize: 12, color: T.textSecondary };
 const hasIncome = income.monthly > 0 || income.rows.length > 0;
 const incomeCard = (
  <Card id="income" title="Income" sub="used to qualify" jump={onJump ? () => onJump("income") : null} jumpLabel="Go to Income in the Blueprint">
   {!hasIncome ? (
    <div style={pad}>No income entered yet. Add it under Income to see what counts toward qualifying.</div>
   ) : (<>
    {income.rows.map((r) => (
     <Row key={r.id} l={r.source || r.payType || "Income"}
      sub={[income.showWho ? r.who : "", r.source ? r.payType : "", INCOME_METHOD[r.method]].filter(Boolean).join(", ")}>
      {fmt2(r.monthly)}
     </Row>
    ))}
    {income.other > 0 && <Row l="Other income">{fmt2(income.other)}</Row>}
    {income.rental > 0 && <Row l="Rental income" sub="the part that counts">{fmt2(income.rental)}</Row>}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, padding: "8px 14px", background: T.subFoot, borderBottom: income.dti ? `1px solid ${T.separator}` : "none" }}>
     <Stat k="Monthly" v={fmt2(income.monthly)} color={T.blue} />
     <Stat k="Yearly" v={fmt0(income.monthly * 12)} />
    </div>
    {income.dti ? (<>
     <Row l="Housing and debts" sub="each month">{fmt2(income.dti.payments)}</Row>
     <Row l="Debt to income" sub={`limit ${pct1(income.dti.max)}`} last>
      <span style={{ color: income.dti.ratio <= income.dti.max ? T.green : T.orange }}>{pct1(income.dti.ratio)}</span>
     </Row>
    </>) : income.qualNote ? <div style={{ ...smallPrint, borderTop: `1px solid ${T.separator}` }}>{income.qualNote}</div> : null}
   </>)}
  </Card>
 );

 // ── Area median income: the limit behind HomeReady's 3% down ──
 const amiGap = ami.limit - ami.income;
 const amiCard = (
  <Card id="ami" title="Area median income" sub={ami.county ? `${ami.county} County` : ""} jump={onJump ? () => onJump("ami") : null} jumpLabel="Go to Income in the Blueprint">
   {ami.ami <= 0 ? (
    <div style={pad}>{!ami.county ? "Pick the property's county to see its area median income."
     : ami.split ? `${ami.county} County is split between two income areas, so the limit depends on the address. Look the address up in Fannie Mae's Area Median Income Lookup Tool.`
     : `No area median income on file for ${ami.county} County.`}</div>
   ) : (<>
    <Row l="Area median income" sub={ami.year ? `FHFA ${ami.year}` : null}>{fmt0(ami.ami)}</Row>
    <Row l="80% of the median" sub="HomeReady limit" strong>{fmt0(ami.limit)}</Row>
    <Row l="Limit per month">{fmt0(ami.limit / 12)}</Row>
    {ami.fthbLimit > 0 && (
     <Row l={`${ami.fthbPct}% of the median`} sub={ami.highCost ? "first-time buyer pricing, high-cost county" : "first-time buyer pricing"}>{fmt0(ami.fthbLimit)}</Row>
    )}
    <Row l="Qualifying income" sub={ami.income > 0 ? `${Math.round((ami.income / ami.ami) * 100)}% of the median` : null} last>
     {ami.income > 0 ? fmt0(ami.income) : quiet("Not entered")}
    </Row>
    {ami.income > 0 && (
     <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 14px", background: T.subFoot, borderTop: `1px solid ${T.separator}`, fontWeight: 700 }}>
      <span style={{ color: T.text }}>{amiGap >= 0 ? "Under the limit" : "Over the limit"}</span>
      <span style={{ color: amiGap >= 0 ? T.green : T.orange }}>{`by ${fmt0(Math.abs(amiGap))}`}</span>
     </div>
    )}
    <div style={{ ...smallPrint, borderTop: `1px solid ${T.separator}` }}>
     {!ami.eligible ? `HomeReady's 3% down doesn't apply to this loan. ${ami.why || ""}`
      : ami.path === "fthb" ? (ami.under ? "3% down is open two ways: as a first-time buyer, and through HomeReady." : "3% down is open as a first-time buyer, which has no income limit.")
      : ami.path === "homeready" ? "3% down is open through HomeReady. Only income used to qualify counts toward the limit."
      : ami.income > 0 ? "Over the limit and not a first-time buyer, so the minimum down payment is 5%. Only income used to qualify counts, so leaving out a bonus or RSUs can bring it under."
      : "Enter income to see whether HomeReady's 3% down is open."}
    </div>
   </>)}
  </Card>
 );

 // ── Seller net: only when a home is being sold ──
 const minus = (v) => (v > 0 ? `−${fmt0(v)}` : fmt0(0));
 const signed = (v) => (v < 0 ? `−${fmt0(-v)}` : fmt0(v));
 const sellerCard = seller ? (
  <Card id="seller" title="Seller net" sub="home being sold" jump={onJump ? () => onJump("seller") : null} jumpLabel="Go to Seller Net in the Blueprint">
   <Row l="Sale price">{fmt0(seller.price)}</Row>
   <Row l="Mortgage payoff">{minus(seller.payoff)}</Row>
   <Row l="Commission" sub={`${seller.commissionPct}%`}>{minus(seller.commission)}</Row>
   <Row l="Transfer tax">{minus(seller.transferTax)}</Row>
   <Row l="Escrow and title">{minus(seller.escrowTitle)}</Row>
   <Row l="Other fees">{minus(seller.other)}</Row>
   {seller.credit > 0 && <Row l="Credit to the buyer">{minus(seller.credit)}</Row>}
   {seller.proration !== 0 && <Row l="Tax proration">{signed(-seller.proration)}</Row>}
   <Row l="Net proceeds" sub={seller.gainsTax > 0 ? "before tax" : null} strong>{signed(seller.net)}</Row>
   {seller.gainsTax > 0 && <Row l="Capital gains tax" sub="estimate">{minus(seller.gainsTax)}</Row>}
   <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, padding: "8px 14px", background: T.subFoot }}>
    <Stat k="Selling costs" v={fmt0(seller.costs)} />
    <Stat k={seller.netAfterTax >= 0 ? "You keep" : "Shortfall"} v={signed(seller.netAfterTax)} color={seller.netAfterTax >= 0 ? T.green : T.orange} />
   </div>
   {seller.toPurchase > 0 && (
    <div style={{ ...smallPrint, borderTop: `1px solid ${T.separator}` }}>
     Counted under Assets as {fmt0(seller.toPurchase)} toward closing.
    </div>
   )}
  </Card>
 ) : null;

 // ── Fix & Flip workup ──
 const flipCard = flip ? (
  <Card id="flip" title="Fix & Flip workup" sub={flip.sub || ""} jump={onJump ? () => onJump("flip") : null} jumpLabel="Go to the Fix & Flip section in the Blueprint">
   <FlipWorkup T={T} {...flip} />
  </Card>
 ) : null;

 // ── Calculator ──
 const calcCard = sheet ? (
  <Card id="calc" title="Calculator" sub="add, subtract, multiply, divide">
   <Sheet cells={sheet.cells} vars={sheet.vars} readOnly={!sheet.onSet} onSet={sheet.onSet} onClear={sheet.onClear} />
  </Card>
 ) : null;
 // ── Home insurance: the Department of Insurance's ZIP figures and CAL
 // FIRE's zone at the address (lib/homeInsurance.js), and FEMA's flood zone
 // there (lib/floodZone.js). California only.
 const insCard = insurance ? (() => {
  const { area, coverage, setCoverage, onUse, monthly } = insurance;
  const { ins, fire, fireLoading, flood, floodError, floodLoading, hasAddress, verdict, lastYear, nrYear, stateNr } = area;
  const trend = insuranceTrendPct(ins);
  const hi = highRiskPct(ins);
  const estBase = estimateForCoverage(ins, coverage);
  // 2023 figures: the headline and the estimate carry the assumed increase.
  const today = upliftAmount(ins.avg, insUplift);
  const est = estBase ? upliftAmount(estBase, insUplift) : null;
  const ys = Object.keys(ins.byYear).map(Number).sort((a, b) => a - b);
  const vals = ys.map((y) => ins.byYear[y]);
  const lo = Math.min(...vals) * 0.92, top = Math.max(...vals) * 1.02;
  const W = 260, Hh = 34;
  const pts = vals.map((v, i) => [4 + (i * (W - 8)) / Math.max(1, vals.length - 1), Hh - 4 - ((v - lo) / Math.max(1, top - lo)) * (Hh - 8)]);
  const vColor = verdict ? (verdict.level === "hard" ? T.red : verdict.level === "shop" ? T.orange : T.green) : T.textTertiary;
  const RISK = [T.green, `${T.green}99`, T.orange, `${T.red}cc`, T.red];
  // Whole dollars a month, so the box reads what the button said.
  const useBtn = (yr) => onUse && Math.abs((monthly || 0) - Math.round(yr / 12)) >= 1 ? (
   <button type="button" onClick={() => onUse(Math.round(yr / 12) * 12)} title="Put this in Payment Breakdown's Insurance box"
    style={{ border: `1px solid ${T.blue}`, background: "none", color: T.blue, borderRadius: 9999, padding: "2px 10px", fontFamily: FONT, fontSize: 11, fontWeight: 600, cursor: "pointer" }}>
    Use {fmt0(yr / 12)}/mo
   </button>
  ) : null;
  const link = { color: T.blue, fontWeight: 600, textDecoration: "none" };
  return (
   <Card id="ins" title="Home insurance" sub={`ZIP ${ins.zip}`}>
    <div style={{ padding: "10px 14px 4px" }}>
     <div style={label}>Estimated today</div>
     <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
      <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em", color: T.text }}>{fmt0(today)}</span>
      <span style={{ color: T.textSecondary }}>/yr · {fmt0(today / 12)}/mo</span>
      <span style={{ marginLeft: "auto" }}>{useBtn(today)}</span>
     </div>
     <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.6, marginTop: 2 }}>
      The {lastYear} average was <b style={{ color: T.text }}>{fmt0(ins.avg)}</b>. Assumes premiums are up <UpliftBox T={T} pct={insUplift} setPct={setInsUplift} year={lastYear} /> since.
     </div>
     {vals.length > 1 && (
      <svg width="100%" viewBox={`0 0 ${W} ${Hh + 12}`} role="img" aria-label={`Average premium ${ys[0]} to ${ys[ys.length - 1]}`} style={{ display: "block", margin: "6px 0 0" }}>
       <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={T.blue} strokeWidth="2" />
       {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === pts.length - 1 ? 3 : 1.8} fill={T.blue} />)}
       <text x="2" y={Hh + 10} fontSize="9" fill={T.textTertiary}>{ys[0]} {fmt0(vals[0])}</text>
       <text x={W - 2} y={Hh + 10} fontSize="9" fill={T.textTertiary} textAnchor="end">{ys[ys.length - 1]} {fmt0(vals[vals.length - 1])}</text>
      </svg>
     )}
    </div>
    {trend && <Row l={`Since ${trend.from}`}>{trend.pct >= 0 ? `+${trend.pct}%` : `${trend.pct}%`}</Row>}
    <Row l="Insured homes" sub={`${lastYear}`}>{ins.homes.toLocaleString("en-US")}</Row>
    <Row l="Average dwelling coverage">{fmt0(ins.coverage)}</Row>
    <div style={{ borderTop: `1px solid ${T.cardBorder}` }}><Group>This home</Group></div>
    <Row l="Dwelling coverage" sub="rebuild cost">
     {!setCoverage ? (coverage ? fmt0(coverage) : quiet("Not entered")) : (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: T.textTertiary }}>
       $<input type="text" inputMode="numeric" aria-label="Dwelling coverage" placeholder="From the quote"
        value={coverage ? Math.round(coverage).toLocaleString("en-US") : ""}
        onChange={(e) => { const raw = e.target.value.replace(/[^0-9]/g, ""); keepCaret(e.target); setCoverage(raw === "" ? null : Number(raw)); }}
        style={{ ...fieldStyle, width: 128, textAlign: "right" }} />
      </span>
     )}
    </Row>
    {est ? (
     <Row l={`At ${fmt2(ins.per1k)} per $1,000`} sub={insUplift > 0 ? `plus ${insUplift}%` : undefined} strong>
      {fmt0(est)}/yr {useBtn(est)}
     </Row>
    ) : (
     <div style={{ ...smallPrint, paddingTop: 4 }}>Homes here run about {fmt2(ins.per1k)} a year per $1,000 of dwelling coverage. Type the coverage to scale it to this home.</div>
    )}
    <Row l="CAL FIRE zone" sub="at the address">
     {fire ? (
      <span style={{ fontSize: 11, fontWeight: 700, borderRadius: 9999, padding: "2px 9px", color: fire.zone === 0 ? T.textSecondary : fire.zone === 1 ? T.orange : T.red, background: fire.zone === 0 ? T.subFoot : `${fire.zone === 1 ? T.orange : T.red}18` }}>{fire.label}</span>
     ) : fireLoading ? quiet("Checking") : hasAddress ? quiet("Couldn't place the address") : quiet("Add the street address")}
    </Row>
    <Row l="FEMA flood zone" sub="at the address" last={!!flood?.text}>
     {flood ? (
      <span style={{ fontSize: 11, fontWeight: 700, borderRadius: 9999, padding: "2px 9px", whiteSpace: "nowrap", color: floodColor(T, flood.tone), background: flood.tone === "high" || flood.tone === "watch" ? `${floodColor(T, flood.tone)}18` : T.subFoot }}>{flood.label}</span>
     ) : floodLoading ? quiet("Checking") : floodError === "not_found" ? quiet("Couldn't place the address") : hasAddress ? quiet("FEMA didn't answer") : quiet("Add the street address")}
    </Row>
    {flood?.text && (
     <div style={{ ...smallPrint, paddingTop: 0, borderBottom: `1px solid ${T.separator}` }}>{flood.text}</div>
    )}
    {ins.risk && (
     <div style={{ padding: "8px 14px", borderBottom: `1px solid ${T.separator}` }}>
      <div style={{ color: T.textSecondary, marginBottom: 6 }}>How insurers score wildfire risk here</div>
      <div style={{ display: "flex", height: 9, borderRadius: 5, overflow: "hidden", background: T.subFoot }}>
       {ins.risk.map((p, i) => p > 0 ? <span key={i} title={`${["Negligible", "Low", "Moderate", "High", "Extreme"][i]} ${p}%`} style={{ width: `${p}%`, background: RISK[i] }} /> : null)}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, color: T.textTertiary, marginTop: 4 }}>
       <span>Negligible + low {ins.risk[0] + ins.risk[1]}%</span><span>Moderate {ins.risk[2]}%</span>
       <span style={{ color: hi >= 10 ? T.red : T.textTertiary, fontWeight: hi >= 10 ? 700 : 500 }}>High + extreme {hi}%</span>
      </div>
     </div>
    )}
    {ins.nonRenewed != null && <Row l="Policies not renewed" sub={`${nrYear}`} last={!verdict}>{ins.nonRenewed}%<span style={{ color: T.textTertiary, fontWeight: 500 }}>CA {stateNr}%</span></Row>}
    {verdict && (
     <div style={{ margin: "10px 12px 4px", padding: "9px 11px", borderRadius: 10, background: `${vColor}14`, border: `1px solid ${vColor}33`, fontSize: 12, color: T.text, lineHeight: 1.45 }}>
      <div style={{ fontWeight: 800, color: vColor, marginBottom: 2 }}>{verdict.label}</div>
      {verdict.text}
     </div>
    )}
    <div style={{ ...smallPrint, display: "flex", flexWrap: "wrap", gap: "4px 14px" }}>
     {/* The public ZIP map, opened on this ZIP in the panel the tax site uses (it sits over Side Notes); a new tab where it can't be framed (the phone app). */}
     <a href={SEO_ORIGIN + caInsurancePath(ins.zip)} target="_blank" rel="noopener noreferrer" style={{ ...link, fontWeight: 700 }}
      onClick={(e) => { if (canFrameTaxSite()) { e.preventDefault(); openTaxSitePanel("ins"); } }}>See {ins.zip} on the insurance map</a>
     <a href="https://osfm.fire.ca.gov/fhsz" target="_blank" rel="noopener noreferrer" style={link}>CAL FIRE hazard map</a>
     <a href="https://msc.fema.gov/portal/search" target="_blank" rel="noopener noreferrer" style={link}>FEMA flood map</a>
     <a href="https://www.insurance.ca.gov/01-consumers/200-wrr/Safer-from-Wildfires.cfm" target="_blank" rel="noopener noreferrer" style={link}>Wildfire discounts</a>
     {verdict?.level === "hard" && <a href="https://www.cfpnet.com/" target="_blank" rel="noopener noreferrer" style={link}>FAIR Plan</a>}
    </div>
    <div style={{ ...smallPrint, paddingTop: 0, fontSize: 11, color: T.textTertiary }}>
     California Department of Insurance ZIP figures ({lastYear}, the latest released; admitted insurers, no FAIR Plan), CAL FIRE hazard zones and FEMA's flood map. The zones are read at the street address, not the building. Premiums have risen since: the increase added here is an assumption you can change, and a quote is the real number.
    </div>
   </Card>
  );
 })() : null;
 const cardOf = { notes: notesCard, flip: flipCard, tax: taxCard, ins: insCard, escrow: escrowCard, mi: miCard, dates: datesCard, assets: assetsCard, income: incomeCard, ami: amiCard, seller: sellerCard, calc: calcCard };
 const pickChip = (id) => {
  pickedRef.current = id;
  setActive(id);
  if (closed.has(id)) onFold(id);
  requestAnimationFrame(() => scrollToCard(id));
 };

 const panel = (
  <aside aria-label="Side Notes" data-side-notes=""
   style={{ position: "fixed", top: docked ? "var(--bp-header-h, 96px)" : 0, right: 0, bottom: 0, width: docked ? width : "100%",
    zIndex: docked ? DOCK_Z : 1200, background: T.bg, borderLeft: `1px solid ${T.glassBorder || T.separator}`,
    boxShadow: darkMode ? "-8px 0 30px rgba(0,0,0,0.35)" : `-8px 0 30px rgba(10,17,32,${squeezes ? 0.10 : 0.22})`,
    display: "flex", flexDirection: "column", fontFamily: FONT, fontSize: 13, lineHeight: 1.4, color: T.text }}>
   {docked && (
    <div onPointerDown={startResize} title="Drag to resize"
     style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 7, cursor: "col-resize", zIndex: 2, background: dragging ? `${T.blue}33` : "transparent" }} />
   )}
   <div style={{ background: H.bg, color: H.text, flexShrink: 0, paddingTop: docked ? 0 : "env(safe-area-inset-top, 0px)", borderBottom: darkMode ? `1px solid ${H.line}` : "none" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 10px 8px 16px" }}>
     <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.2 }}>Side Notes</div>
      {who && <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: "0.15em", color: H.sub, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{who}</div>}
     </div>
     <button type="button" onClick={onClose} aria-label="Close Side Notes" title="Close"
      style={{ width: docked ? 30 : 44, height: docked ? 30 : 44, border: "none", borderRadius: 9999, background: H.btn, color: H.text, display: "grid", placeItems: "center", padding: 0, cursor: "pointer", flexShrink: 0 }}>
      <Icon name="x" size={docked ? 15 : 18} />
     </button>
    </div>
    <div ref={chipsRef} style={{ position: "relative", display: "flex", alignItems: "center", gap: 4, padding: "6px 12px 8px", borderTop: `1px solid ${H.line}`, overflowX: "auto", scrollbarWidth: "none" }}>
     {order.map((id) => (
      <button key={id} type="button" onClick={() => pickChip(id)} aria-pressed={active === id}
       style={{ border: "none", borderRadius: 9999, padding: docked ? "5px 12px" : "8px 14px", fontFamily: FONT, fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", cursor: "pointer",
        flexShrink: 0, background: active === id ? H.on : H.chip, color: active === id ? H.onText : H.chipText }}>
       {CHIP[id]}
      </button>
     ))}
    </div>
   </div>
   {strip && (
    <div style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 10, background: T.card, borderBottom: `1px solid ${T.separator}`, padding: "8px 12px 8px 16px" }}>
     <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: T.green, flexShrink: 0 }} />
     <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 1.35 }}>
      {strip.kind === "following"
       ? <><strong>{strip.name} opened this for you.</strong> Your screen follows along.</>
       : <><strong>{strip.name} {strip.count > 1 ? "see" : "sees"} this panel with you.</strong> It opens and scrolls on their screen too.</>}
     </div>
     {strip.kind === "following" && strip.onExplore && (
      <button type="button" onClick={strip.onExplore}
       style={{ minHeight: docked ? 30 : 44, border: `1px solid ${T.inputBorder}`, background: T.card, color: T.text, borderRadius: 9999, padding: "0 13px", fontFamily: FONT, fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", cursor: "pointer", flexShrink: 0 }}>
       Look on my own
      </button>
     )}
    </div>
   )}
   <div ref={bodyRef} style={{ flex: 1, minHeight: 0, overflowY: "auto", position: "relative", padding: "12px 14px calc(18px + env(safe-area-inset-bottom, 0px))", display: "flex", flexDirection: "column", gap: 12, pointerEvents: dragging ? "none" : "auto" }}>
    {showShared && (
     <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.textSecondary, padding: "0 2px", marginBottom: -4, flexShrink: 0 }}>
      <Icon name="eye" size={13} />
      <span>Your client sees these cards on their Blueprint too{loanNotes ? ". Loan notes says who sees it." : "."}</span>
     </div>
    )}
    {order.map((id) => <Fragment key={id}>{cardOf[id]}</Fragment>)}
   </div>
  </aside>
 );
 return createPortal(<Look.Provider value={look}>{panel}</Look.Provider>, dockHost(docked, host));
}
