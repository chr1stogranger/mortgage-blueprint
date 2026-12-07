import React from "react";
import { FONT, MONO } from "../lib/fonts.js";
import TabCard from "../components/TabCard.jsx";
import MoneyCell from "../components/MoneyCell.jsx";
import { PillSet, Chip, Line, Over, linkBtn } from "../components/VaParts.jsx";
import { useShown, CountUp } from "../components/Motion.jsx";
import { useWidth } from "../lib/useWidth.js";
import { useSharedOpen } from "../lib/sharedOpen.js";
import { vaFundingFeeRate } from "../lib/finance.js";
import { currentHomeRow } from "../lib/currentHome.js";
import { VA_ERAS, VA_SERVICE_EXCEPTIONS, vaServiceCheck, normalizeVaElig, pickVaStatus } from "../lib/vaEntitlement.js";

/* ═══════════════════════════════════════════════════════════════
   VA ELIGIBILITY: Overview section (Chris 2026-12-06).
   Spec: .claude/mockups/va-entitlement-residual-SPEC.md; design:
   .claude/mockups/va-entitlement-residual.html.

   Three cards: Entitlement (how much with $0 down, what this price needs),
   Why part is in use (the four reasons, restoration, the what-if), and the
   Service check (va.gov's table). Every figure is calc.vaEnt, worked out in
   lib/vaEntitlement.js; nothing is computed here. Never a guess: with the
   COE figure or the county missing there is no down payment figure.
   ═══════════════════════════════════════════════════════════════ */

const usd = (v) => "$" + Math.round(Number(v) || 0).toLocaleString("en-US");
const pct1 = (v) => `${(Math.round((Number(v) || 0) * 10) / 10).toFixed(1)}%`;
const feePct = (r) => `${parseFloat((r * 100).toFixed(2))}%`;

export const REASONS = [
  { key: "open", label: "Old VA loan still open" },
  { key: "kept", label: "Paid off, kept the home" },
  { key: "loss", label: "Foreclosure or short sale" },
  { key: "assumed", label: "Someone assumed it" },
];
const WHO = [
  { key: "active", label: "Active duty" }, { key: "veteran", label: "Veteran" }, { key: "guard", label: "Guard" },
  { key: "reserve", label: "Reserve" }, { key: "spouse", label: "Surviving spouse" },
];
const COE = [{ key: "", label: "Not ordered" }, { key: "ordered", label: "Ordered" }, { key: "have", label: "In hand" }];

/** The bar: filled to the $0-down max, a tick for this home. */
function EntBar({ T, zeroDownMax, price }) {
  const [ref, shown] = useShown("vaelig.bar", 0.3);
  const top = Math.max(zeroDownMax || 0, price || 0, 1);
  const at = (v) => `${Math.max(0, Math.min(100, (v / top) * 100))}%`;
  // The $0-down mark is labelled under the bar and the home over it, so the
  // two never collide however close they sit. A label near an end hugs it.
  const anchor = (v) => { const f = v / top; return f > 0.7 ? "translateX(-100%)" : f < 0.2 ? "translateX(-4px)" : "translateX(-50%)"; };
  const tick = (v, color, text, below) => (
    <div style={{ position: "absolute", top: -7, bottom: -7, left: at(v), width: 2, marginLeft: -1, background: color, borderRadius: 1 }}>
      <span style={{ position: "absolute", [below ? "top" : "bottom"]: 22, left: "50%", transform: anchor(v), whiteSpace: "nowrap", fontSize: 11.5, color: T.textSecondary }}>{text}</span>
    </div>
  );
  return (
    <div ref={ref} aria-hidden="true" style={{ position: "relative", height: 14, borderRadius: 9999, background: T.pillBg, border: `1px solid ${T.inputBorder}`, margin: "34px 4px 34px" }}>
      <div className="bp-va-fill" style={{ position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 9999, width: shown ? at(zeroDownMax) : "0%", background: `linear-gradient(90deg, ${T.blue}, ${T.teal || T.blue})` }} />
      {tick(zeroDownMax, T.text, <><b style={{ color: T.text }}>{usd(zeroDownMax)}</b> with $0 down</>, true)}
      {price > 0 && tick(price, price > zeroDownMax ? T.orange : T.green, <><b style={{ color: price > zeroDownMax ? T.orange : T.green }}>This home</b> {usd(price)}</>, false)}
    </div>
  );
}

