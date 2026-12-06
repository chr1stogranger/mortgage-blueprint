import React from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { useWidth } from "../lib/useWidth.js";

/* Seller Net's "When does it sell?" card (Chris 2026-12-04).

   The old Workspace tab's Buy → Sell → Refi, on the real file. A home that
   sells before closing sends its proceeds to the down payment, as always. One
   that sells AFTER closing sends them to the new loan: this card sets how much
   (use all / hold back / add extra) and Compare shows the result. The math is
   lib/afterSale.js; the choices save with the scenario as `saleAfter`. */

/** Pill switch. Selected fills with the accent (T.blue), like every other toggle. */
export function Seg({ T, value, onChange, options, disabled, label }) {
  return (
    <span role="group" aria-label={label} style={{ display: "inline-flex", flexWrap: "wrap", background: T.pillBg, border: `1px solid ${T.separator}`, borderRadius: 9999, padding: 3, gap: 2 }}>
      {options.map(([v, text]) => {
        const on = v === value;
        return (
          <button key={v} type="button" aria-pressed={on} disabled={disabled && !on}
            onClick={() => { if (!on && !disabled) onChange(v); }}
            style={{ font: `600 13px ${FONT}`, border: "none", borderRadius: 9999, padding: "7px 14px", whiteSpace: "nowrap",
              cursor: on ? "default" : disabled ? "not-allowed" : "pointer", opacity: disabled && !on ? 0.5 : 1,
              background: on ? T.blue : "transparent", color: on ? "#fff" : T.textSecondary }}>
            {text}
          </button>
        );
      })}
    </span>
  );
}

const rateText = (r) => `${Number(r).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}%`;

