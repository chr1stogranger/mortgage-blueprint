import { FONT } from "../lib/fonts.js";
import React, { useMemo } from "react";
import { devCheckProps } from "../lib/devPropCheck.js";
import TabCard from "../components/TabCard.jsx";
import MoneyCell from "../components/MoneyCell.jsx";
import { Chip, Line, Over, linkBtn } from "../components/VaParts.jsx";
import { useShown, CountUp } from "../components/Motion.jsx";
import { useWidth } from "../lib/useWidth.js";
import {
  buildVaResidualView, VA_REGION_NAMES, VA_MAINT_RATE_PER_SQFT, VA_RATIO_LIMIT,
  fmtMoney, fmtMoney2, fmtPct1,
} from "../lib/vaResidual.js";

/* ═══════════════════════════════════════════════════════════════
   VA RESIDUAL INCOME: Overview section (2026-09-13; rebuilt in today's
   look 2026-12-06, .claude/mockups/va-entitlement-residual.html).

   The Form 26-6393 walk: gross income → payroll deductions → take-home →
   shelter → debts → what is left, judged against the VA regional table for
   the household's size and the loan-amount tier. Every figure comes from
   the scenario and every one can be replaced with the paystub /
   underwriting figure. Math lives in lib/vaResidual.js and is shared with
   the Share card and the PDF page; nothing is worked out here.

   No verdict on missing inputs: a blank living area makes upkeep and
   utilities $0 and the leftover read high, so the verdict is `incomplete`
   until square feet or a typed figure is in.

   State (persisted per scenario as `vaResidual`): see DEFAULT_VA_RESIDUAL.
   ═══════════════════════════════════════════════════════════════ */

const money = fmtMoney;

/** One bar for gross income: taxes, home, debts, what is left; a mark on the
 *  green at what VA needs. Builds piece by piece the first time it is seen. */
function Walk({ T, r }) {
  const [ref, shown] = useShown("varesidual.walk", 0.3);
  const [barRef, barW] = useWidth();
  const gross = r.grossIncome;
  if (!(gross > 0)) return null;
  const taxes = r.totalDeductions, home = r.totalShelter, debts = r.totalObligations;
  const left = Math.max(0, r.residual);
  const total = Math.max(gross, taxes + home + debts + left, 1);
  const pieces = [
    { k: "tax", v: taxes, c: T.textTertiary, label: "Taxes", legend: "Federal, state, Social Security" },
    { k: "home", v: home, c: T.blue, label: "Home", legend: "Payment, tax, insurance, upkeep and utilities" },
    { k: "debt", v: debts, c: T.orange, label: "Debts", legend: "Debts, child care, support paid" },
    { k: "left", v: left, c: T.green, label: "Left over", legend: "What VA tests" },
  ];
  const startLeft = ((taxes + home + debts) / total) * 100;
  const markAt = startLeft + (r.requiredResidual / total) * 100;
  return (
    <div ref={ref} style={{ marginTop: 16 }}>
      <div ref={barRef} style={{ position: "relative" }}>
        <div style={{ display: "flex", height: 34, borderRadius: 10, overflow: "hidden", background: T.pillBg }} aria-hidden="true">
          {pieces.map((p, i) => {
            const w = (p.v / total) * 100;
            // Label by the piece's own pixels, so a thin piece is never a cut word.
            const px = (w / 100) * (barW || 0);
            const full = `${p.label} ${money(p.v)}`;
            const text = px > full.length * 6.6 + 14 ? full : px > p.label.length * 6.6 + 12 ? p.label : "";
            return (
              <span key={p.k} style={{ width: shown ? `${w}%` : "0%", transition: `width 0.7s cubic-bezier(.2,.8,.2,1) ${i * 0.16}s`, background: p.c, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", fontFamily: FONT }}>
                {text}
              </span>
            );
          })}
        </div>
        {r.requiredResidual > 0 && markAt <= 100 && (
          <div title={`VA needs ${money(r.requiredResidual)}`} style={{ position: "absolute", top: -5, bottom: -5, left: `${markAt}%`, width: 2, marginLeft: -1, background: T.text, borderRadius: 1, opacity: shown ? 1 : 0, transition: "opacity 0.3s 0.8s" }} />
        )}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", marginTop: 8, fontSize: 12, color: T.textSecondary, fontFamily: FONT }}>
        {pieces.map((p) => <span key={p.k} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><i style={{ width: 8, height: 8, borderRadius: "50%", background: p.c, display: "inline-block" }} />{p.legend}</span>)}
      </div>
      <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 6, fontFamily: FONT }}>One bar = gross income {money(gross)}. {markAt <= 100 ? `The mark on the green is the ${money(r.requiredResidual)} VA needs.` : `VA needs ${money(r.requiredResidual)}, more than is left over.`}</div>
    </div>
  );
}

