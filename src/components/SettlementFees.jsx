import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "../Icon";
import { FONT, MONO } from "../lib/fonts.js";
import { apiUrl } from "../apiBase";
import { useWidth } from "../lib/useWidth.js";
import { toBase64, shrinkPhoto } from "../lib/useTaxBill.js";
import { FEE_SECTIONS, feeMetaFor, feeSectionsFor } from "../lib/feeDefaults.js";
import { buildPlan, planPatch, statementName, feeLabel, statementFromReading, sectionOfKey } from "../lib/settlement.js";

/**
 * SettlementFees: the strip at the top of Costs for a file in contract (Chris
 * 2026-12-22). Loan officers only.
 *
 *   Read a settlement statement   a PDF or photo of escrow's statement goes to
 *     /api/settlement-read, which copies the buyer's column; lib/settlement.js
 *     checks it and says what each line is. Nothing changes until the review
 *     is applied: each line, the row it goes to, the amount now and after.
 *   This scenario | All scenarios  the contract's fees on every purchase
 *     scenario of the client (`shared`, from MortgageBlueprint.jsx). Points and
 *     the lender credit never travel: they follow each scenario's rate.
 *
 * The file is read once and never kept. Rules and wording in lib/settlement.js.
 */
const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_FILE = 3_000_000;
const WHY = {
  type: "That file type can't be read. Use a PDF or a photo.",
  big: "That file is too large. Use the PDF from escrow, or a smaller photo.",
  busy: "The reader is busy. Try again in a minute.",
  off: "The reader is not switched on.",
  file: "That file could not be opened. A password-protected or damaged PDF can't be read.",
  not_statement: "That does not look like a settlement statement.",
  seller_only: "That is the seller's statement. Use the buyer's or the combined one.",
  unclear: "No buyer fees could be read off that page. Try the PDF from escrow.",
};
const ROLE_NAME = { interest: "Prepaid interest", premium: "Homeowner's insurance premium", impound: "Impounds (initial escrow)", proration: "Tax prorations", mi: "Mortgage insurance", transferTax: "Transfer tax", commission: "Commission", payoff: "Payoffs" };

let readerOn = null;
const askReader = () => (readerOn ||= fetch(apiUrl("/api/settlement-read")).then((r) => (r.ok ? r.json() : null)).then((d) => !!d?.on).catch(() => false));

const mdy = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : ""; };