export default function SaleAfterCard({ T, isDesktop, fmt, calc, saleAfter, setSaleAfter, locked, openCompare, Card, Inp, Note }) {
  const [ref, width] = useWidth();
  const v = calc.afterSale;
  const after = saleAfter.when === "after";
  const wide = width >= 700;
  const overline = { fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary };
  const big = { fontSize: isDesktop ? 26 : 22, fontWeight: 800, fontFamily: FONT, letterSpacing: "-0.03em", lineHeight: 1.15, marginTop: 2 };
  const sub = { fontSize: 12, color: T.textTertiary, lineHeight: 1.35, marginTop: 2 };
  const cell = { padding: wide ? "14px 16px" : "12px 14px", minWidth: 0 };
  const hint = { fontSize: 12, color: T.textTertiary, margin: "-4px 0 10px", lineHeight: 1.35 };
  const link = { font: `600 12px ${FONT}`, color: T.blue, background: "none", border: "none", padding: 0, cursor: "pointer" };
  const total = v ? Math.max(v.apply, v.net) : 0;

  return (
    <Card pad={isDesktop ? "18px 22px" : "16px"} style={{ marginBottom: 12 }}>
      <div ref={ref}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 14px" }}>
          <div style={{ fontSize: 16, fontWeight: 700, fontFamily: FONT, letterSpacing: "-0.01em" }}>When does it sell?</div>
          <Seg T={T} label="When the old home sells" value={saleAfter.when} disabled={locked}
            onChange={(when) => setSaleAfter({ when })}
            options={[["before", "Before closing"], ["after", "After closing"]]} />
          <span style={{ fontSize: 13, color: T.textSecondary, flex: "1 1 220px", minWidth: 0 }}>
            {after ? "The proceeds go to the new loan once it sells. They are not counted toward cash to close." : "The proceeds go toward closing on the new home."}
          </span>
        </div>

        {after && !v && calc.sellNetAfterTax <= 0 && (
          <Note label="Sale · nets nothing" color={T.orange}>The sale nets nothing after costs and tax, so there is nothing to put on the new loan yet. Check the sale price and payoff below.</Note>
        )}

        {after && v && (<>
          <div style={{ marginTop: 14, border: `1px solid ${T.separator}`, borderRadius: 14, overflow: "hidden" }}>
            <div style={{ display: "grid", gridTemplateColumns: wide ? "repeat(3, minmax(0, 1fr))" : "minmax(0, 1fr)" }}>
              <div style={cell}>
                <div style={overline}>Net after tax</div>
                <div style={big}>{fmt(v.net)}</div>
                <div style={sub}>from the sheet below</div>
              </div>
              <div style={{ ...cell, [wide ? "borderLeft" : "borderTop"]: `1px solid ${T.separator}` }}>
                <div style={overline}>To the new loan</div>
                <div style={{ ...big, color: T.blue }}>{fmt(v.apply)}</div>
                <div style={sub}>{v.paidOff
                  ? `pays it off${v.leftover > 0 ? `, ${fmt(v.leftover)} left over` : ""}`
                  : `of a ${fmt(v.balance)} balance ${v.monthsSet ? `in month ${v.months}` : "at closing"}`}</div>
              </div>
              <div style={{ ...cell, [wide ? "borderLeft" : "borderTop"]: `1px solid ${T.separator}` }}>
                <div style={overline}>{v.extra > 0 ? "Added from savings" : "You keep"}</div>
                <div style={{ ...big, color: T.green }}>{fmt(v.extra > 0 ? v.extra : v.keep)}</div>
                <div style={sub}>{v.extra > 0 ? "on top of the proceeds" : v.keep > 0 ? "stays in the bank" : "all of it goes to the loan"}</div>
              </div>
            </div>
            <div aria-hidden="true" style={{ display: "flex", height: 8, background: T.ringTrack }}>
              <div style={{ width: `${total > 0 ? (v.apply / total) * 100 : 0}%`, background: T.blue }} />
              <div style={{ width: `${total > 0 ? (v.keep / total) * 100 : 0}%`, background: T.green }} />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 14px", padding: "12px 14px", background: T.subFoot, borderTop: `1px solid ${T.separator}` }}>
              <Seg T={T} label="How much of the proceeds goes to the new loan" value={saleAfter.mode} disabled={locked}
                onChange={(mode) => setSaleAfter({ mode })}
                options={[["all", "Use all"], ["hold", "Hold back"], ["extra", "Add extra"]]} />
              <span style={{ fontSize: 13, color: T.textSecondary }}>
                {saleAfter.mode === "all" ? "Every dollar of the sale goes to the loan." : saleAfter.mode === "hold" ? "Keep some of the sale in the bank." : "Put savings in on top of the sale."}
              </span>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(${wide ? 170 : 140}px, 1fr))`, gap: "0 12px", marginTop: 14 }}>
            {saleAfter.mode !== "all" && (
              <div>
                <Inp sm label={saleAfter.mode === "hold" ? "Hold back" : "Add from savings"} value={saleAfter.amount} onChange={(amount) => setSaleAfter({ amount })} />
                <div style={hint}>{saleAfter.mode === "hold" && saleAfter.amount > v.net ? "More than the sale nets: all of it is kept." : " "}</div>
              </div>
            )}
            <div>
              <Inp sm label="Months after closing" value={saleAfter.months || 0} onChange={(months) => setSaleAfter({ months })} prefix="" suffix="mo" max={120} />
              <div style={hint}>{v.monthsSet ? "The loan is paid down for that long first." : "Blank uses the loan as it closes."}</div>
            </div>
            <div>
              <Inp sm label="Refinance rate" value={v.refi.rate} onChange={(rate) => setSaleAfter({ rate })} prefix="" suffix="%" step={0.125} max={25} />
              <div style={hint}>
                {v.refi.rateFrom === "typed"
                  ? <>Typed in. {!locked && <button type="button" style={link} onClick={() => setSaleAfter({ rate: null })}>Use today's</button>}</>
                  : v.refi.rateFrom === "market" ? `Today's rate, ${rateText(v.refi.rate)}` : "The purchase rate, until one is typed"}
              </div>
            </div>
            <div>
              <Inp sm label="Refinance costs" value={saleAfter.costs || 0} onChange={(costs) => setSaleAfter({ costs })} />
              <div style={hint}>{saleAfter.costs ? "Rolled into the new loan." : "Not entered yet."}</div>
            </div>
            {v.recast && (
              <div>
                <Inp sm label="Recast fee" value={saleAfter.recastFee || 0} onChange={(recastFee) => setSaleAfter({ recastFee })} />
                <div style={hint}>{saleAfter.recastFee ? "The servicer's fee, paid in cash." : "Ask the servicer. Not entered yet."}</div>
              </div>
            )}
          </div>

          <Note label="Two homes · until it sells" color={T.orange}>
            {v.closing.old
              ? <><b>Until it sells you carry both homes:</b> {fmt(v.closing.total)} a month{v.monthsSet ? ` for about ${v.months} month${v.months === 1 ? "" : "s"}` : ""}. The old home's {fmt(v.closing.old)} stays in the debt-to-income ratio until the sale.</>
              : <><b>Until it sells you carry both homes.</b> Link the home under Your Numbers to show its payment here. Its payment stays in the debt-to-income ratio until the sale.</>}
          </Note>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginTop: 12 }}>
            <button type="button" onClick={openCompare}
              style={{ font: `700 13px ${FONT}`, color: "#fff", background: T.cta || T.blue, border: "none", borderRadius: 9999, padding: "9px 18px", cursor: "pointer" }}>
              See it in Compare
            </button>
            <span style={{ fontSize: 13, color: T.textSecondary }}>
              {v.paidOff ? "The sale pays the new loan off." : <>After the sale: <b style={{ color: T.text }}>{fmt((v.better === "recast" && v.recast ? v.recast : v.refi).total)}</b> a month, down from {fmt(v.closing.total)}.</>}
            </span>
          </div>
        </>)}
      </div>
    </Card>
  );
}
