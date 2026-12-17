// src/components/CalhfaOptions.jsx
//
// The Rate card's list on a CalHFA loan (Chris 2026-12-16: "It should give
// them all their options"): CalHFA's own posted rate for each way to take the
// loan, with what that does to the payment and the cash to close. It stands
// where today's market rates stand on an ordinary loan. A tap makes it the
// loan: rate, payment and cash to close all move.
//
// Nothing is worked out here: rates are CalHFA's of the day, the figures are
// lib/calhfa.js through `api.options`. CSS: "CalHFA options" in index.css.
import React from "react";

const pct3 = (r) => `${Number(r).toFixed(3)}%`;

export function calhfaWhen(asOf) {
  const d = asOf ? new Date(asOf) : null;
  return d && !isNaN(d) ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
}

export default function CalhfaOptions({ T, Note, fmt, api, calc, rate, rateCustom, picked, sweepOf, onPick, marketRate, dim }) {
  const { ratesState: rs, options, option } = api;
  const ready = !!rs?.ok;
  const when = calhfaWhen(rs?.asOf);
  const on = (o) => (picked ? picked === `cal-${o.key}` : o.key === option);
  const cur = options.find((o) => o.key === option);
  const extra = calc.payoffAtClosing || 0;
  const rest = (calc.displayPayment || 0) - (calc.pi || 0);
  const highBal = calc.loanCategory === "High Balance";
  return (
    <div className="bp-cal" style={{ "--cal-ink": T.text, "--cal-ink2": T.textSecondary, "--cal-ink3": T.textTertiary, "--cal-blue": T.blue, "--cal-box": T.inputBg, "--cal-line": T.inputBorder, ...dim }}>
      <div className="bp-cal-top">
        <span><b>CalHFA's rates</b>{when ? ` · ${when}` : ""}</span>
        <button type="button" onClick={api.openSection}>How the help works</button>
      </div>
      <div className="bp-cal-head" aria-hidden="true"><span>Option</span><span>Rate</span><span>Payment</span><span>Cash to close</span></div>
      <div className="bp-cal-list" role="radiogroup" aria-label="CalHFA options">
        {options.map((o) => {
          const p = o.path;
          const active = on(o);
          const na = ready && o.rate == null;
          // The option in use reads the Blueprint's own figures, a typed rate included.
          const inUse = o.key === option;
          const pay = !p ? null : inUse ? calc.displayPayment : p.payment != null ? rest + p.payment : null;
          const cash = !p ? null : inUse ? calc.cashToClose : p.cash + extra;
          return (
            <button key={o.key} type="button" role="radio" aria-checked={active} disabled={!api.canPick || (na && !inUse)}
              className={`bp-cal-row${active ? " on" : ""}${na ? " na" : ""}${sweepOf(`cal-${o.key}`)}`} onClick={(e) => onPick(o, e)}>
              <span className="nm">{o.key === "none" ? "CalHFA loan only" : o.name}
                <small>{o.key === "none" ? "No down payment help" : !p ? "Down payment help" : o.extra ? `${fmt(p.myHome.amount)} + ${fmt(p.extraLoan.amount)}` : `${fmt(p.myHome.amount)} of help`}</small>
              </span>
              <span className="rt">{o.rate != null ? pct3(o.rate) : ready ? "N/A" : "--"}</span>
              <span className="py" data-l="Payment">{pay != null ? fmt(pay) : "--"}</span>
              <span className="cs" data-l="To close">{cash != null ? fmt(Math.max(0, cash)) : "--"}</span>
            </button>
          );
        })}
      </div>
      <div className="bp-cal-src">
        {ready
          ? <>Source: <a href={rs.source} target="_blank" rel="noreferrer">CalHFA</a>{api.li ? ", the lower rates for income at or under 80% of area median" : ""}{marketRate > 0 ? ` · today's market average is ${Number(marketRate).toFixed(2)}%` : ""}{highBal ? " · CalHFA charges an extra fee on a high balance loan, not in these figures" : ""}</>
          : rs?.loading ? "Getting CalHFA's rates of the day"
          : <>CalHFA's rates can't be read right now, so your rate stays where it was. Type the rate from <a href={rs?.source || "https://www.calhfa.ca.gov/apps/rates/"} target="_blank" rel="noreferrer">CalHFA's page</a>.</>}
      </div>
      {ready && cur && cur.rate == null && !rateCustom && (
        <Note color={T.orange} label="CalHFA · not offered today" title={`CalHFA isn't posting a rate for ${cur.name} today`} style={{ margin: "10px 0 0" }}>
          {`The ${Number(rate).toFixed(3)}% above isn't CalHFA's. Pick another option or type the rate you were quoted.`}
        </Note>
      )}
      {api.missing.length > 0 && (
        <Note color={T.orange} label="CalHFA · doesn't fit yet" title={api.missing.map((c) => `${c.label}${c.value ? `: ${c.value}` : ""}`).join(" · ")} style={{ margin: "10px 0 0" }} />
      )}
    </div>
  );
}