export default function SettlementFees({
  T, Note, fmt, fmt2, isRefi = false, address = "", hoa = 0, loan = 0,
  feesFrom = null, feeLabels = null, current = {}, blueprint = {},
  onApply, onUndo = null, shared = null, demo = false,
  // Where the read is up to, held by the parent: Costs is drawn in two places
  // and remounts as the Overview scrolls, and a review must not vanish with it.
  state: st = { status: "idle" }, setState: setSt = () => {},
}) {
  const [ref, w] = useWidth();
  const narrow = w > 0 && w < 620;
  const [on, setOn] = useState(false);
  const [over, setOver] = useState(false);
  const fileRef = useRef(null);
  const seq = useRef(0);
  useEffect(() => { let alive = true; if (demo) { setOn(true); return undefined; } askReader().then((v) => { if (alive) setOn(v); }); return () => { alive = false; }; }, [demo]);

  const read = async (file) => {
    if (!file) return;
    const mine = ++seq.current;
    if (demo) { // dev server: /?settle=1 reads the test fixture, whatever the file
      const { BUYER_SAMPLE } = await import("../lib/settlement.sample.js");
      return setSt({ status: "review", statement: statementFromReading(BUYER_SAMPLE, address, { isRefi }).statement });
    }
    if (!FILE_TYPES.includes(file.type)) return setSt({ status: "unread", why: "type" });
    setSt({ status: "reading" });
    try {
      const photo = file.type !== "application/pdf";
      const blob = photo && file.size > 900_000 ? await shrinkPhoto(file) : file;
      if (!blob || blob.size > MAX_FILE) { if (mine === seq.current) setSt({ status: "unread", why: "big" }); return; }
      const r = await fetch(apiUrl("/api/settlement-read"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file: await toBase64(blob), type: blob.type || file.type, address: String(address || ""), refi: !!isRefi }),
      });
      const data = await r.json().catch(() => null);
      if (mine !== seq.current) return;
      if (r.status === 429) return setSt({ status: "unread", why: "busy" });
      if (!data || (!data.ok && data.reason === "error")) return setSt({ status: "error" });
      if (!data.ok) return setSt({ status: "unread", why: data.reason });
      setSt({ status: "review", statement: data.statement });
    } catch {
      if (mine === seq.current) setSt({ status: "error" });
    }
  };
  const pick = () => fileRef.current?.click();
  const drop = (e) => { e.preventDefault(); setOver(false); if (on) read(e.dataTransfer?.files?.[0]); };

  const link = { background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 12.5, fontWeight: 600, fontFamily: FONT, color: T.blue };
  const from = feesFrom ? `${statementName(feesFrom)}${feesFrom.date ? ` · settled ${mdy(feesFrom.date)}` : ""}` : "";
  const otherLoan = !!feesFrom && feesFrom.loan > 0 && loan > 0 && Math.abs(feesFrom.loan - loan) >= 1;
  if (!on && !feesFrom && !shared) return null;

  const seg = (active, label, title, onClick) => (
    <button type="button" role="radio" aria-checked={active} title={title} disabled={shared?.busy} onClick={active ? undefined : onClick}
      style={{ border: "none", borderRadius: 9999, padding: "6px 13px", minHeight: 32, fontSize: 12.5, fontWeight: 700, fontFamily: FONT, cursor: active ? "default" : "pointer", whiteSpace: "nowrap", background: active ? T.blue : "transparent", color: active ? "#fff" : T.textSecondary }}>{label}</button>
  );

  return (
    <div ref={ref} style={{ marginBottom: 12 }}>
      <div onDragOver={on ? (e) => { e.preventDefault(); setOver(true); } : undefined} onDragLeave={() => setOver(false)} onDrop={drop}
        style={{ background: T.card, border: `1px ${over ? "dashed" : "solid"} ${over ? T.blue : T.cardBorder}`, borderRadius: 14, padding: narrow ? "12px 14px" : "10px 16px", display: "flex", flexDirection: narrow ? "column" : "row", alignItems: narrow ? "stretch" : "center", gap: narrow ? 10 : 14, fontFamily: FONT }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: feesFrom ? T.green : T.textTertiary, marginBottom: 3 }}>
            {feesFrom ? "Fees · from escrow" : "Fees · in contract"}
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text, lineHeight: 1.4 }}>
            {st.status === "reading" ? "Reading the statement…" : feesFrom ? from : "Have the settlement statement?"}
          </div>
          <div style={{ fontSize: 12.5, color: T.textSecondary, marginTop: 3, lineHeight: 1.5, display: "flex", flexWrap: "wrap", gap: "2px 12px", alignItems: "baseline" }}>
            {st.status === "reading" ? <span>About ten seconds. Nothing changes until you review it.</span> : (
              <>
                {!feesFrom && on && <span>Drop it here and the fees below take escrow's names and amounts.</span>}
                {on && <button type="button" onClick={pick} style={link}>{feesFrom ? "Read another statement" : "Read a statement (PDF or photo)"}</button>}
                {onUndo && <button type="button" onClick={onUndo} style={{ ...link, color: T.textSecondary }}>Undo</button>}
              </>
            )}
          </div>
          {(st.status === "unread" || st.status === "error") && (
            <div role="alert" style={{ fontSize: 12.5, color: T.orange, marginTop: 5, lineHeight: 1.45 }}>
              {st.status === "error" ? "The statement could not be read just now. Nothing was changed. Try again." : (WHY[st.why] || WHY.unclear)}
            </div>
          )}
        </div>
        {shared && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: narrow ? "flex-start" : "flex-end", gap: 4, flexShrink: 0 }}>
            <span role="radiogroup" aria-label="Which scenarios these fees are on" style={{ display: "inline-flex", padding: 2, borderRadius: 9999, background: T.inputBg, border: `1px solid ${T.inputBorder}` }}>
              {seg(!shared.on, "This scenario", "These fees are this scenario's own", () => shared.set(false))}
              {seg(shared.on, "All scenarios", "The same fees on every purchase scenario for this client. Points and the lender credit stay each scenario's own.", () => shared.set(true))}
            </span>
            <span style={{ fontSize: 11.5, color: shared.failed ? T.orange : T.textTertiary, textAlign: narrow ? "left" : "right", maxWidth: 260, lineHeight: 1.4 }}>
              {shared.failed ? "Some scenarios could not be saved. Switch it again to retry."
                : shared.busy ? "Copying…"
                : shared.on ? `Same fees on ${shared.count === 1 ? "the other scenario" : `all ${shared.count + 1} scenarios`}. Points stay each one's own.`
                : `Copy these fees to ${shared.count === 1 ? "the other scenario" : `the other ${shared.count} scenarios`}`}
            </span>
          </div>
        )}
        <input ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" style={{ display: "none" }}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; read(f); }} />
      </div>
      {otherLoan && Note && (
        <Note color={T.orange} label="Fees · another loan amount" style={{ marginTop: 8 }}>
          The lender's title insurance on this scenario is the statement's, priced for a {fmt(feesFrom.loan)} loan. This scenario's loan is {fmt(loan)}: check that fee with title.
        </Note>
      )}
      {st.status === "review" && (
        <Review T={T} Note={Note} fmt={fmt} fmt2={fmt2} isRefi={isRefi} hoa={hoa} loan={loan} statement={st.statement}
          feeLabels={feeLabels} current={current} blueprint={blueprint}
          onClose={() => setSt({ status: "idle" })}
          onApply={(plan) => { onApply?.(planPatch(plan, st.statement, current), st.statement, plan); setSt({ status: "idle" }); }} />
      )}
    </div>
  );
}

