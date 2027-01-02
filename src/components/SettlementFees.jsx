import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "../Icon";
import { FONT, MONO } from "../lib/fonts.js";
import { apiUrl } from "../apiBase";
import { useWidth } from "../lib/useWidth.js";
import { toBase64, shrinkPhoto } from "../lib/useTaxBill.js";
import { FEE_SECTIONS, feeMetaFor, feeSectionsFor } from "../lib/feeDefaults.js";
import { buildPlan, planPatch, monthlyFields, statementName, statementDate, prorationText, feeLabel, headingUnder, statementFromReading, sectionOfKey, partName, unsplitMonthly, withoutLine, interestEarly, heldStatus, payoffMissed } from "../lib/settlement.js";

/**
 * SettlementFees: the strip at the top of Costs for a file in contract (Chris
 * 2026-12-22), and on the Pricing tab at any time (`where`, Chris 2027-01-01).
 * Loan officers only.
 *
 *   Read a settlement statement   a PDF or photo of escrow's statement goes to
 *     /api/settlement-read, which copies the buyer's column; lib/settlement.js
 *     checks it and says what each line is. Nothing changes until the review
 *     is applied: each line, the row it goes to, the amount now and after.
 *   This scenario | All scenarios  the contract's fees on every purchase
 *     scenario of the client (`shared`, from MortgageBlueprint.jsx). Points and
 *     the lender credit never travel: they follow each scenario's rate.
 *
 *   A FINAL statement is the truth (Chris 2026-12-23): its price, loan, closing
 *     date, prepaids, impounds, taxes, payoffs and money received are used as
 *     printed, and the strip says whether the Blueprint comes to escrow's
 *     balance, to the cent. An estimate that adds up starts the same way and
 *     stays marked an estimate.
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
  not_statement: "That does not look like a settlement statement or a Closing Disclosure.",
  seller_only: "That is the seller's statement. Use the buyer's or the combined one.",
  cut_off: "That file is too long to read in one go: the reader's answer was cut off. Nothing was changed. Try again with only the pages of the buyer's statement.",
  unclear: "No buyer fees could be read off that page. Try the PDF from escrow.",
};
const ROLE_NAME = {
  price: "Sale price", loan: "New loan", deposit: "Funds received", mi: "Financed mortgage insurance or funding fee", interest: "Prepaid interest", premium: "Homeowner's insurance premium",
  impound: "Impounds, net of any adjustment", taxInstallment: "Property tax paid at closing", transferTax: "Transfer tax", commission: "Buyer's agent commission", payoff: "Payoffs",
};
// Money that comes to the buyer's side prints as a credit: shown with a minus sign.
const signed = (fmt2, v) => (v < 0 ? `−${fmt2(-v)}` : fmt2(v));
const OFF_WHY = {
  price: "The price is no longer the statement's", loan: "The loan amount is no longer the statement's", date: "The closing date is no longer the statement's",
  loanType: "The loan type is no longer the statement's", rate: "The rate is not the one the statement was matched at", vaFee: "The VA funding fee answers have changed", paid: "The debts or loans being paid off have changed", type: "This is not the kind of loan the statement is for",
};
const balanceText = (fmt2, due) => (due === 0 ? "nothing due either way" : `${fmt2(Math.abs(due))} due ${due > 0 ? "from" : "to"} the borrower`);

/** A quiet text link beside a mouse, a pill a thumb can hit on a phone. */
const actionStyle = (T, narrow, color) => ({
  cursor: "pointer", fontSize: narrow ? 13 : 12.5, fontWeight: 600, fontFamily: FONT, color,
  ...(narrow ? { minHeight: 40, padding: "0 16px", borderRadius: 9999, border: `1px solid ${T.inputBorder}`, background: T.inputBg } : { background: "none", border: "none", padding: "4px 0" }),
});

/** Does the Blueprint come to escrow's balance? The one line that matters after Apply. */
function MatchLine({ T, fmt2, settled, narrow, onRestore, onRelease, disclosure = false }) {
  const est = settled.estimated !== false;
  const whose = disclosure ? "the Closing Disclosure" : est ? "escrow's estimate" : "escrow";
  const { why, check, terms } = settled;
  const silent = terms.interest === null || terms.impounds === null || terms.premium === null;
  const release = <button type="button" onClick={onRelease} style={actionStyle(T, narrow, T.textSecondary)}>Use my own figures</button>;
  if (why) {
    return (
      <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginTop: 6 }}>
        <span style={{ color: T.orange, fontWeight: 600 }}>{OFF_WHY[why]}, so the statement's prepaids, impounds, taxes and money received are not in use.</span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: narrow ? 8 : "0 14px", marginTop: narrow ? 8 : 0 }}>
          {why !== "type" && <button type="button" onClick={onRestore} style={actionStyle(T, narrow, T.blue)}>Put the statement's back</button>}
          {release}
        </div>
      </div>
    );
  }
  return (
    <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginTop: 6 }}>
      {check.match ? (
        <span style={{ color: T.green, fontWeight: 700, display: "inline-block" }}><span style={{ display: "inline-block", verticalAlign: "-2px", marginRight: 6 }}><Icon name="check" size={13} /></span>Matches {whose} to the cent</span>
      ) : (
        <span style={{ color: T.orange, fontWeight: 700 }}>{check.diff === 0 ? `Same balance as ${whose}, but not line for line` : `${fmt2(Math.abs(check.diff))} ${check.diff > 0 ? "more" : "less"} than ${disclosure ? "the Closing Disclosure's" : "escrow's"} ${est ? "estimated " : ""}balance`}</span>
      )}
      <span>{" · "}{balanceText(fmt2, check.due)}{est ? (disclosure ? ". Not final: its figures can still change" : ". Not final: escrow's figures can still change") : ""}</span>
      {check.off.map((p) => (
        <div key={p.key}>{p.name}: {signed(fmt2, p.blueprint)} here, {signed(fmt2, p.statement)} on the statement ({p.diff > 0 ? "+" : "−"}{fmt2(Math.abs(p.diff))})</div>
      ))}
      {!check.match && silent && <div>The statement lists no lender charges, so those are the Blueprint's own.</div>}
      <div style={{ marginTop: narrow ? 8 : 0 }}>{release}</div>
    </div>
  );
}

