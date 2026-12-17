// src/components/DpaSection.jsx
//
// Down Payment Assistance (Chris 2026-12-16): CalHFA's MyHome, ZIP and
// MyAccess on a California purchase, on a Conventional, FHA or VA first (VA
// gets MyHome only: ZIP and MyAccess ride on CalPLUS Conventional / FHA). Picked from two rounds of mockups
// (.claude/mockups/dpa-calhfa/dpa-options.html): option A, the loan officer's
// view, is the one view for everyone (Chris: "the loan officer view should
// just be default view for both"), with option C's one-line trade on top. A
// client sees all of it except the comp note and Apply.
//
// Every figure comes from lib/calhfa.js (`paths`, `checks`); nothing is worked
// out here. Rates are CalHFA's posted rates of the day (api/calhfa-rates.js):
// without them the help and the cash still show and the rate and payment wait.
// CSS: "Down Payment Assistance" in index.css.
import React, { useState } from "react";
import TabCard from "./TabCard.jsx";
import { CompEye, CompHideButton, useCompHidden } from "./CompHide.jsx";
import { useWidth } from "../lib/useWidth.js";
import { useSharedOpen } from "../lib/sharedOpen.js";
import { dpaOwedAt, calhfaFeeCap, myHomePctFor, CALHFA_RULES } from "../lib/calhfa.js";

const pct3 = (r) => (r == null ? "N/A" : `${Number(r).toFixed(3)}%`);
const pctOf = (p) => `${parseFloat((p * 100).toFixed(2))}%`;

function Tick({ ok }) {
  return (
    <span className={`bp-dpa-dot ${ok === true ? "ok" : ok === false ? "no" : "ask"}`} aria-hidden="true">
      <svg viewBox="0 0 10 10">{ok === true
        ? <path d="M2 5.2l2 2 4-4.4" />
        : ok === false ? <path d="M3 3l4 4M7 3l-4 4" /> : <path d="M3 5h4" />}</svg>
    </span>
  );
}