export default function VaEligibilityContent(props) {
  const { T, calc, vaElig, setVaElig, vaUsage, setVaUsage, salesPrice, isRefi, Note, reos } = props;
  const V = normalizeVaElig(vaElig);
  const ent = calc?.vaEnt || null;
  const [wRef, w] = useWidth();
  const two = w >= 760;
  const patch = (p) => setVaElig({ ...V, ...p });
  const patchSvc = (p) => setVaElig({ ...V, service: { ...V.service, ...p } });
  const [estOpen, setEstOpen] = useSharedOpen("vaelig.estimate", V.priorLoan != null);
  const [numRef, numShown] = useShown("vaelig.big", 0.3);
  if (!ent) return null;
  const partial = V.status === "partial";
  const price = isRefi ? 0 : (Number(salesPrice) || 0);
  const status = (
    <span style={{ display: "inline-flex", gap: 2 }}>
      {[["full", "Full"], ["partial", "Part in use"]].map(([k, l]) => (
        <button key={k} type="button" aria-pressed={V.status === k} onClick={() => pickVaStatus(k, { vaElig: V, setVaElig, vaUsage, setVaUsage })}
          style={{ border: "none", borderRadius: 9999, padding: "3px 10px", fontSize: 12, fontWeight: 650, cursor: "pointer", fontFamily: FONT, background: V.status === k ? T.blue : "transparent", color: V.status === k ? "#fff" : T.textSecondary }}>{l}</button>
      ))}
    </span>
  );

  /* ── Entitlement ── */
  const known = !ent.full && ent.zeroDownMax !== null;
  const fee = (p) => vaFundingFeeRate(vaUsage, p);
  const feeLine = (() => {
    if (vaUsage === "Disabled" || !(ent.downNeededPct > 0) || ent.downNeededPct >= 10 || !price) return "";
    const step = ent.downNeededPct < 5 ? 5 : 10;
    const now = fee(ent.downNeededPct), then = fee(step);
    return then < now ? ` At ${step}% (${usd(price * step / 100)}) the funding fee also drops from ${feePct(now)} to ${feePct(then)}.` : "";
  })();
  const entCard = (
    <TabCard T={T} title="Entitlement" chip={status} style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 14, padding: 18, marginBottom: 0 }}>
      {ent.full ? (
        <div ref={numRef} style={{ fontFamily: FONT }}>
          <Over T={T}>Full entitlement</Over>
          <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.05, color: T.text, marginTop: 6 }}>No VA loan limit</div>
          <div style={{ fontSize: 13, color: T.textSecondary, marginTop: 6, lineHeight: 1.5 }}>$0 down at any price the lender approves. VA guarantees 25% of the loan, so the lender does not need a down payment from you.</div>
          <div style={{ fontSize: 12.5, color: T.textTertiary, marginTop: 10, lineHeight: 1.5 }}>Full means the entitlement was never used, or the last VA loan was paid off and that home sold, or the entitlement was restored. Still own a home with a VA loan on it? Pick <button type="button" style={linkBtn(T)} onClick={() => pickVaStatus("partial", { vaElig: V, setVaElig, vaUsage, setVaUsage })}>Part in use</button>.</div>
        </div>
      ) : (
        <div style={{ fontFamily: FONT }}>
          <div ref={numRef}>
            <Over T={T}>Most you can borrow with nothing down</Over>
            <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.05, color: known ? T.text : T.textTertiary, marginTop: 6 }}>
              {known ? <CountUp value={ent.zeroDownMax} shown={numShown} format={usd} /> : "--"}
            </div>
            <div style={{ fontSize: 12.5, color: T.textSecondary, marginTop: 4 }}>{known ? "Above that, most lenders want 25% of the difference as a down payment." : "Shown once the county and the entitlement in use are in."}</div>
          </div>
          {known && <EntBar T={T} zeroDownMax={ent.zeroDownMax} price={price} />}
          <div style={{ marginTop: known ? 0 : 12 }}>
            <Line T={T} label={`County loan limit${ent.county ? ` (${ent.county}, one unit)` : " (one unit)"}`} right={ent.needsCounty ? <span style={{ color: T.orange, fontWeight: 650 }}>Set county</span> : usd(ent.countyLimit)} />
            <Line T={T} label="25% of it: the most VA will stand behind" right={ent.maxGuaranty === null ? "--" : usd(ent.maxGuaranty)} />
            <Line T={T} label="Entitlement in use" sub={ent.chargedIsEstimate ? "Estimate from the old loan: check the COE" : "\"Entitlement Charged\" on the COE"}
              right={<MoneyCell T={T} value={V.charged} allowBlank onCommit={(v) => patch({ charged: v })} prefix="$" placeholder={ent.chargedIsEstimate ? Math.round(ent.charged).toLocaleString("en-US") : "from COE"} ariaLabel="Entitlement charged, from the Certificate of Eligibility" />} />
            <Line T={T} total label="Entitlement left" right={ent.left === null ? "--" : usd(ent.left)} />
            <Line T={T} label="× 4 = most with $0 down" right={known ? usd(ent.zeroDownMax) : "--"} />
          </div>
          <div style={{ fontSize: 12.5, color: T.textSecondary, marginTop: 10, lineHeight: 1.5 }}>
            {estOpen || V.priorLoan != null ? (
              <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                Original amount of the old VA loan
                <MoneyCell T={T} value={V.priorLoan} allowBlank onCommit={(v) => patch({ priorLoan: v })} prefix="$" ariaLabel="Original amount of the old VA loan" />
                <span style={{ color: T.textTertiary }}>{V.priorLoan > 0 ? `25% of it is ${usd(V.priorLoan * 0.25)}. Marked estimate until the COE figure is typed.` : "25% of it stands in until the COE figure is typed."}</span>
              </span>
            ) : <>No COE yet? <button type="button" style={linkBtn(T)} onClick={() => setEstOpen(true)}>Estimate from the old loan</button>: 25% of the original loan amount.</>}
          </div>
          {ent.needsCounty && <Note color={T.orange} label="Entitlement · needs county" title="Set the county to work out the limit">The limit is 25% of the county's one-unit loan limit, so it needs the county from the property's ZIP.</Note>}
          {!ent.needsCounty && ent.needsCharged && <Note color={T.orange} label="Entitlement · needs the COE figure" title="Type the entitlement in use">It is the "Entitlement Charged" figure on the Certificate of Eligibility. Until then there is no down payment figure, rather than a guess.</Note>}
          {ent.smallLoan && <Note color={T.orange} label="Entitlement · small loan" title="Loans of $144,000 or less work differently">VA works these out with the $36,000 basic entitlement and its own guaranty schedule. Check the Certificate of Eligibility; no down payment figure is shown here.</Note>}
          {!isRefi && ent.downNeeded !== null && price > 0 && (ent.downNeeded > 0 ? (
            <Note color={T.orange} label="Down payment · entitlement" title="This price needs money down"
              fact={{ value: usd(ent.downNeeded), label: `${pct1(ent.downNeededPct)} down` }}>
              25% of {usd(price)} is {usd(price * 0.25)}. Entitlement covers {usd(ent.left)}; most lenders want the rest as the down payment.{feeLine}
            </Note>
          ) : (
            <Note color={T.green} label="Down payment · entitlement" title="This price is covered" fact={{ value: "$0", label: "down needed" }}>
              {usd(price)} is within the {usd(ent.zeroDownMax)} the entitlement covers with nothing down.
            </Note>
          ))}
        </div>
      )}
    </TabCard>
  );

  /* ── Why part is in use ── */
  const departing = currentHomeRow(reos || []);
  const departingName = departing && departing.occupancy === "Departing" ? (String(departing.address || "").trim() || "the home marked Departing") : null;
  const reasonText = {
    open: "Selling the old home and paying off its VA loan gives the entitlement back. A veteran who takes the loan over and substitutes their own entitlement does too.",
    kept: "The loan is paid off but the home is still theirs. VA can restore the entitlement once without a sale (the one-time restoration); after that it takes a sale.",
    loss: "VA paid the lender a claim on that loan. That part stays in use until VA is repaid.",
    assumed: "Someone took over the loan. If they are a veteran who substituted their own entitlement, this one comes back; otherwise it stays in use while the loan is open.",
  };
  const whyCard = partial && (
    <TabCard T={T} title="Why part is in use" style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 14, padding: 18, marginBottom: 0 }}>
      <div style={{ fontFamily: FONT }}>
        <div>{REASONS.map((r) => <Chip key={r.key} T={T} on={V.reason === r.key} onClick={() => patch({ reason: V.reason === r.key ? "" : r.key })}>{r.label}</Chip>)}</div>
        <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.55, marginTop: 4 }}>
          {V.reason ? reasonText[V.reason] : "Pick what happened with the last VA loan. Paid off with the home sold means the entitlement is full again."}
        </div>
        {V.reason === "open" && (
          <div style={{ marginTop: 8 }}>
            <button type="button" style={{ ...linkBtn(T), fontSize: 12.5 }} aria-pressed={V.restoreOnSale} onClick={() => patch({ restoreOnSale: !V.restoreOnSale })}>{V.restoreOnSale ? "Hide the what-if" : "What if the old home sells first?"}</button>
            {V.restoreOnSale && (
              <Note color={T.blue} label="Entitlement · if the old home sells" title="Back to full entitlement" fact={{ value: "$0", label: "down needed" }}>
                {departingName ? `Linked to ${departingName} on the REO list: once` : "Once"} it sells and its VA loan is paid off, the entitlement is full and $0 down has no limit. A what-if only: the loan above still uses part in use.
              </Note>
            )}
          </div>
        )}
      </div>
    </TabCard>
  );

  /* ── Service check ── */
  const svc = V.service;
  const check = vaServiceCheck(svc);
  const checkColor = { meets: T.green, short: T.red, exception: T.orange, ask: T.textSecondary }[check.key];
  const checkWord = { meets: "Meets it", short: "Short of it", exception: "Counts with the discharge", ask: "VA decides" }[check.key];
  const sel = { background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 9, padding: "6px 9px", color: T.text, fontSize: 13, fontWeight: 600, fontFamily: FONT, maxWidth: "100%" };
  const svcCard = (
    <TabCard T={T} title="Service check" style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 14, padding: 18, marginBottom: 0 }}>
      <div style={{ fontFamily: FONT }}>
        <div>{WHO.map((o) => <Chip key={o.key} T={T} on={svc.who === o.key} onClick={() => patchSvc({ who: svc.who === o.key ? "" : o.key })}>{o.label}</Chip>)}</div>
        {svc.who && svc.who !== "spouse" && (
          <div style={{ marginTop: 4 }}>
            {svc.who === "veteran" && (
              <Line T={T} label="Served" right={
                <select value={svc.era} aria-label="When they served" onChange={(e) => patchSvc({ era: e.target.value })} style={sel}>
                  <option value="">Pick when</option>
                  {VA_ERAS.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
                </select>} />
            )}
            <Line T={T} label={svc.who === "guard" || svc.who === "reserve" ? "Active duty, or years served" : "Length of active service"} right={
              <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <MoneyCell T={T} value={svc.months} allowBlank onCommit={(v) => patchSvc({ months: v })} suffix="months" width={38} ariaLabel="Months of service" />
                <MoneyCell T={T} value={svc.days} allowBlank onCommit={(v) => patchSvc({ days: v })} suffix="days" width={34} ariaLabel="Extra days of service" />
              </span>} />
            <Line T={T} label="Discharge, if service was shorter" right={
              <select value={svc.exception} aria-label="Discharge reason" onChange={(e) => patchSvc({ exception: e.target.value })} style={sel}>
                <option value="">None</option>
                {VA_SERVICE_EXCEPTIONS.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
              </select>} />
          </div>
        )}
        <div style={{ display: "flex", gap: 12, alignItems: "flex-start", justifyContent: "space-between", padding: "10px 0 4px", borderTop: `2px solid ${T.separator}`, marginTop: 6 }}>
          <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5 }}>{check.rule}</div>
          {svc.who && !check.waiting && <div style={{ flexShrink: 0, fontSize: 13, fontWeight: 750, color: checkColor, whiteSpace: "nowrap" }}>{checkWord}</div>}
        </div>
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          <Over T={T}>Certificate of Eligibility</Over>
          <PillSet T={T} label="Certificate of Eligibility" options={COE} value={V.coe} onPick={(k) => patch({ coe: k })} />
        </div>
      </div>
    </TabCard>
  );

  return (
    <div ref={wRef} style={{ display: "grid", gridTemplateColumns: two ? "minmax(0, 1.1fr) minmax(0, 1fr)" : "minmax(0, 1fr)", gap: "28px 18px", alignItems: "start", marginBottom: 16, paddingTop: 14 }}>
      {entCard}
      <div style={{ display: "grid", gap: 28, alignContent: "start" }}>
        {whyCard}
        {svcCard}
      </div>
      <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: T.textTertiary, lineHeight: 1.6, fontFamily: FONT, padding: "0 4px" }}>
        From va.gov (loan limits and eligibility pages, read December 2026). Two veterans on one loan, or a co-borrower who is not the veteran's spouse, change how the guaranty works: the lender works those out. The 25% down rule above a $0-down max is what most lenders ask, not a VA rule.
      </div>
    </div>
  );
}