function Review({ T, Note, fmt, fmt2, isRefi, hoa, loan, statement, feeLabels, current, blueprint, onClose, onApply }) {
  const [picks, setPicks] = useState({});
  // The lender's fees (A and B): null until picked, when the statement decides.
  const [lender, setLender] = useState(null);
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.innerWidth < 720);
  useEffect(() => {
    const f = () => setPhone(window.innerWidth < 720);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const type = isRefi ? "refi" : "purchase";
  const meta = useMemo(() => feeMetaFor(type).filter((m) => m.key !== "discountAmt"), [type]);
  const sections = feeSectionsFor(type);
  const plan = useMemo(() => buildPlan(statement, { isRefi, hoa, picks, lender: lender || undefined }), [statement, isRefi, hoa, picks, lender]);
  const feeLines = statement.lines.filter((l) => l.role === "fee" || l.role === "points" || l.role === "credit" || (l.role === "proration" && Math.abs(l.credit - l.debit) >= 0.005));
  const back = (l) => l.role === "proration" && l.credit > l.debit; // a proration that comes back to the buyer
  const infoByRole = {};
  plan.info.forEach((i) => { infoByRole[i.role] = Math.round(((infoByRole[i.role] || 0) + i.amount) * 100) / 100; });
  const used = (l) => picks[l.id]?.use !== false;
  const setPick = (id, p) => setPicks((prev) => ({ ...prev, [id]: { ...prev[id], ...p } }));
  const nowOf = (key) => (key && !(current.hiddenFees || []).includes(key) ? Number(current[key]) || 0 : 0);
  const secName = (id) => FEE_SECTIONS.find((s) => s.id === id)?.title || id;

  // Two cells per line: the section it goes under, then the row in that
  // section (a standard row, or a new row with a name). Both are read off the
  // statement and can be changed (Chris 2026-12-22).
  const SEC_SHORT = { A: "Origination", B: "Cannot shop for", C: "Can shop for", E: "Government", H: "Other costs" };
  const field = { width: "100%", minWidth: 0, boxSizing: "border-box", fontFamily: FONT, fontSize: 12.5, padding: "6px 8px", borderRadius: 8, border: `1px solid ${T.inputBorder}`, background: T.inputBg, color: T.text };
  const where = (l) => {
    const p = picks[l.id] || {};
    const key = p.key !== undefined ? p.key : l.key;
    const sec = key === "hoaTransferFee" ? "H" : key ? sectionOfKey(key) : (p.sec !== undefined ? p.sec : l.sec) || (isRefi ? "C" : "H");
    return { key: key || null, sec };
  };
  const rowsIn = (sec) => [...meta.filter((m) => m.section === sec), ...(sec === "H" && hoa > 0 && !meta.some((m) => m.key === "hoaTransferFee") ? [{ key: "hoaTransferFee", label: "HOA Transfer Fee" }] : [])];
  const secCell = (l) => {
    if (l.role === "points") return <span style={{ color: T.textSecondary }}>A · Origination</span>;
    if (l.role === "credit" || back(l)) return <span style={{ color: T.textSecondary }}>Credits to buyer</span>;
    if (l.role === "proration") return <span style={{ color: T.textSecondary }}>{isRefi ? "C · Can shop for" : "H · Other costs"}</span>;
    const { sec } = where(l);
    return (
      <select aria-label={`Section for ${l.label}`} value={sec} disabled={!used(l)} title={secName(sec)}
        onChange={(e) => setPick(l.id, { key: null, sec: e.target.value })} style={field}>
        {sections.map((s) => <option key={s.id} value={s.id} title={s.title}>{s.id} · {SEC_SHORT[s.id] || s.title}</option>)}
      </select>
    );
  };
  const nameCell = (l) => {
    if (l.role === "points") return <span style={{ color: T.textSecondary }}>Discount Points{plan.points?.pct != null ? ` · ${plan.points.pct}% of the loan` : ""}</span>;
    if (l.role === "credit") return <span style={{ color: T.textSecondary }}>{{ sellerCredit: "Seller Credit", lenderCredit: "Lender Credits", realtorCredit: "Realtor Credit" }[l.key]}</span>;
    if (l.role === "proration") return <span style={{ color: T.textSecondary }}>{back(l) ? "A credit row: the seller's share of the tax, back to the buyer" : "A new row: the buyer's share of the tax, owed to the seller"}</span>;
    const { key, sec } = where(l);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 0 }}>
        <select aria-label={`Row for ${l.label}`} value={key || ""} disabled={!used(l)}
          onChange={(e) => setPick(l.id, e.target.value ? { key: e.target.value, sec: undefined } : { key: null, sec })} style={field}>
          <option value="">New row, named below</option>
          {rowsIn(sec).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
        </select>
        {!key && (
          <input type="text" aria-label={`Name for ${l.label}`} maxLength={60} disabled={!used(l)} placeholder={l.label}
            value={picks[l.id]?.name !== undefined ? picks[l.id].name : l.label} onChange={(e) => setPick(l.id, { name: e.target.value })} style={field} />
        )}
      </div>
    );
  };
  const nowText = (l) => {
    if (l.role === "points") return fmt2(blueprint.points || 0);
    if (l.role === "credit") return fmt2(Number(current[l.key]) || 0);
    if (l.role === "proration") return "New";
    const key = picks[l.id]?.key !== undefined ? picks[l.id].key : l.key;
    return key ? fmt2(nowOf(key)) : "New";
  };
  const amt = (l) => fmt2(l.role === "credit" ? l.credit : l.role === "proration" ? Math.abs(l.credit - l.debit) : l.debit);
  const green = (l) => l.role === "credit" || back(l);

  const head = { fontFamily: MONO, fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: T.textTertiary, fontWeight: 500 };
  const cols = "26px minmax(0, 1.3fr) 148px minmax(0, 1.15fr) 86px 92px";
  const gone = plan.hidden.filter((k) => nowOf(k) > 0);
  const otherLoan = statement.loan > 0 && loan > 0 && Math.abs(statement.loan - loan) >= 1;
  const btn = (primary) => ({
    padding: "12px 20px", borderRadius: 9999, fontFamily: FONT, fontWeight: 700, fontSize: 14, cursor: "pointer",
    border: primary ? "none" : `1px solid ${T.separator}`, background: primary ? (T.cta || T.blue) : "transparent", color: primary ? "#fff" : T.textSecondary,
  });

  return createPortal(
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 1300, display: "flex", alignItems: phone ? "stretch" : "center", justifyContent: "center", padding: phone ? 0 : 16 }} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Review the settlement statement" onClick={(e) => e.stopPropagation()}
        style={{ background: T.card, borderRadius: phone ? 0 : 20, maxWidth: 880, width: "100%", maxHeight: phone ? "100%" : "92vh", display: "flex", flexDirection: "column", fontFamily: FONT, color: T.text, paddingTop: phone ? "env(safe-area-inset-top)" : 0 }}>
        <div style={{ padding: "18px 20px 12px", borderBottom: `1px solid ${T.separator}`, display: "flex", gap: 12, alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 700 }}>{statementName(statement)}</div>
            <div style={{ fontSize: 12.5, color: T.textSecondary, marginTop: 3, lineHeight: 1.45 }}>
              {[statement.address, statement.date && `settled ${mdy(statement.date)}`, statement.loan > 0 && `${fmt(statement.loan)} loan`].filter(Boolean).join(" · ")}
            </div>
          </div>
          <button aria-label="Close" onClick={onClose} style={{ background: T.pillBg, border: "none", borderRadius: 9999, width: 44, height: 44, cursor: "pointer", color: T.textSecondary, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Icon name="x" size={16} />
          </button>
        </div>

        <div style={{ overflowY: "auto", padding: "14px 20px", flex: 1, minHeight: 0 }}>
          {statement.sumsOk === true && (
            <div style={{ fontSize: 12.5, color: T.green, fontWeight: 600, marginBottom: 10, display: "flex", gap: 6, alignItems: "center" }}>
              <Icon name="check" size={13} /> Every line read adds up to the statement's own totals ({fmt2(statement.debit)} charged, {fmt2(statement.credit)} credited).
            </div>
          )}
          {statement.sumsOk === false && Note && (
            <Note color={T.red} label="Statement · does not add up" style={{ marginBottom: 10 }}>
              The lines read come to {fmt2(statement.debit)} charged and {fmt2(statement.credit)} credited; the statement prints {fmt2(statement.printedDebit)} and {fmt2(statement.printedCredit)}. A line was missed or misread: check each one against the statement before applying.
            </Note>
          )}
          {statement.sumsOk === null && Note && (
            <Note color={T.orange} label="Statement · no totals read" style={{ marginBottom: 10 }}>
              The statement's totals could not be read, so the lines could not be checked against them. Check each one before applying.
            </Note>
          )}
          {statement.addressMatch === false && Note && (
            <Note color={T.orange} label="Statement · another address" style={{ marginBottom: 10 }}>
              This statement is for {statement.address}, not the address on this scenario.
            </Note>
          )}
          {otherLoan && Note && (
            <Note color={T.orange} label="Statement · another loan amount" style={{ marginBottom: 10 }}>
              The statement's loan is {fmt(statement.loan)}; this scenario's is {fmt(loan)}. Fees priced on the loan (points, the lender's title insurance) are the statement's.
            </Note>
          )}
          <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginBottom: 12 }}>
            Read by software: check it against the statement. Untick a line to leave it out. Each line shows the section it goes under and the row it fills there: change either, or make it a new row and name it. Nothing changes until you apply.
          </div>

          <div style={{ display: "flex", flexDirection: phone ? "column" : "row", alignItems: phone ? "stretch" : "center", gap: phone ? 8 : 14, border: `1px solid ${T.cardBorder}`, borderRadius: 12, padding: "10px 14px", marginBottom: 14 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>Lender fees (sections A and B)</div>
              <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.45, marginTop: 2 }}>
                {plan.keepLender
                  ? (plan.hasLender ? "The statement's lender lines are written; a lender row it does not list stays as it is." : "This statement lists none, so yours stay as they are: origination, points, underwriting, appraisal and the rest.")
                  : (plan.hasLender ? "Sections A and B become the statement's. A lender row it does not list is taken off." : "This statement lists none, so every lender row and the points would be taken off.")}
              </div>
            </div>
            <span role="radiogroup" aria-label="What happens to the lender fees" style={{ display: "inline-flex", alignSelf: phone ? "flex-start" : "center", padding: 2, borderRadius: 9999, background: T.inputBg, border: `1px solid ${T.inputBorder}`, flexShrink: 0 }}>
              {[[true, "Keep mine"], [false, "Use the statement's"]].map(([k, label]) => {
                const active = plan.keepLender === k;
                return (
                  <button key={label} type="button" role="radio" aria-checked={active} onClick={active ? undefined : () => setLender(k ? "keep" : "replace")}
                    style={{ border: "none", borderRadius: 9999, padding: "6px 13px", minHeight: 32, fontSize: 12.5, fontWeight: 700, fontFamily: FONT, cursor: active ? "default" : "pointer", whiteSpace: "nowrap", background: active ? T.blue : "transparent", color: active ? "#fff" : T.textSecondary }}>{label}</button>
                );
              })}
            </span>
          </div>

          {!phone && (
            <div style={{ display: "grid", gridTemplateColumns: cols, gap: 10, padding: "0 0 6px", borderBottom: `1px solid ${T.separator}` }}>
              <span /><span style={head}>On the statement</span><span style={head}>Section</span><span style={head}>Name in the Blueprint</span>
              <span style={{ ...head, textAlign: "right" }}>Now</span><span style={{ ...head, textAlign: "right" }}>Statement</span>
            </div>
          )}
          {feeLines.map((l) => {
            const check = l.role === "fee" || l.role === "proration" ? (
              <input type="checkbox" aria-label={`Use ${l.label}`} checked={used(l)} onChange={(e) => setPick(l.id, { use: e.target.checked })} style={{ width: 18, height: 18, accentColor: T.blue, cursor: "pointer", margin: 0 }} />
            ) : <span />;
            const name = (
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: used(l) ? T.text : T.textTertiary, textDecoration: used(l) ? "none" : "line-through", overflowWrap: "anywhere" }}>{l.label}</div>
                {l.section && <div style={{ fontSize: 11.5, color: T.textTertiary, marginTop: 1 }}>{l.section}</div>}
              </div>
            );
            if (phone) {
              return (
                <div key={l.id} style={{ padding: "10px 0", borderBottom: `1px solid ${T.separator}`, opacity: used(l) ? 1 : 0.6 }}>
                  <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <div style={{ width: 26, minHeight: 28, display: "flex", alignItems: "center" }}>{check}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>{name}</div>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: green(l) ? T.green : T.text }}>{amt(l)}</div>
                      <div style={{ fontSize: 11.5, color: T.textTertiary }}>now {nowText(l)}</div>
                    </div>
                  </div>
                  <div style={{ marginTop: 6, marginLeft: 36, fontSize: 12.5, display: "grid", gridTemplateColumns: "minmax(0, 0.8fr) minmax(0, 1.2fr)", gap: 8, alignItems: "start" }}>{secCell(l)}{nameCell(l)}</div>
                </div>
              );
            }
            return (
              <div key={l.id} style={{ display: "grid", gridTemplateColumns: cols, gap: 10, padding: "8px 0", borderBottom: `1px solid ${T.separator}`, alignItems: "center", opacity: used(l) ? 1 : 0.6 }}>
                {check}{name}
                <div style={{ fontSize: 12.5, minWidth: 0 }}>{secCell(l)}</div>
                <div style={{ fontSize: 12.5, minWidth: 0 }}>{nameCell(l)}</div>
                <div style={{ textAlign: "right", fontSize: 12.5, color: T.textTertiary }}>{nowText(l)}</div>
                <div style={{ textAlign: "right", fontSize: 13.5, fontWeight: 700, color: green(l) ? T.green : T.text }}>{amt(l)}</div>
              </div>
            );
          })}
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0 4px", fontSize: 14, fontWeight: 700 }}>
            <span>{plan.keepLender && !plan.hasLender ? "Fees on this statement" : "Fees and points after applying"}</span><span>{fmt2(plan.feeTotal)}</span>
          </div>

          {gone.length > 0 && (
            <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginTop: 8 }}>
              <strong style={{ color: T.text }}>Not on the statement, so taken off:</strong>{" "}
              {gone.map((k) => `${feeLabel(feeLabels, k, meta.find((m) => m.key === k)?.label || k)} (${fmt2(nowOf(k))})`).join(", ")}. Any of them can be added back on the Costs tab.
            </div>
          )}

          {Object.keys(infoByRole).length > 0 && (
            <div style={{ marginTop: 16, border: `1px solid ${T.cardBorder}`, borderRadius: 12, padding: "12px 14px" }}>
              <div style={{ ...head, marginBottom: 4 }}>Left as the Blueprint works them out</div>
              <div style={{ fontSize: 12, color: T.textTertiary, lineHeight: 1.45, marginBottom: 6 }}>These follow the closing date, the rate and the tax and insurance figures. Change those to bring them in line.</div>
              {Object.entries(infoByRole).map(([role, v]) => {
                const mine = blueprint[role];
                const off = typeof mine === "number" && Math.abs(mine - v) >= 0.5;
                return (
                  <div key={role} style={{ display: "flex", gap: 10, justifyContent: "space-between", alignItems: "baseline", padding: "5px 0", fontSize: 13, flexWrap: "wrap" }}>
                    <span style={{ color: T.textSecondary }}>{ROLE_NAME[role] || role}</span>
                    <span style={{ textAlign: "right" }}>
                      <strong>{fmt2(v)}</strong>
                      {typeof mine === "number" && <span style={{ color: off ? T.orange : T.textTertiary, marginLeft: 8 }}>Blueprint {fmt2(mine)}</span>}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {statement.funds > 0 && (
            <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginTop: 12 }}>
              Funds from the buyer on the statement, deposits included: <strong style={{ color: T.text }}>{fmt2(statement.funds)}</strong>.
            </div>
          )}
          <div style={{ fontSize: 11.5, color: T.textTertiary, marginTop: 10, lineHeight: 1.45 }}>
            Rows go under {sections.map((s) => `${s.id} (${secName(s.id).toLowerCase()})`).join(", ")}. The file is read once and not kept.
          </div>
        </div>

        <div style={{ padding: "12px 20px", paddingBottom: phone ? "calc(12px + env(safe-area-inset-bottom))" : 14, borderTop: `1px solid ${T.separator}`, display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button type="button" onClick={onClose} style={btn(false)}>Cancel</button>
          <button type="button" onClick={() => onApply(plan)} style={btn(true)}>Apply to this scenario</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