let readerOn = null;
const askReader = () => (readerOn ||= fetch(apiUrl("/api/settlement-read")).then((r) => (r.ok ? r.json() : null)).then((d) => !!d?.on).catch(() => false));

const mdy = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : ""; };

export default function SettlementFees({
  T, Note, fmt, fmt2, isRefi = false, address = "", hoa = 0, loan = 0,
  feesFrom = null, feeLabels = null, current = {}, blueprint = {},
  // `settled`: { why, check, estimated, terms } while a statement's figures are held.
  settled = null, onRelease, onRestore, terms = {}, loanType = "",
  onApply, onUndo = null, shared = null, demo = false,
  // "costs" | "pricing": on Pricing the fees are on another page, so it links to them.
  // `reader` off: only the This scenario | All scenarios switch (not in contract).
  where = "costs", reader = true, onSeeFees = null,
  // Where the read is up to, held by the parent: Costs is drawn in two places
  // and remounts as the Overview scrolls, and a review must not vanish with it.
  state: st = { status: "idle" }, setState: setSt = () => {},
}) {
  const [ref, w] = useWidth();
  // Not measured yet: go by the window, so a phone never starts side by side.
  const narrow = w > 0 ? w < 620 : typeof window === "undefined" || window.innerWidth < 720;
  const [canRead, setOn] = useState(false);
  const on = canRead && reader, pricing = where === "pricing";
  const [over, setOver] = useState(false);
  const fileRef = useRef(null);
  const seq = useRef(0);
  useEffect(() => { let alive = true; if (demo) { setOn(true); return undefined; } askReader().then((v) => { if (alive) setOn(v); }); return () => { alive = false; }; }, [demo]);

  const read = async (file) => {
    if (!file) return;
    const mine = ++seq.current;
    if (demo) { // dev server: /?settle=1 reads the test fixture, whatever the file (as an estimate when its name says so)
      const { BUYER_SAMPLE } = await import("../lib/settlement.sample.js");
      return setSt({ status: "review", statement: statementFromReading({ ...BUYER_SAMPLE, estimated: /estimat/i.test(file.name) }, address, { isRefi }).statement });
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

  const link = { ...actionStyle(T, narrow, T.blue), ...(narrow ? {} : { padding: 0 }) };
  const from = feesFrom ? [statementName(feesFrom), statementDate(feesFrom)].filter(Boolean).join(" · ") : "";
  const estimate = feesFrom?.estimated === true || (!!settled && settled.estimated !== false);
  const otherLoan = !!feesFrom && feesFrom.loan > 0 && loan > 0 && Math.abs(feesFrom.loan - loan) >= 1;
  if (!on && !feesFrom && !shared) return null;

  const seg = (active, label, title, onClick) => (
    <button type="button" role="radio" aria-checked={active} title={title} disabled={shared?.busy} onClick={active ? undefined : onClick}
      style={{ border: "none", borderRadius: 9999, padding: "6px 13px", minHeight: narrow ? 40 : 32, fontSize: 12.5, fontWeight: 700, fontFamily: FONT, cursor: active ? "default" : "pointer", whiteSpace: "nowrap", background: active ? T.blue : "transparent", color: active ? "#fff" : T.textSecondary }}>{label}</button>
  );

  return (
    <div ref={ref} style={{ marginBottom: 12 }}>
      <div onDragOver={on ? (e) => { e.preventDefault(); setOver(true); } : undefined} onDragLeave={() => setOver(false)} onDrop={drop}
        style={{ background: T.card, border: `1px ${over ? "dashed" : "solid"} ${over ? T.blue : T.cardBorder}`, borderRadius: 14, padding: narrow ? "12px 14px" : "10px 16px", display: "flex", flexDirection: narrow ? "column" : "row", alignItems: narrow ? "stretch" : "center", gap: narrow ? 10 : 14, fontFamily: FONT }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: estimate ? T.orange : feesFrom ? T.green : T.textTertiary, marginBottom: 3 }}>
            {estimate ? "Fees · escrow's estimate" : feesFrom ? feesFrom.kind === "closing_disclosure" ? "Fees · from the Closing Disclosure" : "Fees · from escrow" : pricing || !reader ? "Fees · this scenario" : "Fees · in contract"}
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text, lineHeight: 1.4 }}>
            {st.status === "reading" ? "Reading the statement…" : feesFrom ? from : reader ? "Have the settlement statement or Closing Disclosure?" : "Same fees on every scenario"}
          </div>
          <div style={{ fontSize: 12.5, color: T.textSecondary, marginTop: narrow ? 6 : 3, lineHeight: 1.5, display: "flex", flexWrap: "wrap", gap: narrow ? 8 : "2px 12px", alignItems: narrow ? "center" : "baseline" }}>
            {st.status === "reading" ? <span>About ten seconds. Nothing changes until you review it.</span> : (
              <>
                {!feesFrom && on && <span>{pricing ? "Drop it here and the fees on Costs take its names and amounts." : "Drop it here and the fees below take escrow's names and amounts."}</span>}
                {on && <button type="button" onClick={pick} style={link}>{feesFrom ? "Read another statement" : "Read a statement (PDF or photo)"}</button>}
                {pricing && onSeeFees && <button type="button" onClick={onSeeFees} style={link}>See the fees</button>}
                {onUndo && <button type="button" onClick={onUndo} style={{ ...link, color: T.textSecondary }}>Undo</button>}
              </>
            )}
          </div>
          {settled && st.status !== "reading" && <MatchLine disclosure={feesFrom?.kind === "closing_disclosure"} T={T} fmt2={fmt2} settled={settled} narrow={narrow} onRestore={onRestore} onRelease={onRelease} />}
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
        <Review T={T} Note={Note} fmt={fmt} fmt2={fmt2} isRefi={isRefi} hoa={hoa} loan={loan} terms={terms} loanType={loanType} noPayoff={payoffMissed(st.statement, { isRefi, balance: terms.balance, settled: settled?.terms })} read={st.statement} held={heldStatus(st.statement, feesFrom, settled?.terms, { isRefi })}
          feeLabels={feeLabels} current={current} blueprint={blueprint}
          onClose={() => setSt({ status: "idle" })}
          onDrop={(id) => setSt({ status: "review", statement: withoutLine(st.statement, id) })}
          onApply={(plan, statement) => { onApply?.(planPatch(plan, statement, current, { exemption: terms.exemption || 0 }), statement, plan); setSt({ status: "idle" }); }} />
      )}
    </div>
  );
}