export default function DpaSection({ T, fmt, Note, paths, checks, ratesState, dpa, setDpa, isLo, readOnly, onApply, onRemove, onSetComp, compPct, loanType }) {
  const [wRef, w] = useWidth();
  const narrow = w > 0 && w < 640;
  const [localPick, setLocalPick] = useState(null);
  const compHidden = useCompHidden();
  const [howOpen, setHowOpen] = useSharedOpen("dpa.how", true);
  const canEdit = !!setDpa && !readOnly;
  const asked = (canEdit ? dpa.pick : localPick || dpa.pick) || dpa.applied;
  // "No help" is a loan of its own in the Rate card; this section is about the help.
  const pickKey = asked && asked !== "none" ? asked : "mh";
  const setPick = (k) => (canEdit ? setDpa({ pick: k }) : setLocalPick(k));
  const years = dpa.years || 7;

  const byKey = Object.fromEntries(paths.map((p) => [p.key, p]));
  const none = byKey.none, p = byKey[pickKey] || byKey.mh;
  if (!p || !none) return null;
  const haveRates = ratesState?.ok;
  const xName = (q) => (q.extraLoan ? (q.extraLoan.kind === "zip" ? `ZIP ${pctOf(q.extraLoan.pct)}` : "MyAccess") : null);
  const moreMo = p.payment != null && none.payment != null ? p.payment - none.payment : null;
  const mh = byKey.mh;
  const extraVsMh = p.extraLoan && p.payment != null && mh?.payment != null ? p.payment - mh.payment : null;
  const owed = dpaOwedAt(p, years);
  const cap = calhfaFeeCap(p.loan, p.comp);
  const applied = dpa.applied === p.key;
  const zipKinds = ["z2", "z3"];
  const va = p.kind === "VA";
  // What MyHome pays for on this file: with no down payment (VA) it is closing costs.
  const mhFor = p.down > 0 ? "down payment" : "closing costs";

  const card = (q) => (
    <button key={q.key} type="button" className={`bp-dpa-prog${q.key === p.key ? " on" : ""}${!q.available && haveRates ? " na" : ""}`} onClick={() => setPick(q.key)} aria-pressed={q.key === p.key}>
      <span className="bp-dpa-over">{q.extraLoan ? "2nd + 3rd loan" : "2nd loan"}{dpa.applied === q.key ? " · applied" : ""}</span>
      <span className="bp-dpa-nm">{q.name}</span>
      <span className="bp-dpa-amt">{fmt(q.myHome.amount + (q.extraLoan?.amount || 0))}</span>
      <span className="bp-dpa-sub">{`${pctOf(myHomePctFor(q.kind))} of price${q.extraLoan ? ` + ${pctOf(q.extraLoan.pct)} of loan` : ""}`}</span>
      <span className="bp-dpa-dl">
        <span>First loan rate</span><b>{haveRates ? pct3(q.rate) : "--"}</b>
        <span>Payment (P&amp;I)</span><b>{q.payment != null ? fmt(q.payment) : "--"}</b>
        <span>You bring</span><b>{fmt(q.cash)}</b>
      </span>
    </button>
  );

  const how = va ? [
    ["A percent of", "3% of the price with a VA first, the lower of price or appraised value"],
    ["On this file", fmt(mh.myHome.amount)],
    ["Interest", mh.myHome.rate != null ? `${pct3(mh.myHome.rate)} simple, deferred` : "Simple interest at CalHFA's posted rate, deferred"],
    ["Monthly payment", "None"],
    ["Pays for", "Down payment or closing costs. With no down payment on a VA loan, it goes to closing costs and prepaids"],
    ["Lien", "2nd"],
    ["What it costs", haveRates ? (mh.rate === none.rate ? `Nothing on the rate: CalHFA VA is ${pct3(mh.rate)} with or without it` : `A first-loan rate of ${pct3(mh.rate)}, against ${pct3(none.rate)} with no help`) : "CalHFA's posted VA rate"],
    ["Paid back", "In full on a sale, refinance, payoff of the first loan, or default"],
    ["Lender fee", `Up to $${CALHFA_RULES.fees.myHome}`],
    ["ZIP and MyAccess", "Not with a VA first: they ride on CalPLUS Conventional and FHA loans"],
  ] : [
    ["A percent of", "3% of the price (3.5% with FHA), the lower of price or appraised value", "2% or 3% of the first loan amount: not the price, not the down payment", "2.5% of the first loan amount"],
    ["On this file", fmt(mh.myHome.amount), `2%: ${fmt(byKey.z2.extraLoan.amount)} · 3%: ${fmt(byKey.z3.extraLoan.amount)}`, fmt(byKey.acc.extraLoan.amount)],
    ["Interest", byKey.mh.myHome.rate != null ? `${pct3(byKey.mh.myHome.rate)} simple, deferred` : "Simple interest at CalHFA's posted rate, deferred", "0%", byKey.acc.extraLoan.rate != null ? `${pct3(byKey.acc.extraLoan.rate)} simple, deferred` : "Simple interest at CalHFA's posted rate, deferred"],
    ["Monthly payment", "None", "None", "None"],
    ["Pays for", "The down payment (CalHFA also allows closing costs)", "Closing costs and prepaids only, never the down payment", "Down payment or closing costs"],
    ["Lien", "2nd", "3rd, behind MyHome", "3rd, behind MyHome"],
    ["What it costs", haveRates ? `A first-loan rate of ${pct3(mh.rate)}, against ${pct3(none.rate)} with no help` : "A higher first-loan rate than no help", haveRates ? `A first-loan rate of ${pct3(byKey.z2.rate)} (2%) or ${pct3(byKey.z3.rate)} (3%)` : "A higher first-loan rate", haveRates ? `A first-loan rate of ${pct3(byKey.acc.rate)}` : "A higher first-loan rate"],
    ["Paid back", "In full on a sale, refinance, payoff of the first loan, or default", "The same", "The same"],
    ["Lender fee", `Up to $${CALHFA_RULES.fees.myHome}`, `Up to $${CALHFA_RULES.fees.zip}`, `Up to $${CALHFA_RULES.fees.access}`],
  ];
  const hiCol = zipKinds.includes(p.key) ? 1 : p.key === "acc" ? 2 : 0;
  const cols = va ? [["MyHome", "With CalHFA VA"]] : [["MyHome", "On every path"], ["ZIP", "CalPLUS loans only"], ["MyAccess", "CalPLUS Access only"]];
  const progKeys = ["mh", "acc", "z2", "z3"].filter((k) => byKey[k]);
  const progCount = progKeys.length + 1 + (va ? 1 : 0);

  return (
    <div className="bp-dpa" ref={wRef} style={{ "--dpa-ink": T.text, "--dpa-ink2": T.textSecondary, "--dpa-ink3": T.textTertiary, "--dpa-line": T.separator, "--dpa-card": T.card, "--dpa-blue": T.blue, "--dpa-green": T.green, "--dpa-orange": T.orange, "--dpa-red": T.red }}>
      <div className="bp-dpa-checks">
        {checks.map((c) => (
          <span key={c.key} className="bp-dpa-chk"><Tick ok={c.ok} />{c.label}{c.value && <b>{c.value}</b>}</span>
        ))}
      </div>
      <div className="bp-dpa-src">
        {haveRates
          ? <><i className="live" />Rates posted by CalHFA, {ratesState.asOf}{p.li ? " · the lower rate for income at or under 80% of area median" : ""}</>
          : ratesState?.loading ? <><i />Getting CalHFA's rates of the day</>
          : <><i className="off" />CalHFA's rates are not available right now. The help and the cash are below; the rates and payments wait for CalHFA's page.</>}
        {ratesState?.source && <>{haveRates ? " · " : " "}<a href={ratesState.source} target="_blank" rel="noreferrer">CalHFA's rate page</a></>}
      </div>

      <div className="bp-dpa-progs" style={{ gridTemplateColumns: `repeat(${Math.min(progCount, w >= 1000 || !w ? 5 : w >= 640 ? 3 : 2)}, minmax(0, 1fr))` }}>
        {progKeys.map((k) => card(byKey[k]))}
        {va && (
          <div className="bp-dpa-prog off">
            <span className="bp-dpa-tag">Not with VA</span>
            <span className="bp-dpa-nm">ZIP and MyAccess</span>
            <span className="bp-dpa-sub">CalHFA offers them only on CalPLUS Conventional and FHA first loans. Switch the loan type to see them.</span>
          </div>
        )}
        <div className="bp-dpa-prog off">
          <span className="bp-dpa-tag">Closed</span>
          <span className="bp-dpa-nm">Dream For All</span>
          <span className="bp-dpa-sub">20% of the price, up to $150,000, repaid with a share of the home's gain. Vouchers by drawing: the 2026 round closed March 16.</span>
        </div>
      </div>

      {moreMo != null && (
        <div className="bp-dpa-trade">
          {p.cash < none.cash ? <>{"Against no help, "}<b>{fmt(none.cash - p.cash)} less at closing</b>{Math.abs(moreMo) < 0.5 ? <>{" at "}<b>the same first-loan rate</b></> : <>{" and "}<b>{fmt(moreMo)} more a month</b></>}{". The help itself has no payment; it is paid back when the home is sold or refinanced."}</> : "No savings at closing on this path."}
        </div>
      )}

      <TabCard T={T} title={p.extraLoan ? "Three loans" : "Two loans"} figure={fmt(p.loan + p.myHome.amount + (p.extraLoan?.amount || 0))} style={{ background: T.card, borderRadius: 14, padding: "14px 16px", marginTop: 26 }}>
        <div className={`bp-dpa-liens${narrow ? " narrow" : ""}`}>
          <div>
            <div className="bp-dpa-lien">
              <span className="pos a">1st</span>
              <div><b>{p.first.replace(/ \((with|No) CalHFA DPA\)/, "")}</b><small>{`30 years · ${haveRates ? pct3(p.rate) : "rate --"} · ${`${pctOf(p.base / p.price)} of price${p.kind === "FHA" ? " plus the FHA upfront premium" : va ? (p.loan > p.base ? " plus the VA funding fee" : ", no funding fee") : ""}`}`}</small></div>
              <div className="v">{fmt(p.loan)}<small>{p.payment != null ? `${fmt(p.payment)}/mo P&I` : "--"}</small></div>
            </div>
            <div className="bp-dpa-lien">
              <span className="pos b">2nd</span>
              <div><b>MyHome</b><small>{`${p.myHome.rate != null ? `${pct3(p.myHome.rate)} simple interest` : "Simple interest"} · nothing a month · ${mhFor}`}</small></div>
              <div className="v">{fmt(p.myHome.amount)}<small>$0/mo</small></div>
            </div>
            {p.extraLoan && (
              <div className="bp-dpa-lien">
                <span className="pos c">3rd</span>
                <div><b>{xName(p)}</b><small>{p.extraLoan.kind === "zip" ? "0% interest · nothing a month · closing costs only" : `${p.extraLoan.rate != null ? `${pct3(p.extraLoan.rate)} simple interest` : "Simple interest"} · nothing a month · down payment or closing costs`}</small></div>
                <div className="v">{fmt(p.extraLoan.amount)}<small>$0/mo</small></div>
              </div>
            )}
          </div>
          <div className="bp-dpa-cash">
            <span className="bp-dpa-over light">You bring to closing</span>
            <div className="big">{fmt(p.cash)}</div>
            <div className="was">{`${fmt(none.cash)} with no help`}</div>
            <div className="row"><span>Down payment + closing costs</span><b>{fmt(p.down + p.costs)}</b></div>
            {p.credits > 0 && <div className="row"><span>Credits</span><b>{`−${fmt(p.credits)}`}</b></div>}
            <div className="row"><span>CalHFA help used</span><b>{`−${fmt(p.help)}`}</b></div>
            {isLo && !readOnly && onApply && (applied
              ? <div className="bp-dpa-applied"><span>Applied to this Blueprint</span><button type="button" className="bp-dpa-link light" onClick={onRemove}>Remove</button></div>
              : <button type="button" className="bp-dpa-apply" onClick={() => onApply(p)} disabled={!p.available && haveRates}>Apply to this Blueprint</button>)}
          </div>
        </div>
      </TabCard>

      {p.extraLoan?.unused > 0 && (
        <Note color={T.orange} label="ZIP · more than the costs" title={`${fmt(p.extraLoan.unused)} of the ZIP can't be used`}
          fact={{ value: fmt(p.extraLoan.used), label: "usable" }}>
          {`ZIP pays closing costs and prepaids only, and they come to ${fmt(Math.max(0, p.costs - p.credits))} after credits on this file.${isLo && !compHidden ? " The borrower-paid comp is a closing cost ZIP can pay." : ""}`}
        </Note>
      )}
      {p.myHome.amount - p.myHome.used >= 1 && (
        <Note label="MyHome · more than needed" title={`CalHFA lends up to ${fmt(p.myHome.amount)}; this file needs ${fmt(p.myHome.used)}`}
          fact={{ value: fmt(p.myHome.used), label: "used" }}>
          {`MyHome can't give cash back, so only what the ${p.down > 0 ? "down payment and closing costs" : "closing costs and prepaids"} need is borrowed, and only that is paid back.`}
        </Note>
      )}
      {extraVsMh != null && (
        <Note label="Rate · the cost of the third loan" title={`The ${xName(p)} isn't free: the first loan's rate goes from ${pct3(mh.rate)} to ${pct3(p.rate)}`}
          fact={{ value: `+${fmt(extraVsMh)}`, label: "a month" }}>
          {`${fmt(extraVsMh)} more a month than MyHome alone. The higher payment has cost more than the ${fmt(p.extraLoan.used)} it brings after ${extraVsMh > 0 ? Math.ceil(p.extraLoan.used / extraVsMh) : "--"} months.`}
        </Note>
      )}
      {isLo && compHidden && <div style={{ display: "flex", justifyContent: "flex-end" }}><CompEye T={T} style={{ background: T.card }} /></div>}
      {isLo && !compHidden && (
        <Note color={cap.over ? T.red : T.blue} label="Comp · CalHFA's fee cap · only you see this"
          title={p.comp > 0 ? `${compPct != null ? `${Number(compPct).toFixed(3)} points` : "Your comp"} is ${fmt(p.comp)}, ${cap.over ? "over" : "inside"} CalHFA's cap on lender fees of 3% of the loan (${fmt(cap.cap)})` : `No borrower-paid comp on this file. CalHFA allows lender fees up to ${fmt(cap.cap)}`}
          fact={{ value: fmt(Math.max(0, cap.left)), label: "left under the cap" }}
          action={<span style={{ display: "inline-flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {!readOnly && onSetComp && !va && Number(compPct) !== 2.25 && <button type="button" className="bp-dpa-pill" onClick={() => onSetComp(2.25)}>Set comp to 2.25%</button>}
            <CompHideButton T={T} />
          </span>}>
          {va
            ? "On CalHFA VA the cap is the greater of 3% of the loan or $3,000, or VA's own maximum fee requirements. VA limits what a veteran can be charged, so check with the wholesale lender what borrower-paid comp VA allows on this file before setting it."
            : "The cap is the greater of 3% of the loan or $3,000, for the lender's fees together. The same 3% is the Qualified Mortgage limit on points and fees. Check with the wholesale lender how it counts borrower-paid comp."}
        </Note>
      )}

      <TabCard T={T} title="When it's paid back" figure={owed.total != null ? `${fmt(owed.total)} due` : undefined} style={{ background: T.card, borderRadius: 14, padding: "14px 16px", marginTop: 26 }}>
        <div className="bp-dpa-hold">
          <span className="bp-dpa-over">Sell or refinance in</span>
          <input type="range" min="1" max="30" value={years} aria-label="Years until a sale or refinance"
            onChange={(e) => (canEdit ? setDpa({ years: Number(e.target.value) }) : null)} disabled={!canEdit} />
          <b>{years === 1 ? "1 year" : `${years} years`}</b>
        </div>
        <div className={`bp-dpa-owed${narrow ? " narrow" : ""}`}>
          <div><span className="bp-dpa-over">MyHome then</span><b>{owed.myHome != null ? fmt(owed.myHome) : "--"}</b><small>{p.myHome.rate != null ? `${fmt(p.myHome.used)} + ${pct3(p.myHome.rate)} a year` : `${fmt(p.myHome.used)} + CalHFA's posted rate`}</small></div>
          <div><span className="bp-dpa-over">{p.extraLoan ? `${xName(p)} then` : "Third loan"}</span><b>{p.extraLoan ? (owed.extra != null ? fmt(owed.extra) : "--") : "None"}</b><small>{p.extraLoan ? (p.extraLoan.kind === "zip" ? "no interest" : (p.extraLoan.rate != null ? `+ ${pct3(p.extraLoan.rate)} a year` : "+ CalHFA's posted rate")) : "MyHome only"}</small></div>
          <div><span className="bp-dpa-over">Higher payments by then</span><b>{moreMo != null ? fmt(moreMo * 12 * years) : "--"}</b><small>{moreMo != null ? `${fmt(moreMo)} × ${years * 12} months, against no help` : "waiting for CalHFA's rates"}</small></div>
        </div>
        <div className="bp-dpa-fine">CalHFA does not stay behind a new first loan, so a refinance to a lower rate pays these off too.</div>
      </TabCard>

      <TabCard T={T} title="How each one works" open={howOpen} onToggle={() => setHowOpen(!howOpen)} style={{ background: T.card, borderRadius: 14, padding: "14px 16px", marginTop: 26 }}>
        <div className={`bp-dpa-how${narrow ? " narrow" : va ? " one" : ""}`}>
          {!narrow && <div className="h" />}
          {!narrow && cols.map(([a, b], i) => <div key={a} className={`h${i === hiCol || i === 0 ? " hl" : ""}`}>{a}<small>{b}</small></div>)}
          {how.map((r) => (
            <React.Fragment key={r[0]}>
              <div className="l">{r[0]}</div>
              {r.slice(1).map((v, i) => <div key={i} className={`v${i === hiCol || i === 0 ? " hl" : ""}`}>{narrow && <span className="bp-dpa-over">{cols[i][0]}</span>}{v}</div>)}
            </React.Fragment>
          ))}
        </div>
      </TabCard>

      <div className="bp-dpa-fine" style={{ marginTop: 14 }}>
        {`An estimate, not an approval.${va ? " CalHFA VA needs a DU Approve/Eligible or LPA Accept (no manual underwriting), allows no manufactured homes, and its base loan can't pass the county's FHFA high-cost limit." : ""} CalHFA's program funds are limited, and a CalHFA-approved lender confirms eligibility. Payments are principal and interest on the first loan; mortgage insurance and the rest of the payment are in Monthly Payment.${loanType === "FHA" ? " FHA's 3% ZIP is posted only some days." : ""}`}
      </div>
    </div>
  );
}