export default function VaResidualContent(props) {
  if (import.meta.env.DEV) devCheckProps("VaResidualContent", props, ["T", "isDesktop", "calc", "isRefi", "propertyState", "married", "taxState", "vaResidual", "setVaResidual", "Note"]);
  const { T, calc, isRefi, propertyState, married, taxState, vaResidual, setVaResidual, Note } = props;
  const [wRef, w] = useWidth();
  const cols = w >= 900 ? 3 : w >= 560 ? 2 : 1;
  const [bigRef, bigShown] = useShown("varesidual.big", 0.3);

  const view = useMemo(() => buildVaResidualView({ calc, isRefi, propertyState, married, taxState, vaResidual }), [calc, isRefi, propertyState, married, taxState, vaResidual]);
  const { V, result: r, region, autoRegion, regionIsOverride, familySize, familyAuto, loanAmount, taxes, maintAuto, maintIsOverride, appIncome, appDebts } = view;
  const patch = (p) => setVaResidual({ ...V, ...p });
  const key = r.verdict.key;
  const hasVerdict = key === "pass" || key === "caution" || key === "fail";
  const card = { background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 14, padding: 18, marginBottom: 0 };
  const small = { fontSize: 11.5, color: T.textTertiary, fontFamily: FONT, lineHeight: 1.45 };

  // The verdict as the shared Note.
  const verdictNote = (() => {
    if (key === "none") {
      const noRegion = !r.guide.region;
      return <Note color={T.orange} label={noRegion ? "Residual · needs a region" : "Residual · needs income"} title={noRegion ? "Pick a VA region" : "Add income to run the test"}>{r.verdict.detail}</Note>;
    }
    if (key === "incomplete") {
      return <Note color={T.orange} label="Residual · needs square feet" title="Upkeep and utilities are not counted yet" fact={{ value: "--", label: "no verdict" }}>
        Type the living area in Household (or a monthly figure for upkeep and utilities). Without it the leftover reads high, so there is no verdict yet.
      </Note>;
    }
    const cushion = r.headroom;
    const fact = cushion >= 0 ? { value: money(cushion), unit: "/mo", label: "cushion" } : { value: money(-cushion), unit: "/mo", label: "short" };
    if (key === "fail") return <Note color={T.red} label="Residual · short" title={`Short of what VA needs by ${money(-cushion)} a month`} fact={fact}>{r.verdict.detail}</Note>;
    if (key === "caution") return <Note color={T.orange} label="Residual · 120% rule" title="Meets the table, but under 120% with the ratio over 41%" fact={fact}>{r.verdict.detail}</Note>;
    return <Note color={T.green} label={r.ratioHigh ? "Residual · 120% rule" : "Residual · passes"} title={r.ratioHigh ? "Passes the 120% rule" : "Passes"} fact={fact}>
      New debt or a higher payment could take up to {money(cushion)} a month before the test {r.ratioHigh ? "drops under 120%" : "fails"}.
    </Note>;
  })();

  /* ── Left over each month ── */
  const vColor = { pass: T.green, caution: T.orange, fail: T.red }[key] || T.textTertiary;
  const showFigure = r.grossIncome > 0 && key !== "none";
  const topCard = (
    <TabCard T={T} title="Left over each month" style={{ ...card, gridColumn: "1 / -1" }}>
      <div style={{ display: "flex", gap: "12px 28px", flexWrap: "wrap", alignItems: "flex-end", fontFamily: FONT }}>
        <div ref={bigRef} style={{ minWidth: 0 }}>
          <Over T={T}>Residual income</Over>
          <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.05, marginTop: 6, color: !showFigure ? T.textTertiary : r.residual < 0 ? T.red : T.text }}>
            {showFigure ? <CountUp value={r.residual} shown={bigShown} format={money} /> : "--"}
          </div>
          {r.guide.region && (
            <div style={{ fontSize: 12.5, color: T.textSecondary, marginTop: 4, lineHeight: 1.5, maxWidth: 560 }}>
              VA wants <b style={{ color: T.text }}>{money(r.requiredResidual)}</b>: the {region} table for a family of {familySize} ({money(r.guidelineBase)}){r.guide.reduction > 0 ? " less 5% for shopping on base" : ""}{r.ratioHigh ? " × 120%, because the ratio is over 41%" : ""}. Loans {r.guide.tierLabel}.
            </div>
          )}
        </div>
        {showFigure && (
          <div style={{ marginLeft: "auto", textAlign: "right" }}>
            <div style={{ fontSize: 14, fontWeight: 750, color: vColor }}>
              {hasVerdict ? `${r.verdict.label}${r.pctOfGuideline !== null ? ` · ${Math.round(r.pctOfGuideline * 100)}% of the table` : ""}` : "No verdict yet"}
            </div>
            <div style={{ fontSize: 12.5, color: T.textSecondary, marginTop: 2 }}>
              Ratio {fmtPct1(r.ratio)}{r.ratioHigh ? ` · over ${Math.round(VA_RATIO_LIMIT * 100)}%` : ""}{hasVerdict ? ` · ${r.headroom >= 0 ? "cushion" : "short"} ${money(Math.abs(r.headroom))} a month` : ""}
            </div>
          </div>
        )}
      </div>
      {showFigure && r.grossIncome > 0 && <Walk T={T} r={r} />}
      {verdictNote}
      {familyAuto && key !== "none" && (
        <Note color={T.orange} label="Residual · family size assumed" title={`Family of ${familySize}, from the filing status`}>
          Set the family size in Household: everyone the veteran supports counts, on the loan or not.
        </Note>
      )}
    </TabCard>
  );

  /* ── Household ── */
  const householdCard = (
    <TabCard T={T} title="Household" style={card}>
      <Line T={T} label="Family size" sub={familyAuto ? <>From filing status ({married === "MFJ" ? "joint, so 2" : "1"})</> : <>Everyone in the household · <button type="button" style={linkBtn(T)} onClick={() => patch({ familySize: 0 })}>Use filing status</button>{r.guide.familyCapped ? " · the table stops at 7" : ""}</>}
        right={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 2, background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 9999, padding: 2 }}>
            <button type="button" aria-label="Fewer household members" onClick={() => patch({ familySize: Math.max(1, familySize - 1) })} style={{ width: 28, height: 28, borderRadius: "50%", border: "none", background: "transparent", color: T.blue, fontSize: 18, fontWeight: 700, cursor: "pointer", fontFamily: FONT, lineHeight: 1 }}>−</button>
            <span style={{ minWidth: 24, textAlign: "center", fontSize: 14, fontWeight: 800, color: T.text, fontFamily: FONT }}>{familySize}</span>
            <button type="button" aria-label="More household members" onClick={() => patch({ familySize: familySize + 1 })} style={{ width: 28, height: 28, borderRadius: "50%", border: "none", background: "transparent", color: T.blue, fontSize: 18, fontWeight: 700, cursor: "pointer", fontFamily: FONT, lineHeight: 1 }}>+</button>
          </span>} />
      <Line T={T} label="Region" sub={regionIsOverride ? <>Changed: {propertyState || "the property state"} is {autoRegion} · <button type="button" style={linkBtn(T)} onClick={() => patch({ regionOverride: "" })}>Use it</button></> : autoRegion ? `From ${propertyState}` : "The property state is not in a VA region"}
        right={
          <select value={region || ""} aria-label="VA region" onChange={(e) => patch({ regionOverride: e.target.value === autoRegion ? "" : e.target.value })}
            style={{ background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 9, padding: "6px 9px", color: T.text, fontSize: 13, fontWeight: 650, fontFamily: FONT }}>
            {!region && <option value="">Choose</option>}
            {VA_REGION_NAMES.map(n => <option key={n} value={n}>{n}</option>)}
          </select>} />
      <Line T={T} label="Shops on base" sub="Active duty or veterans with commissary access may have the table cut 5%"
        right={<span style={{ display: "inline-flex" }}><Chip T={T} on={!V.activeDuty} onClick={() => patch({ activeDuty: false })}>No</Chip><Chip T={T} on={!!V.activeDuty} onClick={() => patch({ activeDuty: true })}>Yes</Chip></span>} />
      <Line T={T} label="Living area" sub={<>Upkeep and utilities at ${(+V.maintRate || 0).toFixed(2)} a sq ft (VA centers commonly use ${VA_MAINT_RATE_PER_SQFT.toFixed(2)})</>}
        right={<MoneyCell T={T} value={+V.sqft > 0 ? +V.sqft : null} allowBlank onCommit={(v) => patch({ sqft: v || 0 })} suffix="sq ft" width={56} placeholder="blank" ariaLabel="Living area in square feet" />} />
      <Line T={T} label="Rate a sq ft" right={<MoneyCell T={T} value={+V.maintRate || 0} onCommit={(v) => patch({ maintRate: v })} prefix="$" decimals={3} width={44} ariaLabel="Upkeep and utilities rate per square foot" />} />
    </TabCard>
  );

  /* ── Income and taxes ── */
  const incomeCard = (
    <TabCard T={T} title="Income and taxes" style={card}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, marginBottom: 2 }}>
        <Chip T={T} on={V.incomeMode !== "manual"} onClick={() => patch({ incomeMode: "app" })}>Income tab {money(appIncome)}</Chip>
        <Chip T={T} on={V.incomeMode === "manual"} onClick={() => patch({ incomeMode: "manual", grossIncomeManual: V.grossIncomeManual || Math.round(appIncome) })}>Type it</Chip>
      </div>
      <Line T={T} label="Taxable income" sub={V.incomeMode === "manual" ? "Wages, self-employment, taxable retirement" : "Qualifying income from the Income tab"}
        right={V.incomeMode === "manual" ? <MoneyCell T={T} value={+V.grossIncomeManual || 0} onCommit={(v) => patch({ grossIncomeManual: v })} prefix="$" ariaLabel="Gross taxable monthly income" /> : money(r.grossTaxable)} />
      <Line T={T} label="Tax-free income" sub="VA disability, BAH or BAS, child support received: counted in full, never taxed"
        right={<MoneyCell T={T} value={+V.taxFreeIncome || 0} onCommit={(v) => patch({ taxFreeIncome: v })} prefix="$" ariaLabel="Tax-free monthly income" />} />
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, marginTop: 10 }}>
        <Over T={T}>Taxes</Over><span style={{ flex: 1 }} />
        <Chip T={T} on={taxes.mode !== "manual"} onClick={() => patch({ taxMode: "auto" })}>Estimate</Chip>
        <Chip T={T} on={taxes.mode === "manual"} onClick={() => patch({ taxMode: "manual", fedTax: V.fedTax || Math.round(taxes.est.fed), stateTax: V.stateTax || Math.round(taxes.est.state), fica: V.fica || Math.round(taxes.est.fica) })}>From paystubs</Chip>
      </div>
      {[
        ["fedTax", "Federal income tax", taxes.mode === "manual" ? "Monthly withholding" : `${taxes.est.taxYear} ${married} brackets after the standard deduction`, r.fedTax],
        ["stateTax", "State income tax", taxes.mode === "manual" ? "Monthly withholding" : taxes.stateType === "none" ? `${view.taxState || "The state"} has no income tax` : `${view.taxState} tables`, r.stateTax],
        ["fica", "Social Security and Medicare", taxes.mode === "manual" ? "As on the paystub" : "6.2% to the wage base, plus 1.45%", r.fica],
      ].map(([k, label, sub, val]) => (
        <Line key={k} T={T} indent label={label} sub={sub}
          right={taxes.mode === "manual" ? <MoneyCell T={T} value={+V[k] || 0} onCommit={(v) => patch({ [k]: v })} prefix="$" ariaLabel={label} /> : <span style={{ color: T.textSecondary }}>−{money(val)}</span>} />
      ))}
      <Line T={T} indent label="Other payroll deductions" sub="Retirement, union dues, garnishments"
        right={<MoneyCell T={T} value={+V.otherDeductions || 0} onCommit={(v) => patch({ otherDeductions: v })} prefix="$" ariaLabel="Other monthly payroll deductions" />} />
      <Line T={T} total label="Take-home" right={money(r.netEffectiveIncome)} color={r.netEffectiveIncome < 0 ? T.red : undefined} />
    </TabCard>
  );

  /* ── Home and debts ── */
  const homeCard = (
    <TabCard T={T} title="Home and debts" style={card}>
      <Line T={T} label="Principal and interest" sub={`${money(loanAmount)} loan`} right={money(r.shelter.pi)} />
      <Line T={T} label="Property tax" right={money(r.shelter.propertyTax)} />
      <Line T={T} label="Insurance" right={money(r.shelter.hazardIns)} />
      <Line T={T} label="HOA dues" right={money(r.shelter.hoa)} />
      <Line T={T} label="Special assessments" sub="Mello-Roos, PACE, bonds"
        right={<MoneyCell T={T} value={+V.specialAssessments || 0} onCommit={(v) => patch({ specialAssessments: v })} prefix="$" ariaLabel="Monthly special assessments" />} />
      <Line T={T} label="Upkeep and utilities" sub={maintIsOverride ? <>Typed · <button type="button" style={linkBtn(T)} onClick={() => patch({ maintUtilOverride: null })}>use square feet</button></> : view.maintKnown ? `${(+V.sqft || 0).toLocaleString()} sq ft × $${(+V.maintRate || 0).toFixed(2)}` : "Needs the living area, or type a figure"}
        right={<MoneyCell T={T} value={view.maintKnown ? Math.round(view.maintUtil) : null} allowBlank placeholder="--" onCommit={(v) => patch({ maintUtilOverride: v === null || v === Math.round(maintAuto) ? null : v })} prefix="$" ariaLabel="Monthly upkeep and utilities" />} />
      <Line T={T} total label="Home" right={money(r.totalShelter)} />
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, marginTop: 10 }}>
        <Over T={T}>Debts</Over><span style={{ flex: 1 }} />
        <Chip T={T} on={V.debtMode !== "manual"} onClick={() => patch({ debtMode: "app" })}>Debts tab {money(appDebts)}</Chip>
        <Chip T={T} on={V.debtMode === "manual"} onClick={() => patch({ debtMode: "manual", debtsManual: V.debtsManual || Math.round(appDebts) })}>Type it</Chip>
      </div>
      <Line T={T} indent label="Monthly debt payments" sub={V.debtMode === "manual" ? "As on the credit report" : "From the Debts tab, payoffs left out"}
        right={V.debtMode === "manual" ? <MoneyCell T={T} value={+V.debtsManual || 0} onCommit={(v) => patch({ debtsManual: v })} prefix="$" ariaLabel="Monthly debt payments" /> : money(r.obligations.debts)} />
      <Line T={T} indent label="Child care" right={<MoneyCell T={T} value={+V.childcare || 0} onCommit={(v) => patch({ childcare: v })} prefix="$" ariaLabel="Monthly child care" />} />
      <Line T={T} indent label="Alimony or child support paid" right={<MoneyCell T={T} value={+V.supportPaid || 0} onCommit={(v) => patch({ supportPaid: v })} prefix="$" ariaLabel="Monthly alimony or child support paid" />} />
      <Line T={T} indent label="Job costs" sub="Commuting, uniforms, dues not on the paystub" right={<MoneyCell T={T} value={+V.jobExpenses || 0} onCommit={(v) => patch({ jobExpenses: v })} prefix="$" ariaLabel="Monthly job-related expenses" />} />
      <Line T={T} indent label="Other obligations" right={<MoneyCell T={T} value={+V.otherObligations || 0} onCommit={(v) => patch({ otherObligations: v })} prefix="$" ariaLabel="Other monthly obligations" />} />
      <Line T={T} total label="Left over" right={money(r.residual)} color={r.residual < 0 ? T.red : undefined} />
    </TabCard>
  );

  /* ── Ratio and notes ── */
  const notesCard = (
    <TabCard T={T} title="Ratio and notes" style={{ ...card, gridColumn: "1 / -1" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 10px" }}>
        <Chip T={T} on={!!V.grossUp} onClick={() => patch({ grossUp: !V.grossUp })}>Gross up tax-free income 25% for the ratio</Chip>
        <span style={{ ...small, fontSize: 12 }}>Ratio = home (without upkeep and utilities) + debts ÷ gross income = <b style={{ color: r.ratioHigh ? T.orange : T.textSecondary }}>{fmtPct1(r.ratio)}</b>. Never grossed up for residual income.</span>
      </div>
      <div style={{ marginTop: 12 }}>
        <Over T={T}>Compensating factors and notes</Over>
        <textarea value={V.notes || ""} onChange={(e) => patch({ notes: e.target.value })} rows={2} aria-label="Compensating factors and notes" placeholder={key === "caution" || key === "fail" ? "Long-term employment, reserves after closing, little payment shock, tax-free income not grossed up" : "Optional. Prints on the PDF"}
          style={{ marginTop: 6, width: "100%", boxSizing: "border-box", background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 10, padding: "8px 10px", color: T.text, fontSize: 13, fontFamily: FONT, resize: "vertical", outline: "none" }} />
      </div>
    </TabCard>
  );

  return (
    <div ref={wRef} style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: "28px 16px", alignItems: "start", paddingTop: 14, marginBottom: 16 }}>
      {topCard}
      {householdCard}
      {incomeCard}
      {homeCard}
      {notesCard}
      <div style={{ ...small, gridColumn: "1 / -1", lineHeight: 1.6, padding: "0 4px" }}>
        VA Lenders Handbook (Pamphlet 26-7) chapter 4 and Form 26-6393. Count everyone the veteran supports as family, on the loan or not. Families over five add {fmtMoney2(r.guide.adderPerMember).replace(".00", "")} a member through seven. With the ratio over 41%, residual income has to reach 120% of the table or the underwriter documents compensating factors. Tax estimates use 2026 tables; VA underwrites to the withholding on the paystubs, so switch to From paystubs once you have them.
      </div>
    </div>
  );
}
