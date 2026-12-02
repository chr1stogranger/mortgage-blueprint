import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon";
import { toYmd, parseYmd, inDays } from "../lib/sideNotes.js";

// ── Side Notes — the docked right panel (Chris 2026-12-01) ──
// The old spreadsheet's "Side Notes" column: reference cards that sit beside
// the Blueprint instead of inside it. First three cards: Property tax, Escrow
// account and Dates.
//
// Views, not copies. Every figure is one the Blueprint already calculates
// (MortgageBlueprint hands them in as `tax`, `escrow`, `dates`); the only new
// inputs are the handful under the scenario's `sideNotes` (lib/sideNotes.js),
// which save and sync like any other field.
//
// It docks like the property-tax site and the Live PDF: the page squeezes to
// make room, a window too narrow to spare ~760px floats it over the right
// edge, and phones get it full screen. One dock at a time; MortgageBlueprint
// decides which.
//
// Live co-editing: onLocal({ card, off }) reports the card at the top of the
// panel and how far through it I've scrolled; `follow` is the presenter's
// { card, off } and the panel moves with it. `strip` says who's along.

export const SIDE_PANEL_MIN_W = 360;
export const SIDE_PANEL_MAX_W = 640;
export const SIDE_PANEL_W_KEY = "bp_side_notes_w";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const fmtDay = (d) => (d ? d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) }) : "");

const CARDS = [["tax", "Taxes"], ["escrow", "Escrow"], ["dates", "Dates"]];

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
function Card({ id, title, sub, jump, jumpLabel, children }) {
 const { T, showShared } = useContext(Look);
 return (
  <section data-side-card={id} aria-label={title}
   style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 12, boxShadow: T.cardShadow, overflow: "hidden", flexShrink: 0 }}>
   <div style={{ display: "flex", alignItems: "center", gap: 8, background: T.subHead, borderBottom: `1px solid ${T.subHeadBorder}`, padding: "8px 10px 8px 14px", minHeight: 40, boxSizing: "border-box" }}>
    <div style={{ flex: 1, minWidth: 0, color: T.subHeadText, fontWeight: 700 }}>
     {title}{sub ? <span style={{ fontWeight: 500, color: T.textSecondary }}> {sub}</span> : null}
    </div>
    {showShared && (
     <span title="The client sees this card on their Blueprint" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontFamily: MONO, fontSize: 9, letterSpacing: "0.12em", color: T.textSecondary }}>
      <Icon name="eye" size={12} />SHARED
     </span>
    )}
    {jump && (
     <button type="button" onClick={jump} aria-label={jumpLabel} title={jumpLabel}
      style={{ width: 26, height: 26, border: "none", borderRadius: 9999, background: `${T.blue}1F`, color: T.blue, display: "grid", placeItems: "center", padding: 0, cursor: "pointer", flexShrink: 0 }}>
      <Icon name="arrow-right" size={13} />
     </button>
    )}
   </div>
   {children}
  </section>
 );
}

export default function SideNotesPanel({
 T, darkMode, docked, squeezes, width, setWidth, onClose,
 who = "",               // "DALLAS DEAN · PURCHASE" microline under the title
 isRefi = false, california = false,
 readOnly = false,       // a borrower reads; the loan officer (or the owner) edits
 showShared = false,     // the loan officer sees which cards the client sees
 fmt2, tax, escrow, dates, notes, setNote, setClosing,
 onJump, onOpenRates, strip = null, onLocal, follow = null, Note,
}) {
 const bodyRef = useRef(null);
 const [active, setActive] = useState("tax");
 const [dragging, setDragging] = useState(false);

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
   // The last card can't always reach the top: at the bottom, it's the one.
   const atEnd = top > 0 && top + el.clientHeight >= el.scrollHeight - 4;
   setActive((atEnd ? cards[cards.length - 1] : cur).dataset.sideCard);
   onLocalRef.current?.({ card: cur.dataset.sideCard, off: Math.round(off * 1000) / 1000 });
  };
  const onScroll = () => { if (!t) t = setTimeout(report, 250); };
  el.addEventListener("scroll", onScroll, { passive: true });
  report();
  return () => { el.removeEventListener("scroll", onScroll); if (t) clearTimeout(t); };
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

 const look = useMemo(() => ({ T, darkMode, showShared }), [T, darkMode, showShared]);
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
       $<input type="text" inputMode="numeric" aria-label="Seller's current yearly taxes" placeholder="From their tax bill"
        value={notes.sellerTaxes === null ? "" : Math.round(notes.sellerTaxes).toLocaleString("en-US")}
        onChange={(e) => { const raw = e.target.value.replace(/[^0-9]/g, ""); setNote({ sellerTaxes: raw === "" ? null : Number(raw) }); }}
        style={{ ...fieldStyle, width: 128, textAlign: "right" }} />
      </span>
     )}
    </Row>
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
    {readOnly ? shown(byId(dates.lock, "locked")) : <DateField aria="Rate locked date" value={notes.lockDate} onChange={(v) => setNote({ lockDate: v })} />}
   </Row>
   <Row l="Lock expires" sub={readOnly ? `${notes.lockDays} days` : null} strong>
    {!readOnly && <DaysField aria="Lock period in days" value={notes.lockDays} onChange={(n) => setNote({ lockDays: n })} />}
    {shown(byId(dates.lock, "expires"))}
   </Row>
   {dates.lockShort > 0 && Note && (
    <div style={{ padding: "8px 12px 2px" }}>
     <Note color={T.orange} title="The lock runs out before closing" grip={false} style={{ marginBottom: 0 }}>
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

 const panel = (
  <aside aria-label="Side Notes" data-side-notes=""
   style={{ position: "fixed", top: docked ? "var(--bp-header-h, 96px)" : 0, right: 0, bottom: 0, width: docked ? width : "100%",
    zIndex: docked ? 900 : 1200, background: T.bg, borderLeft: `1px solid ${T.glassBorder || T.separator}`,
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
    <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "6px 12px 8px", borderTop: `1px solid ${H.line}`, overflowX: "auto" }}>
     {CARDS.map(([id, name]) => (
      <button key={id} type="button" onClick={() => { setActive(id); scrollToCard(id); }} aria-pressed={active === id}
       style={{ border: "none", borderRadius: 9999, padding: docked ? "5px 12px" : "8px 14px", fontFamily: FONT, fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", cursor: "pointer",
        background: active === id ? H.on : H.chip, color: active === id ? H.onText : H.chipText }}>
       {name}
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
    {taxCard}
    {escrowCard}
    {datesCard}
   </div>
  </aside>
 );
 return createPortal(<Look.Provider value={look}>{panel}</Look.Provider>, document.body);
}