function TwoWay({ T, phone, label, on, off, yes, set }) {
  return (
    <span role="radiogroup" aria-label={label} style={{ display: "inline-flex", alignSelf: phone ? "flex-start" : "center", padding: 2, borderRadius: 9999, background: T.inputBg, border: `1px solid ${T.inputBorder}`, flexShrink: 0 }}>
      {[[false, off], [true, yes]].map(([k, text]) => (
        <button key={text} type="button" role="radio" aria-checked={on === k} onClick={on === k ? undefined : () => set(k)}
          style={{ border: "none", borderRadius: 9999, padding: "6px 13px", minHeight: phone ? 40 : 32, fontSize: 12.5, fontWeight: 700, fontFamily: FONT, cursor: on === k ? "default" : "pointer", whiteSpace: "nowrap", background: on === k ? T.blue : "transparent", color: on === k ? "#fff" : T.textSecondary }}>{text}</button>
      ))}
    </span>
  );
}

const pctText = (v) => `${Number(Number(v).toFixed(4))}%`;
// What the figure takes the place of, so a typed one is never replaced quietly.
function insNote(f, current, isRefi, fmt2) {
  const year = Number(isRefi ? current.refiAnnualIns : current.annualIns) || 0;
  const saved = `Saved as ${fmt2(f.annualIns)} a year`;
  if (!year) return `${saved}.`;
  return !isRefi && current.annualInsAuto ? `${saved}, in place of the Blueprint's estimate for this price.` : `${saved}, in place of the ${fmt2(year)} a year set on this scenario.`;
}
const MONTHLY_NAME = { ins: "Monthly insurance", tax: "Monthly property tax", hoa: "Monthly HOA dues" };
/** Where the monthly figure comes from, in the statement's own numbers. */
function sourceNote(m, paper, fmt2) {
  const parts = m.of ? m.of.map((v) => fmt2(v)).join(" + ") : "";
  if (m.key === "hoa") {
    return [m.of ? `${m.of.length} associations on the ${paper}: ${parts} a month.` : `${m.split ? "Worked out from the days on" : "The dues on"} the ${paper}.`, "Transfer, move-in, document and other one-time HOA charges are not in it."].join(" ");
  }
  if (m.from === "premium") {
    const paid = m.outside ? (m.outside < m.year ? `, ${fmt2(m.outside)} of it paid outside closing` : ", paid outside closing") : "";
    return `A twelfth of the year's premium on the ${paper}, ${fmt2(m.year)}${paid}${m.of ? `: ${parts}` : ""}.${m.held ? ` The impound line collects ${fmt2(m.held)} a month, ${fmt2(m.held * 12)} a year: the premium is the bill, so it is used.` : ""}`;
  }
  const lines = m.of ? `${m.of.length} lines on the ${paper}: ${parts} a month.` : "";
  return m.other ? `${lines} The impound line collects ${fmt2(m.amount)} a month; the year's premium, ${fmt2(m.other.year)}, comes to ${fmt2(m.other.month)}. The impound line's is used.`.trim() : lines;
}
function taxNote(f, current, isRefi, fmt2) {
  if (isRefi) return current.refiTaxAssessedMode ? "Replaces the tax worked out from the home's value." : Number(current.refiAnnualTax) > 0 ? `Replaces the ${fmt2(Number(current.refiAnnualTax))} a year set on this scenario.` : "";
  const typed = current.taxRateLocked === false && Number(current.taxBaseRateOverride) > 0;
  const had = Number(current.fixedAssessments) || 0;
  return `${typed ? `The tax rate set on this scenario, ${pctText(current.taxBaseRateOverride)}, becomes` : "The tax rate becomes"} ${pctText(f.taxBaseRateOverride)}${!had ? "." : f.fixedAssessments ? `; the ${fmt2(had)} a year of fixed assessments stays.` : `; the ${fmt2(had)} a year of fixed assessments comes off, since it is more than this bill.`}`;
}

const inPayment = ({ tax, ins }) => (tax && ins ? "both in the payment" : tax ? "only the tax in the payment" : ins ? "only the insurance in the payment" : "both out of the payment");
/** What the document says about the escrow account, in one sentence. */
function escrowText(e, statement, paper) {
  if (!e.tax && !e.ins) return statement.escrow?.account === false ? `The ${paper} says there is no escrow account: tax and insurance are paid by the owner, outside the payment.` : `The ${paper} collects no impounds: tax and insurance are paid by the owner, outside the payment.`;
  return `The ${paper} ${e.lines ? "collects impounds" : "says there is an escrow account"}, with ${inPayment(e)}.`;
}

function Review({ T, Note, fmt, fmt2, isRefi, hoa, loan, terms, loanType, read, held, noPayoff = null, feeLabels, current, blueprint, onClose, onDrop, onApply }) {
  // Final or an estimate: the status this scenario already holds for this same
  // statement stays, whatever a second read makes of it, until it is changed here.
  const [estimated, setEstimated] = useState(null);
  const status = estimated ?? (held ? held.was : read.estimated);
  const statement = useMemo(() => (status === read.estimated ? read : { ...read, estimated: status }), [read, status]);
  const [picks, setPicks] = useState({});
  // The lender's fees (A and B): null until picked, when the statement decides.
  const [lender, setLender] = useState(null);
  // The statement's own figures: null until picked, when Final means yes.
  const [lock, setLock] = useState(null);
  // Monthly insurance and tax off the impound lines: { ins, tax }, unset until ticked or unticked.
  const [monthly, setMonthly] = useState({});
  // The old loan's balance and what is in the payment: null until picked, when a final document's are used.
  const [balance, setBalance] = useState(null);
  const [escrow, setEscrow] = useState(null);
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
  // The page behind stays put while this is open.
  useEffect(() => {
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = was; };
  }, []);

  const type = isRefi ? "refi" : "purchase";
  const meta = useMemo(() => feeMetaFor(type).filter((m) => m.key !== "discountAmt"), [type]);
  const sections = feeSectionsFor(type);
  const plan = useMemo(() => buildPlan(statement, { isRefi, hoa, picks, loanType, lender: lender || undefined, lock: lock ?? undefined, monthly, monthlyNow: { ins: terms.ins, tax: terms.tax },
    balance: balance ?? undefined, balanceNow: terms.balance ?? null, escrow: escrow ?? undefined, escrowNow: { tax: !!terms.escrow?.tax, ins: !!terms.escrow?.ins } }),
  [statement, isRefi, hoa, picks, loanType, lender, lock, monthly, terms.ins, terms.tax, balance, terms.balance, escrow, terms.escrow?.tax, terms.escrow?.ins]);
  const unsplit = unsplitMonthly(statement);
  const hasHoa = hoa > 0 || plan.monthly.some((m) => m.key === "hoa" && m.use); // the transfer fee's own row
  const early = interestEarly(statement);
  const sellers = statement.lines.find((l) => l.id === statement.sellerLine);
  const paper = statement.kind === "closing_disclosure" ? "Closing Disclosure" : "statement";
  const inInfo = new Set(plan.info.map((i) => i.id));
  const feeLines = statement.lines.filter((l) => l.role === "fee" || l.role === "points" || l.role === "credit" || l.role === "other" || (l.role === "mi" && !inInfo.has(l.id)) || l.role === "proration");
  const back = (l) => (l.role === "proration" || l.role === "other") && l.credit > l.debit; // money that comes back to the buyer
  // The rest of the column, by what it is, with every line under it.
  const groups = Object.keys(ROLE_NAME).map((role) => {
    const lines = plan.info.filter((i) => i.role === role);
    return { role, lines, total: Math.round(lines.reduce((s, i) => s + i.amount, 0) * 100) / 100 };
  }).filter((g) => g.lines.length);
  const moves = plan.settled ? [
    !isRefi && terms.price > 0 && Math.abs(terms.price - statement.price) >= 0.005 && `the price from ${fmt2(terms.price)} to ${fmt2(statement.price)}`,
    terms.loan > 0 && Math.abs(terms.loan - plan.settled.loan) >= 0.005 && `the loan from ${fmt2(terms.loan)} to ${fmt2(plan.settled.loan)}`,
    statement.date && terms.date && terms.date !== statement.date && `the closing date from ${mdy(terms.date)} to ${mdy(statement.date)}`,
  ].filter(Boolean) : [];
  // What each monthly figure would write, ticked or not, to say what it replaces.
  const monthlyRows = plan.monthly.map((m) => {
    const f = monthlyFields({ ...plan, monthly: [{ ...m, use: true }] }, current, { exemption: terms.exemption || 0 });
    return { ...m, now: m.key === "hoa" ? Number(hoa) || 0 : Number(terms[m.key]) || 0, note: m.key === "ins" ? insNote(f, current, isRefi, fmt2) : m.key === "hoa" ? (hoa > 0 ? `This scenario has ${fmt2(hoa)} a month.` : "") : taxNote(f, current, isRefi, fmt2), source: sourceNote(m, paper, fmt2), writes: Object.keys(f).length > 0 };
  }).filter((m) => m.writes);
  const silentParts = plan.settled ? ["points", "A", "B", "interest", "premium", "impounds"].filter((k) => plan.settled.parts[k] === null).map((k) => partName(k).replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())) : [];
  const used = (l) => picks[l.id]?.use !== false;
  const setPick = (id, p) => setPicks((prev) => ({ ...prev, [id]: { ...prev[id], ...p } }));
  const nowOf = (key) => (key && !(current.hiddenFees || []).includes(key) ? Number(current[key]) || 0 : 0);
  const secName = (id) => FEE_SECTIONS.find((s) => s.id === id)?.title || id;

  // Two cells per line: the section it goes under, then the row in that
  // section (a standard row, or a new row with a name). Both are read off the
  // statement and can be changed (Chris 2026-12-22).
  const SEC_SHORT = { A: "Origination", B: "Cannot shop for", C: "Can shop for", E: "Government", H: "Other costs" };
  const field = { width: "100%", minWidth: 0, boxSizing: "border-box", fontFamily: FONT, fontSize: 12.5, padding: "6px 8px", minHeight: phone ? 40 : 0, borderRadius: 8, border: `1px solid ${T.inputBorder}`, background: T.inputBg, color: T.text };
  const where = (l) => {
    const p = picks[l.id] || {};
    const key = p.key !== undefined ? p.key : l.key;
    const sec = key === "hoaTransferFee" ? "H" : key ? sectionOfKey(key) : (p.sec !== undefined ? p.sec : l.sec) || (isRefi ? "C" : "H");
    return { key: key || null, sec };
  };
  const rowsIn = (sec) => [...meta.filter((m) => m.section === sec), ...(sec === "H" && hasHoa && !meta.some((m) => m.key === "hoaTransferFee") ? [{ key: "hoaTransferFee", label: "HOA Transfer Fee" }] : [])];
  const secCell = (l) => {
    if (l.role === "points") return <span style={{ color: T.textSecondary }}>A · Origination</span>;
    if (l.role === "credit" || l.role === "other" || back(l)) return <span style={{ color: T.textSecondary }}>{l.role === "other" && !back(l) ? "Nets to zero" : isRefi ? "Credits to borrower" : "Credits to buyer"}</span>;
    if (l.role === "mi") return <span style={{ color: T.textSecondary }}>B · Cannot shop for</span>;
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
    if (l.role === "other" || l.role === "mi" || (l.role === "credit" && isRefi && l.key !== "lenderCredit")) return <span style={{ color: T.textSecondary }}>{l.role === "other" && !back(l) ? "Charged and credited the same amount: no row" : "A new row"}</span>;
    if (l.role === "credit") return <span style={{ color: T.textSecondary }}>{{ sellerCredit: "Seller Credit", lenderCredit: "Lender Credits", realtorCredit: "Realtor Credit" }[l.key]}</span>;
    if (l.role === "proration") return <span style={{ color: T.textSecondary }}>{prorationText(l)}</span>;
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
    if (l.role === "proration" || l.role === "other" || l.role === "mi") return "New";
    const key = picks[l.id]?.key !== undefined ? picks[l.id].key : l.key;
    return key ? fmt2(nowOf(key)) : "New";
  };
  const amt = (l) => fmt2(l.role === "credit" ? l.credit : ["proration", "other", "mi"].includes(l.role) ? Math.abs(l.credit - l.debit) : l.debit);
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
              {[statement.address, statementDate(statement), statement.loan > 0 && `${fmt(statement.loan)} loan`].filter(Boolean).join(" · ")}
            </div>
          </div>
          <button aria-label="Close" onClick={onClose} style={{ background: T.pillBg, border: "none", borderRadius: 9999, width: 44, height: 44, cursor: "pointer", color: T.textSecondary, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Icon name="x" size={16} />
          </button>
        </div>

        <div style={{ overflowY: "auto", overscrollBehavior: "contain", padding: "14px 20px", flex: 1, minHeight: 0 }}>
          {noPayoff && Note && (
            <Note color={T.red} label="Statement · payoff not read" style={{ marginBottom: 10 }}>
              The payoff of the current loan was not read{noPayoff.amount > 0 ? <>: the {paper} prints {fmt2(noPayoff.amount)} paid off, and no line here carries it</> : <> off this {paper}, so the lines do not add up</>}. Read it again before applying: without the payoff, cash to close is wrong.
            </Note>
          )}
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
          {sellers && Note && (
            <Note color={T.orange} label="Statement · maybe the seller's" style={{ marginBottom: 10 }}>
              The lines are over by exactly {fmt2(sellers.debit)}, and {sellers.label} is printed more than once. That one looks like the seller's.
              <div style={{ marginTop: 6 }}><button type="button" onClick={() => onDrop(sellers.id)} style={actionStyle(T, phone, T.blue)}>Leave it out</button></div>
            </Note>
          )}
          {statement.sumsOk === null && statement.dueOk === true && (
            <div style={{ fontSize: 12.5, color: T.green, fontWeight: 600, lineHeight: 1.5, marginBottom: 10 }}>
              <Icon name="check" size={13} /> Every line read adds up to the printed balance: {balanceText(fmt2, statement.balance)}.
            </div>
          )}
          {statement.sumsOk === null && statement.dueOk !== true && Note && (
            <Note color={T.orange} label="Statement · no totals read" style={{ marginBottom: 10 }}>
              The statement's totals could not be read, so the lines could not be checked against them. Check each one before applying.
            </Note>
          )}
          {held && typeof held.read === "boolean" && (
            <div style={{ display: "flex", flexDirection: phone ? "column" : "row", alignItems: phone ? "stretch" : "center", gap: phone ? 8 : 14, border: `1px solid ${T.orange}`, borderRadius: 12, padding: "10px 14px", marginBottom: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>Final or an estimate</div>
                <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.45, marginTop: 2 }}>
                  This scenario already has this {paper} as {held.was ? "an estimate" : "final"}. This read took it for {held.read ? "an estimate" : "final"}. {statement.estimated === held.was ? "It stays as it was unless you change it." : `Applying marks it ${statement.estimated ? "an estimate" : "final"}.`}
                </div>
              </div>
              <TwoWay T={T} phone={phone} label="Is this statement final" on={statement.estimated === false} off="Estimate" yes="Final" set={(v) => setEstimated(!v)} />
            </div>
          )}
          {statement.issuedEarly && (
            <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginBottom: 10 }}>
              This Closing Disclosure was issued {mdy(statement.issuedEarly)}, before the closing. If the lender sent a later one, read that one instead.
            </div>
          )}
          {statement.addressMatch === false && Note && (
            <Note color={T.orange} label="Statement · another address" style={{ marginBottom: 10 }}>
              This statement is for {statement.address}, not the address on this scenario.
            </Note>
          )}
          {statement.dueOk === false && Note && (
            <Note color={T.red} label="Statement · balance does not agree" style={{ marginBottom: 10 }}>
              The lines come to {balanceText(fmt2, statement.lineBalance)}; the balance read off the statement is {balanceText(fmt2, statement.balance)}. A line or the balance was misread: check them before applying.
            </Note>
          )}
          {statement.dueFlipped && Note && (
            <Note color={T.orange} label="Statement · which way the balance goes" style={{ marginBottom: 10 }}>
              The reader had the balance the wrong way round. By the lines it is {balanceText(fmt2, statement.balance)}, and that is what is used. Check it against the statement.
            </Note>
          )}
          {moves.length > 0 && Note && (
            <Note color={T.blue} label="Brought to the statement's" style={{ marginBottom: 10 }}>
              Applying moves {moves.length > 1 ? `${moves.slice(0, -1).join(", ")} and ${moves[moves.length - 1]}` : moves[0]}.
            </Note>
          )}
          {otherLoan && !plan.settled && Note && (
            <Note color={T.orange} label="Statement · another loan amount" style={{ marginBottom: 10 }}>
              The statement's loan is {fmt(statement.loan)}; this scenario's is {fmt(loan)}. Fees priced on the loan (points, the lender's title insurance) are the statement's.
            </Note>
          )}
          <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginBottom: 12 }}>
            Read by software: check it against the statement. Untick a line to leave it out. Each line shows the section it goes under and the row it fills there: change either, or make it a new row and name it. Nothing changes until you apply.
          </div>

          {plan.canLock && (
            <div style={{ display: "flex", flexDirection: phone ? "column" : "row", alignItems: phone ? "stretch" : "center", gap: phone ? 8 : 14, border: `1px solid ${T.cardBorder}`, borderRadius: 12, padding: "10px 14px", marginBottom: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>Price, loan, date, prepaids, impounds, taxes and money received</div>
                <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.45, marginTop: 2 }}>
                  {plan.lock
                    ? `Used exactly as printed, so the Blueprint comes to its balance: ${balanceText(fmt2, statement.balance)}. They stay until the price, loan, rate, closing date or payoffs are changed.`
                    : `The Blueprint keeps working these out from the closing date, the rate and the tax and insurance figures.${statement.estimated === false ? "" : " This is not a final statement, so its figures can still move."}`}{plan.lock && statement.estimated !== false ? " This is an estimate: read the final one when it comes." : ""}
                </div>
              </div>
              <TwoWay T={T} phone={phone} label="Whose figures to use" on={plan.lock} off="Keep mine" yes="Use the statement's" set={setLock} />
            </div>
          )}
          <div style={{ display: "flex", flexDirection: phone ? "column" : "row", alignItems: phone ? "stretch" : "center", gap: phone ? 8 : 14, border: `1px solid ${T.cardBorder}`, borderRadius: 12, padding: "10px 14px", marginBottom: 14 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>Lender fees (sections A and B)</div>
              <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.45, marginTop: 2 }}>
                {plan.keepLender
                  ? (plan.hasLender ? "The statement's lender lines are written; a lender row it does not list stays as it is." : "This statement lists none, so yours stay as they are: origination, points, underwriting, appraisal and the rest.")
                  : (plan.hasLender ? "Sections A and B become the statement's. A lender row it does not list is taken off." : "This statement lists none, so every lender row and the points would be taken off.")}
              </div>
            </div>
            <TwoWay T={T} phone={phone} label="What happens to the lender fees" on={!plan.keepLender} off="Keep mine" yes="Use the statement's" set={(v) => setLender(v ? "replace" : "keep")} />
          </div>

          {plan.balance?.blank && (
            <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginBottom: 14 }}>
              This scenario has no current loan balance, so the payoff on the {paper}, <strong style={{ color: T.text }}>{fmt2(plan.balance.payoff)}</strong>, becomes it.{terms.payment > 0 ? "" : " No current payment is entered, so the savings stay blank until it is."}
            </div>
          )}
          {plan.balance && !plan.balance.blank && (
            <div style={{ display: "flex", flexDirection: phone ? "column" : "row", alignItems: phone ? "stretch" : "center", gap: phone ? 8 : 14, border: `1px solid ${T.cardBorder}`, borderRadius: 12, padding: "10px 14px", marginBottom: 14 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>Current loan balance</div>
                <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.45, marginTop: 2 }}>
                  Current loan balance is {fmt2(plan.balance.now)}; the {paper} paid off {fmt2(plan.balance.payoff)}. That is too far apart to be interest and fees. {plan.balance.use
                    ? `The payoff becomes the current balance, which the savings, the debts and the tax pages read.${terms.payment > 0 ? " Check the current payment too: it stays as entered." : " No current payment is entered, so the savings stay blank until it is."}`
                    : "The balance stays as it is, and the savings are worked out on it."}
                </div>
              </div>
              <TwoWay T={T} phone={phone} label="Which current loan balance to use" on={plan.balance.use} off="Keep mine" yes="Use the payoff" set={setBalance} />
            </div>
          )}
          {plan.escrow && (
            <div style={{ display: "flex", flexDirection: phone ? "column" : "row", alignItems: phone ? "stretch" : "center", gap: phone ? 8 : 14, border: `1px solid ${T.cardBorder}`, borderRadius: 12, padding: "10px 14px", marginBottom: 14 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>Tax and insurance in the payment</div>
                <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.45, marginTop: 2 }}>
                  {escrowText(plan.escrow, statement, paper)} {plan.escrow.use ? "The Blueprint follows it." : `The Blueprint keeps ${inPayment(plan.escrow.was)}.`}
                </div>
              </div>
              <TwoWay T={T} phone={phone} label="Whose escrow answer to use" on={plan.escrow.use} off="Keep mine" yes={`Use the ${statement.kind === "closing_disclosure" ? "disclosure" : "statement"}'s`} set={setEscrow} />
            </div>
          )}
          {early && (
            <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginBottom: 14 }}>
              Prepaid interest on the {paper} starts {mdy(early)}, before the {mdy(statement.date)} closing: interest runs from the day the lender sends the money. It is used as printed.
            </div>
          )}
          {unsplit !== null && (
            <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginBottom: 14 }}>
              The {paper} puts taxes, insurance and assessments at <strong style={{ color: T.text }}>{fmt2(unsplit)}</strong> a month together and does not print the split, {plan.monthly.some((m) => m.key === "ins" || m.key === "tax")
                ? "so it is only told here: what the lines do show is under Monthly payment."
                : <>so the monthly tax and insurance here ({fmt2(Number(terms.tax) || 0)} and {fmt2(Number(terms.ins) || 0)}, {fmt2((Number(terms.tax) || 0) + (Number(terms.ins) || 0))} together) stay as they are.</>}
            </div>
          )}

          {plan.hoaUnclear && (
            <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginBottom: 14 }}>
              The {paper} charges HOA dues, but not for a period that says what a month is. Monthly HOA dues here stay at <strong style={{ color: T.text }}>{fmt2(Number(hoa) || 0)}</strong>: set them by hand if that is wrong.
            </div>
          )}
          {plan.insApart && (
            <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginBottom: 14 }}>
              The only insurance on the {paper} is a flood, wind and hail, earthquake or association policy, which is never taken as the homeowner's premium. Monthly insurance here stays at <strong style={{ color: T.text }}>{fmt2(Number(terms.ins) || 0)}</strong>: check it against the homeowner's policy.
            </div>
          )}
          {monthlyRows.length > 0 && (
            <div style={{ border: `1px solid ${T.cardBorder}`, borderRadius: 12, padding: "10px 14px", marginBottom: 14 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>Monthly payment</div>
              <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.45, marginTop: 2 }}>
                What the {paper} says tax, insurance and HOA dues come to each month.{statement.estimated === false ? "" : " This is not a final statement, so it can still change."} Cash to close does not depend on it.
              </div>
              {monthlyRows.map((m) => (
                <div key={m.key} style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", alignItems: "center", padding: "10px 0 2px" }}>
                  <span style={{ flex: "1 1 260px", minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: m.use ? T.text : T.textSecondary }}>{MONTHLY_NAME[m.key]} {fmt2(m.now)} → {fmt2(m.amount)}</span>
                    {m.source && <span style={{ display: "block", fontSize: 12, color: T.textTertiary, lineHeight: 1.45, marginTop: 1 }}>{m.source}</span>}
                    {m.apart && <span style={{ display: "block", fontSize: 12, color: T.textTertiary, lineHeight: 1.45, marginTop: 1 }}>A flood, wind and hail, earthquake or association policy on the {paper} is not in it.</span>}
                    {m.note && <span style={{ display: "block", fontSize: 12, color: T.textTertiary, lineHeight: 1.45, marginTop: 1 }}>{m.note}</span>}
                  </span>
                  <TwoWay T={T} phone={phone} label={`Whose ${MONTHLY_NAME[m.key].toLowerCase()} to use`} on={m.use} off="Keep mine" yes={`Use the ${statement.kind === "closing_disclosure" ? "disclosure" : "statement"}'s`} set={(v) => setMonthly((p) => ({ ...p, [m.key]: v }))} />
                </div>
              ))}
            </div>
          )}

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
                {headingUnder(l.section, l.label) && <div style={{ fontSize: 11.5, color: T.textTertiary, marginTop: 1 }}>{headingUnder(l.section, l.label)}</div>}
              </div>
            );
            if (phone) {
              return (
                <div key={l.id} style={{ padding: "10px 0", borderBottom: `1px solid ${T.separator}`, opacity: used(l) ? 1 : 0.6 }}>
                  <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <label style={{ width: 40, minHeight: 40, margin: "-8px -14px -8px 0", display: "flex", alignItems: "center", cursor: "pointer" }}>{check}</label>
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

          {groups.length > 0 && (
            <div style={{ marginTop: 16, border: `1px solid ${T.cardBorder}`, borderRadius: 12, padding: "12px 14px" }}>
              <div style={{ ...head, marginBottom: 4 }}>{plan.settled ? "Used exactly as printed" : "Left as the Blueprint works them out"}</div>
              <div style={{ fontSize: 12, color: T.textTertiary, lineHeight: 1.45, marginBottom: 6 }}>
                {plan.settled ? "The Blueprint shows these in place of its own math, each in its own place on Costs." : "These follow the closing date, the rate and the tax and insurance figures. Change those to bring them in line."}
              </div>
              {groups.map((g) => {
                const flip = g.role === "loan" || g.role === "deposit";
                const total = flip ? -g.total : g.total;
                const mine = blueprint[g.role];
                const off = typeof mine === "number" && Math.abs(mine - total) >= 0.005;
                return (
                  <div key={g.role} style={{ padding: "6px 0", borderTop: `1px solid ${T.separator}` }}>
                    <div style={{ display: "flex", gap: 10, justifyContent: "space-between", alignItems: "baseline", fontSize: 13, flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 600 }}>{g.role === "payoff" && !isRefi ? "Debts paid at closing" : ROLE_NAME[g.role]}</span>
                      <span style={{ textAlign: "right", marginLeft: "auto" }}>
                        <strong>{signed(fmt2, total)}</strong>
                        {off && <span style={{ color: plan.settled ? T.textTertiary : T.orange, marginLeft: 8 }}>{plan.settled ? "was" : "Blueprint"} {signed(fmt2, mine)}</span>}
                      </span>
                    </div>
                    {g.lines.map((i) => (
                      <div key={i.id} style={{ display: "flex", gap: 10, justifyContent: "space-between", fontSize: 12, color: T.textTertiary, lineHeight: 1.5 }}>
                        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{i.label}</span>
                        {g.lines.length > 1 && <span style={{ flexShrink: 0 }}>{signed(fmt2, flip ? -i.amount : i.amount)}</span>}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
          {plan.settled && silentParts.length > 0 && (
            <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginTop: 10 }}>
              This statement lists no lender charges, so {silentParts.join(", ")} stay the Blueprint's own.
            </div>
          )}
          {statement.funds > 0 && !plan.settled && (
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
          <button type="button" onClick={() => onApply(plan, statement)} style={btn(true)}>Apply to this scenario</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
