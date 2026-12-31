// src/components/DownPaymentOptimizer.jsx
//
// Down Payment Optimizer (Chris 2026-12-06): "how much should I put down,
// against keeping the money working in the market?" Picked from two rounds of
// mockups (.claude/mockups/down-payment-optimizer-combined.html): the answer
// on the band, the two paths side by side, the gap year by year beside the
// break-even on a scale, then every down payment on one sheet.
//
// Every figure comes from lib/downPayment.js (`view`); nothing is worked out
// here. The headline is the break-even market return, which needs no forecast:
// the dollar figures wait until someone picks a market return.
// CSS: "Down Payment Optimizer" in index.css.
import { liveComma, restoreCaret } from "../lib/liveComma.js";
import React, { useState } from "react";
import TabCard from "./TabCard.jsx";
import { useWidth } from "../lib/useWidth.js";
import { useSharedOpen } from "../lib/sharedOpen.js";
import { blueFill } from "../lib/onColor.js";
import { DOWN_RETURN_PICKS, DOWN_APPRECIATION_PICKS, breakevenText, downValueAt } from "../lib/downPayment.js";

const pctTxt = (v) => `${parseFloat(Number(v).toFixed(2))}%`;
const one = (v) => `${Number(v).toFixed(1)}%`;
const yearOf = (month) => Math.max(1, Math.ceil(month / 12));

function Pills({ picks, value, onPick, disabled, suffix = "%" }) {
  return (
    <span className="bp-dpo-pills">
      {picks.map((p) => (
        <button key={p} type="button" disabled={disabled} className={`bp-dpo-pill${Number(value) === p ? " on" : ""}`} onClick={() => onPick(p)} aria-pressed={Number(value) === p}>{p}{suffix}</button>
      ))}
    </span>
  );
}

/** A small percent box that commits when left. */
function PctBox({ value, onCommit, disabled, label, placeholder = "" }) {
  const [draft, setDraft] = useState(null);
  const shown = draft !== null ? draft : value === null || value === undefined ? "" : String(value);
  const commit = () => {
    if (draft === null) return;
    const n = parseFloat(draft);
    onCommit(draft.trim() === "" || !Number.isFinite(n) ? null : n);
    setDraft(null);
  };
  return (
    <span className="bp-dpo-box">
      <input type="text" inputMode="decimal" aria-label={label} disabled={disabled} value={shown} placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9.]/g, ""))} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
      <i>%</i>
    </span>
  );
}

/** A dollar box that commits when left. Blank stays blank. */
function AmtBox({ value, onCommit, disabled, label }) {
  const [draft, setDraft] = useState(null);
  const shown = draft !== null ? draft : value === null || value === undefined ? "" : Number(value).toLocaleString("en-US");
  const commit = () => {
    if (draft === null) return;
    const n = parseFloat(draft.replace(/,/g, ""));
    onCommit(draft.trim() === "" || !Number.isFinite(n) ? null : n);
    setDraft(null);
  };
  return (
    <span className="bp-dpo-box amt">
      <i>$</i>
      <input type="text" inputMode="decimal" aria-label={label} disabled={disabled} value={shown}
        onChange={(e) => { const r = liveComma(e); if (/[^0-9.,]/.test(r.text)) return; setDraft(r.text); restoreCaret(e.target, r.caret); }} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
    </span>
  );
}

function Chart({ T, rows, years, cross, pmiOffMonth, maxYears }) {
  const W = 660, H = 270, P = { l: 58, r: 14, t: 18, b: 30 };
  const gaps = rows.map((r) => r.gap);
  const m = Math.max(...gaps.map(Math.abs), 1) * 1.1;
  const X = (y) => P.l + (y / maxYears) * (W - P.l - P.r);
  const Y = (n) => P.t + (1 - (n + m) / (2 * m)) * (H - P.t - P.b);
  const z = Y(0);
  const pts = [[0, 0], ...rows.map((r) => [r.year, r.gap])];
  const line = pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(" ");
  const area = `${line} L${X(pts[pts.length - 1][0])} ${z} L${X(0)} ${z} Z`;
  const k = (v) => (Math.abs(v) >= 999500 ? `$${(Math.abs(v) / 1e6).toFixed(1)}M` : `$${Math.round(Math.abs(v) / 1000)}K`);
  const ticks = [-m / 1.1, -m / 2.2, 0, m / 2.2, m / 1.1];
  const step = maxYears > 20 ? 5 : maxYears > 10 ? 5 : 2;
  const xs = []; for (let y = step; y <= maxYears; y += step) xs.push(y);
  const pm = pmiOffMonth > 0 ? pmiOffMonth / 12 : null;
  const cur = rows[years - 1].gap;
  // The label goes left of its line near the right edge, or when the year marker sits just to its right.
  const crossRight = cross !== null && (X(cross) > W - 220 || (years > cross && X(years) - X(cross) < 215 && X(cross) > P.l + 215));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Which down payment is ahead, year by year" style={{ display: "block" }}>
      <defs>
        <clipPath id="bp-dpo-up"><rect x="0" y="0" width={W} height={z} /></clipPath>
        <clipPath id="bp-dpo-dn"><rect x="0" y={z} width={W} height={H} /></clipPath>
      </defs>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={P.l} x2={W - P.r} y1={Y(t)} y2={Y(t)} stroke={t ? T.separator : T.textTertiary} />
          <text x={P.l - 8} y={Y(t) + 4} textAnchor="end" fontSize="11" fill={T.textTertiary}>{t ? `${t > 0 ? "+" : "-"}${k(t)}` : "even"}</text>
        </g>
      ))}
      {xs.map((y) => <text key={y} x={X(y)} y={H - 8} textAnchor="middle" fontSize="11" fill={T.textTertiary}>Yr {y}</text>)}
      <path d={area} fill={T.green} opacity="0.2" clipPath="url(#bp-dpo-up)" />
      <path d={area} fill={T.blue} opacity="0.18" clipPath="url(#bp-dpo-dn)" />
      <path d={line} fill="none" stroke={T.green} strokeWidth="2.5" clipPath="url(#bp-dpo-up)" />
      <path d={line} fill="none" stroke={T.blue} strokeWidth="2.5" clipPath="url(#bp-dpo-dn)" />
      {pm !== null && pm <= maxYears && (
        <g>
          <line x1={X(pm)} x2={X(pm)} y1={H - P.b - 34} y2={H - P.b} stroke={T.orange} strokeWidth="1.5" />
          <text x={X(pm) + 5} y={H - P.b - 24} fontSize="11" fontWeight="600" fill={T.orange}>PMI off</text>
        </g>
      )}
      {cross !== null && (
        <g>
          <line x1={X(cross)} x2={X(cross)} y1={P.t} y2={H - P.b} stroke={T.text} strokeDasharray="3 4" />
          <text x={X(cross) + (crossRight ? -6 : 6)} y={P.t + 11} textAnchor={crossRight ? "end" : "start"} fontSize="11.5" fontWeight="600" fill={T.text}>Investing pulls ahead · year {cross.toFixed(1)}</text>
        </g>
      )}
      <line x1={X(years)} x2={X(years)} y1={P.t} y2={H - P.b} stroke={T.text} strokeWidth="1.5" />
      <circle cx={X(years)} cy={Y(cur)} r="6" fill={T.card} stroke={T.text} strokeWidth="3" />
    </svg>
  );
}

export default function DownPaymentOptimizer({
  T, fmt, view, downOpt, setDownOpt, appreciationRate, setAppreciationRate,
  applyDown, readOnly = false, Note, noIncome = false, unavailable = null, interestLimit = 750000, taxState = "",
}) {
  const [ref, width] = useWidth();
  const wide = width >= 760, mid = width >= 560;
  // The tax math follows the presenter, like every other disclosure.
  const [taxOpen, setTaxOpen] = useSharedOpen("dpo.tax");
  const money = (v) => fmt(Math.abs(Math.round(v)));
  const vars = {
    "--dpo-ink": T.text, "--dpo-ink2": T.textSecondary, "--dpo-ink3": T.textTertiary, "--dpo-line": T.separator,
    "--dpo-card": T.card, "--dpo-blue": T.blue, "--dpo-green": T.green, "--dpo-wash": T.pillBg, "--dpo-amber": T.orange,
    "--dpo-cta": T.cta || T.blue, "--dpo-input": T.inputBg, "--dpo-inputb": T.inputBorder,
  };

  if (unavailable || !view || !view.lo) {
    return (
      <div ref={ref} className="bp-dpo" style={vars}>
        <Note label="Down payment · not compared" color={T.orange}>{unavailable || "Add a purchase price to compare down payments."}</Note>
      </div>
    );
  }

  const { lo, hi, be, earns, years, maxYears, ret, rows, at, cross, share, options, base, stock, more } = view;
  const sold = !!(stock && stock.ready);
  const kept = sold ? <>{money(earns.extra)} of investments unsold</> : <>{money(earns.extra)} in your pocket</>;
  const loPct = lo.downPct, hiPct = hi.downPct;
  const hasRet = ret !== null && !!at;
  const loAhead = hasRet && at.gap > 0;
  const app = Number(appreciationRate) || 0;
  const beTxt = breakevenText(be);
  const value = downValueAt(lo, years);
  const set = (patch) => { if (!readOnly) setDownOpt(patch); };
  const baseRate = (options.find((o) => o.isBase) || {}).path?.rate;

  const beSentence = be.kind === "any"
    ? <>Putting {pctTxt(loPct)} down instead of {pctTxt(hiPct)} keeps <b>{kept}</b>, and over {years} years it comes out ahead even if that money earns nothing.</>
    : be.kind === "none"
      ? <>Putting {pctTxt(loPct)} down instead of {pctTxt(hiPct)} keeps <b>{kept}</b>, but over {years} years no market return up to 30% a year makes up what it costs.</>
      : <>Putting {pctTxt(loPct)} down instead of {pctTxt(hiPct)} keeps <b>{kept}</b>. Invested, it has to average more than <b>{beTxt}</b> a year, compounded, for {years} years to come out ahead.</>;

  const earnsTxt = earns.hasPmi ? <>earns <b>{one(earns.withPmi)}</b> a year while PMI is on, <b>{one(earns.afterPmi)}</b> after</> : <>earns <b>{one(earns.afterPmi)}</b> a year</>;

  const pathCard = (p, side, ahead, over) => {
    const bal = p.bals[years * 12 - 1];
    return (
      <TabCard T={T} title={`${pctTxt(p.downPct)} down`} figure={hasRet ? money(side.net) : undefined} sub={hasRet ? `year ${years}` : undefined}
        chip={ahead ? <span className="bp-dpo-ahead">Ahead</span> : undefined} style={{ background: T.card, borderRadius: 14, padding: "14px 16px", flex: "1 1 0", minWidth: 0 }}>
        <div className="bp-dpo-over">{over}</div>
        <dl className="bp-dpo-dl">
          <dt>Down payment</dt><dd>{money(p.down)}</dd>
          <dt>Loan at {pctTxt(p.rate)}</dt><dd>{money(p.loan)}</dd>
          <dt>Principal, interest{p.pmi > 0 ? " and PMI" : ""}</dt><dd>{money(p.pi + p.pmi)}/mo</dd>
          <dt>PMI</dt><dd>{p.pmi > 0 ? `${money(p.pmi)}/mo, off in year ${yearOf(p.pmiOffMonth)}` : "None"}</dd>
          <dt className="yr">Year {years}</dt>
          <dt>Home value{app ? ` at ${pctTxt(app)} a year` : ""}</dt><dd>{money(value)}</dd>
          <dt>Loan balance</dt><dd>{money(bal)}</dd>
          <dt>Home equity</dt><dd>{money(value - bal)}</dd>
          <dt>Investments, compounded, after tax</dt><dd>{hasRet ? money(side.invest) : "--"}</dd>
        </dl>
        {hasRet && (
          <div className="bp-dpo-stack" aria-hidden="true">
            <i style={{ width: `${(side.equity / Math.max(at.lo.net, at.hi.net)) * 100}%`, background: T.blue }} />
            <i style={{ width: `${(side.invest / Math.max(at.lo.net, at.hi.net)) * 100}%`, background: T.green }} />
          </div>
        )}
      </TabCard>
    );
  };

  // Where the down payment comes from: cash, or investments that have to be
  // sold (and taxed) to raise it. Every figure is lib/downPayment.js's.
  const setStock = (patch) => set({ stock: { ...(downOpt?.stock || {}), ...patch } });
  const stockCard = () => {
    const st = stock || {}, sale = st.base, basePath = (options.find((o) => o.isBase) || {}).path;
    const long = st.term !== "short";
    const whole = st.value > 0 && st.basis !== null ? Math.max(0, st.value - st.basis) : null;
    const rate = (v) => `${(v * 100).toFixed(1)}%`;
    const cents = (v) => `${parseFloat((v * 100).toFixed(1))}¢`;
    const pk = st.pick || {}, setPick = (patch) => setStock({ pick: { ...(downOpt?.stock?.pick || {}), ...patch } });
    const avg = st.avgBase, closing = st.closing;
    const other = sale && st.lo && st.hi ? (st.lo === sale ? st.hi : st.lo) : null;
    const otherPct = other ? (other === st.lo ? loPct : hiPct) : null;
    return (
      <TabCard T={T} title="Where the down payment comes from" figure={sale ? money(sale.tax) : undefined} sub={sale ? "tax to sell" : undefined}
        style={{ background: T.card, borderRadius: 14, padding: "14px 16px", marginTop: 22, marginBottom: 18 }}>
        <div className="bp-dpo-row">
          <span className="bp-dpo-pills">
            <button type="button" disabled={readOnly} className={`bp-dpo-pill${!st.on ? " on" : ""}`} aria-pressed={!st.on} onClick={() => setStock({ on: false })}>Cash on hand</button>
            <button type="button" disabled={readOnly} className={`bp-dpo-pill${st.on ? " on" : ""}`} aria-pressed={!!st.on} onClick={() => setStock({ on: true })}>Selling investments</button>
          </span>
          {!st.on && <span className="bp-dpo-hint">Selling stock to fund it? The sale is taxed, and that changes the answer.</span>}
        </div>
        {st.on && (
          <div className="bp-dpo-sell">
            <div className="bp-dpo-sellin">
              <label><span className="bp-dpo-over">Worth today</span><AmtBox label="What the investments are worth today" value={st.value} disabled={readOnly} onCommit={(n) => setStock({ value: n })} /></label>
              <label><span className="bp-dpo-over">What was paid (cost basis)</span><AmtBox label="Cost basis of the investments" value={st.basis} disabled={readOnly} onCommit={(n) => setStock({ basis: n })} /></label>
              <label><span className="bp-dpo-over">Held</span>
                <span className="bp-dpo-pills">
                  <button type="button" disabled={readOnly} className={`bp-dpo-pill${long ? " on" : ""}`} aria-pressed={long} onClick={() => setStock({ term: "long" })}>Over a year</button>
                  <button type="button" disabled={readOnly} className={`bp-dpo-pill${!long ? " on" : ""}`} aria-pressed={!long} onClick={() => setStock({ term: "short" })}>A year or less</button>
                </span>
              </label>
              {pk.on ? (<>
                <label><span className="bp-dpo-over">Shares sold first: worth today</span><AmtBox label="What the shares picked to sell first are worth today" value={pk.value} disabled={readOnly} onCommit={(n) => setPick({ value: n })} /></label>
                <label><span className="bp-dpo-over">What was paid for them</span><AmtBox label="Cost basis of the shares picked to sell first" value={pk.basis} disabled={readOnly} onCommit={(n) => setPick({ basis: n })} /></label>
                <p className="bp-dpo-foot">Picking which shares are sold is called specific identification: the lots are chosen with the broker when the sale is placed, not afterward. The shares paid the most for carry the least gain. Blank, every share sold carries the average cost. {!readOnly && <button type="button" className="bp-dpo-link" onClick={() => setPick({ on: false })}>Use average cost</button>}</p>
              </>) : (!readOnly && st.value > 0 && st.basis !== null && whole > 0 && (
                <p className="bp-dpo-foot"><button type="button" className="bp-dpo-link" onClick={() => setPick({ on: true })}>+ Picking which shares to sell?</button> Selling the shares paid the most for first can cut the tax.</p>
              ))}
              {whole !== null && <p className="bp-dpo-foot">{whole > 0 ? <>Gain in the holdings: <b>{money(whole)}</b>, {Math.round((whole / st.value) * 100)} cents of every dollar {st.pick?.used ? "across the holdings; the shares picked carry their own" : "sold"}. {long ? "Long-term: taxed at capital gains rates." : "Short-term: taxed as ordinary income."}</> : <>No gain in the holdings, so selling them is not taxed.</>}</p>}
            </div>
            <div className="bp-dpo-sellout">
              {sale ? (<>
                <div className="bp-dpo-over">To put {money(basePath.down)} down ({pctTxt(base)})</div>
                <dl className="bp-dpo-dl">
                  <dt>Investments to sell<small>{sale.tax > 0.5 ? <>{money(sale.need)} ÷ (1 − {rate(sale.rateOnSale)}): what is left after the tax is the down payment</> : <>No tax on the sale, so it is the down payment</>}</small></dt><dd>{money(sale.sell)}</dd>
                  <dt>Gain in that sale<small>{money(sale.sell)} × {rate(sale.share)}. The other {cents(1 - sale.share)} of each dollar sold is what was paid, and comes back untaxed{st.pick?.used ? <>. {money(sale.picked)} of it is the shares picked</> : null}</small></dt><dd>{money(sale.gain)}</dd>
                  {sale.parts && sale.gain > 0.5 && (<>
                    <dt>Federal, {long ? "long-term rates" : "as ordinary income"}<small>{money(sale.gain)} × {rate(sale.parts.fed / sale.gain)}{long ? ". Long-term gains are taxed at 0%, 15% or 20%, by income" : ". Stacked on top of income, at its brackets"}</small></dt><dd>{money(sale.parts.fed)}</dd>
                    {sale.parts.niit > 0.5 && (<><dt>Net investment income tax<small>{money(sale.parts.niitBase)} × 3.8%: only the part of the gain that lifts income over {fmt(sale.parts.niitOver)}</small></dt><dd>{money(sale.parts.niit)}</dd></>)}
                    <dt>{taxState || "State"}<small>{sale.parts.state > 0.5 ? <>{money(sale.gain)} × {rate(sale.parts.state / sale.gain)}, the state's income tax on the gain</> : "No state tax on the gain"}</small></dt><dd>{sale.parts.state > 0.5 ? money(sale.parts.state) : "None"}</dd>
                  </>)}
                  <dt className="tot">Tax to sell</dt><dd className="tot">{money(sale.tax)}</dd>
                  <dt>Tax rate on the gain<small>{sale.gain > 0.5 ? <>{money(sale.tax)} ÷ {money(sale.gain)}</> : "No gain in the sale"}</small></dt><dd>{sale.gain > 0.5 ? rate(sale.rateOnGain) : "--"}</dd>
                  <dt>Tax on each dollar sold<small>{rate(sale.share)} of a dollar is gain × {rate(sale.rateOnGain)}</small></dt><dd>{cents(sale.rateOnSale)}</dd>
                </dl>
                {avg && Math.abs(avg.tax - sale.tax) > 0.5 && (
                  <p className="bp-dpo-foot">At average cost the sale would be {money(avg.sell)} with {money(avg.tax)} of tax. Picking the shares {avg.tax > sale.tax ? <>saves <b>{money(avg.tax - sale.tax)}</b> of tax today</> : <>costs <b>{money(sale.tax - avg.tax)}</b> more tax today</>}; the shares left carry the rest of the gain.</p>
                )}
                {other && otherPct !== null && Math.abs(other.tax - sale.tax) > 0.5 && (
                  <p className="bp-dpo-foot">At {pctTxt(otherPct)} down the sale is {money(other.sell)} with {money(other.tax)} of tax: {other.tax < sale.tax ? <>{money(sale.tax - other.tax)} less tax today, and {money(st.kept.stock)} of investments stay unsold.</> : <>{money(other.tax - sale.tax)} more tax today, and {money(st.kept.stock)} more of the investments are sold.</>}</p>
                )}
              </>) : (
                <div className="bp-dpo-empty">{st.needs === "income" ? "The tax on a gain depends on the bracket it lands in. Add income to work it out." : st.needs === "value" ? "Type what the investments are worth today." : "Type what was paid for them. The tax is on the gain: the value less the cost basis."}</div>
              )}
            </div>
          </div>
        )}
        {st.pick?.bad && <Note label="Shares picked · do not fit" color={T.orange}>The shares picked to sell first are worth more, or cost more, than the holdings above. Until that is fixed the sale is worked out at average cost.</Note>}
        {sale && closing && (
          <Note label="Stock sale · down payment only" color={T.blue} fact={closing.sale ? { value: money(closing.sale.sell), label: "to cover all of it" } : undefined}>
            The sale above raises the down payment. Cash to close on this Blueprint is {money(closing.cashToClose)}: the down payment plus {money(closing.costs)} of closing costs and prepaids, which are about the same at every down payment.
            {closing.sale && <> Raising all of it from the sale means selling {money(closing.sale.sell)}, with {money(closing.sale.tax)} of tax{closing.sale.covered ? "" : " (the holdings fall short)"}.</>}
            {sale.tax > 0.5 && <> The tax is not paid at closing: it comes due with the tax return or estimated payments, so it has to be set aside.</>}
          </Note>
        )}
        {sale && !sale.covered && <Note label="Stock sale · falls short" color={T.orange} fact={{ value: money(sale.cash), label: "from cash" }}>Selling all of it nets {money(sale.net)} after tax, short of the {money(basePath.down)} down payment. The rest is counted as cash.</Note>}
        {sale && !long && sale.gain > 0 && <Note label="Stock sale · short-term" color={T.orange}>Held a year or less, the gain is taxed as ordinary income. Shares that pass the one-year mark before they are sold get the lower long-term rates.</Note>}
        {st.on && st.needs === "income" && <Note label="Stock sale · needs income" color={T.orange}>Add income to work out the tax on the sale. Until then the comparison treats the down payment as cash.</Note>}
        {sale && <p className="bp-dpo-foot">{st.pick?.used ? "The shares picked are sold first at their own cost basis, then the rest at what basis is left" : "The shares sold carry the holdings' average cost basis"}, and the gain is stacked on top of this Blueprint's income for the year. The comparison below starts both paths with the same investments: the smaller down payment sells less, keeps the rest invested with its gain, and pays the tax on it at the end of the timeframe at long-term rates. An estimate, not tax advice: confirm with a CPA.</p>}
      </TabCard>
    );
  };

  // The tax savings behind each down payment, and what the larger one gives up.
  const taxCard = () => {
    const tHi = options.find((o) => o.pct === hiPct)?.tax, tLo = options.find((o) => o.pct === loPct)?.tax;
    if (!tHi || !tLo) return null;
    const lost1 = tLo.year1 - tHi.year1, lostAll = tLo.total - tHi.total;
    const yrs = `${years} ${years === 1 ? "year" : "years"}`;
    const a = tHi.detail, b = tLo.detail;
    const line = (label, x, y, cls = "") => (<tr className={cls}><td>{label}</td><td>{x}</td><td>{y}</td></tr>);
    const signed = (v) => (Math.abs(v) < 0.5 ? "Same" : `${v > 0 ? "-" : "+"}${money(v)}`);
    return (
      <TabCard T={T} title="Tax savings at each down payment" open={taxOpen} onToggle={() => setTaxOpen(!taxOpen)}
        figure={!mid ? null : lost1 > 0.5 ? money(lost1) : "No change"} sub={mid && lost1 > 0.5 ? ` a year given up at ${pctTxt(hiPct)}` : null}
        style={{ background: T.card, borderRadius: 14, padding: "14px 16px", marginTop: 22, overflowX: "auto" }}>
        <p className="bp-dpo-lede">
          {lost1 > 0.5
            ? <>A larger down payment means a smaller loan and less interest to write off. Putting <b>{pctTxt(hiPct)}</b> down instead of {pctTxt(loPct)} gives up <b>{money(lost1)}</b> of tax savings in year one and <b>{money(lostAll)}</b> over {yrs}. It also means {money(tLo.interestTotal - tHi.interestTotal)} less interest paid over those years. Both are already counted in the break-even above.</>
            : <>The tax savings are the same at {pctTxt(hiPct)} and {pctTxt(loPct)} down: the extra interest does not add a write-off on this file.</>}
        </p>
        {a && b && (<>
          <div className="bp-dpo-over">The math, year one</div>
          <table className="bp-dpo-table math">
            <thead><tr><th /><th>{pctTxt(hiPct)} down</th><th>{pctTxt(loPct)} down</th></tr></thead>
            <tbody>
              {line("Loan", money(hi.loan), money(lo.loan))}
              {line("Interest paid in year one", money(tHi.interest1), money(tLo.interest1))}
              {line(<>Interest that counts <small>on the first {fmt(a.mortIntDeductLimit)} of loan</small></>, money(a.fedMortInt), money(b.fedMortInt))}
              {line(<>Property tax and state income tax <small>one bucket, capped at {fmt(a.saltCap)}</small></>, money(a.fedSalt), money(b.fedSalt))}
              {line("Itemized write-offs", money(a.fedItemized), money(b.fedItemized), "sub")}
              {line("Standard deduction", money(a.fedStdDeduction), money(b.fedStdDeduction))}
              {line(<>Deduction used <small>the larger of the two</small></>, money(a.fedDeductionAfter), money(b.fedDeductionAfter))}
              {line(a.hasCurrentHome ? "Deduction today, in the current home" : "Deduction today, renting", money(a.fedDeductionBefore), money(b.fedDeductionBefore))}
              {line("Federal tax saved", money(a.fedSavings), money(b.fedSavings), "sub")}
              {line(`${taxState || "State"} tax saved`, a.stateSavings > 0.5 || b.stateSavings > 0.5 ? money(a.stateSavings) : "None", a.stateSavings > 0.5 || b.stateSavings > 0.5 ? money(b.stateSavings) : "None")}
              {line("Tax savings, year one", money(tHi.year1), money(tLo.year1), "tot")}
              {line(`Tax savings over ${yrs}`, money(tHi.total), money(tLo.total), "tot2")}
            </tbody>
          </table>
        </>)}
        <div className="bp-dpo-over" style={{ marginTop: 18 }}>Every down payment</div>
        <table className="bp-dpo-table math">
          <thead><tr>
            <th>{mid ? "Down payment" : "Down"}</th>
            {mid && <th>Loan</th>}
            {mid && <th>Interest, year one</th>}
            <th>{mid ? "Tax savings, year one" : "Saved, yr 1"}</th>
            <th>{mid ? `Against ${pctTxt(base)} down` : `vs ${pctTxt(base)}`}</th>
            {mid && <th>Over {yrs}</th>}
          </tr></thead>
          <tbody>
            {options.filter((o) => o.tax).map((o) => (
              <tr key={o.pct} className={o.isBase ? "base" : ""}>
                <td><b>{pctTxt(o.pct)}</b>{o.isBase && mid && <span className="bp-dpo-tag">This Blueprint</span>}</td>
                {mid && <td>{money(o.path.loan)}</td>}
                {mid && <td>{money(o.tax.interest1)}</td>}
                <td>{money(o.tax.year1)}</td>
                <td className={o.isBase ? "" : o.tax.lost1 > 0.5 ? "less" : o.tax.lost1 < -0.5 ? "more" : ""}>{o.isBase ? "--" : signed(o.tax.lost1)}{!o.isBase && mid && Math.abs(o.tax.lostTotal) >= 0.5 && <small>{signed(o.tax.lostTotal)} over {yrs}</small>}</td>
                {mid && <td>{money(o.tax.total)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="bp-dpo-foot">Year one is the largest: interest falls each year as the loan is paid down, so the tax savings do too. Each year is worked out by the same engine as the Tax Savings section, on this Blueprint's income, filing status and state. An estimate, not tax advice: confirm with a CPA.</p>
      </TabCard>
    );
  };

  const scalePos = (v) => Math.max(0, Math.min(100, (v / 14) * 100));
  const gaps = options.map((o) => Math.abs(o.gap || 0));
  const gapMax = Math.max(1, ...gaps);

  return (
    <div ref={ref} className={`bp-dpo${wide ? " wide" : ""}${mid ? " mid" : ""}`} style={vars}>

      {/* Assumptions */}
      <div className="bp-dpo-ctl">
        <label><span className="bp-dpo-over">Market return, a year</span>
          <span className="bp-dpo-row">
            <Pills picks={DOWN_RETURN_PICKS} value={ret} disabled={readOnly} onPick={(p) => set({ ret: p })} />
            <PctBox label="Market return, percent a year" value={ret !== null && !DOWN_RETURN_PICKS.includes(ret) ? ret : null} disabled={readOnly} placeholder="Other" onCommit={(n) => set({ ret: n })} />
          </span>
        </label>
        <label><span className="bp-dpo-over">Home appreciation, a year</span>
          <span className="bp-dpo-row">
            <Pills picks={DOWN_APPRECIATION_PICKS} value={app} disabled={readOnly} onPick={(p) => { if (!readOnly) setAppreciationRate(p); }} />
          </span>
        </label>
        <label><span className="bp-dpo-over">Timeframe: {years} {years === 1 ? "year" : "years"}</span>
          <input type="range" min="1" max={maxYears} value={years} disabled={readOnly} aria-label="Timeframe in years" onChange={(e) => set({ years: Number(e.target.value) })} />
        </label>
      </div>

      {stockCard()}

      {/* The answer */}
      <div className="bp-dpo-band" style={{ ...T.band, background: blueFill(T, T.band.background) }}>
        <div>
          <div className="bp-dpo-over light">Break-even market return · {years} {years === 1 ? "year" : "years"}</div>
          <div className="bp-dpo-big">{beTxt}</div>
        </div>
        <p>{beSentence}</p>
        <div className="bp-dpo-stat">
          {hasRet ? (<>
            <div className="bp-dpo-over light">At {pctTxt(ret)}, year {years}</div>
            <b>{pctTxt(loAhead ? loPct : hiPct)} down ahead</b>
            <span>by {money(at.gap)}</span>
          </>) : (<>
            <div className="bp-dpo-over light">Who is ahead</div>
            <b>Pick a market return</b>
            <span>to see it in dollars</span>
          </>)}
        </div>
      </div>

      {/* Two paths */}
      <div className="bp-dpo-paths">
        {pathCard(hi, hasRet ? at.hi : null, hasRet && !loAhead, "More into the home")}
        {pathCard(lo, hasRet ? at.lo : null, loAhead, `Keep ${money(earns.extra)} invested`)}
      </div>
      <div className="bp-dpo-short">
        <span className="bp-dpo-over">The short version</span>
        {hasRet
          ? <>At {pctTxt(ret)} a year, {loAhead ? <>keeping {money(earns.extra)} invested</> : <>putting the extra {money(earns.extra)} down</>} is ahead by <b>{money(at.gap)}</b> after {years} {years === 1 ? "year" : "years"}. {be.kind === "value" && <>The tie is at <b>{beTxt}</b>. </>}</>
          : <>{be.kind === "value" ? <>Keeping {money(earns.extra)} invested wins if the market averages more than <b>{beTxt}</b> a year for {years} {years === 1 ? "year" : "years"}. </> : null}</>}
        The extra down payment itself {earnsTxt}, with no risk.
      </div>

      {/* Over time | the scale */}
      <div className="bp-dpo-grid">
        <TabCard T={T} title="Which path is ahead, year by year" style={{ background: T.card, borderRadius: 14, padding: "14px 14px 12px", minWidth: 0 }}>
          {hasRet ? (<>
            <Chart T={T} rows={rows} years={years} cross={cross} pmiOffMonth={lo.pmiOffMonth} maxYears={Math.min(maxYears, rows.length)} />
            <div className="bp-dpo-legend">
              <span><i style={{ background: T.green }} />Keeping the money invested is ahead</span>
              <span><i style={{ background: T.blue }} />Putting more down is ahead</span>
            </div>
          </>) : (
            <div className="bp-dpo-empty">Pick a market return above to see the two paths year by year. The break-even beside this needs no forecast.</div>
          )}
          <div className="bp-dpo-chips">
            {[5, 10, 20, 30].filter((y) => y <= maxYears).map((y) => (
              <button key={y} type="button" disabled={readOnly} className={`bp-dpo-pill${y === years ? " on" : ""}`} onClick={() => set({ years: y })}>Year {y}</button>
            ))}
          </div>
        </TabCard>
        <TabCard T={T} title="What the market has to earn" style={{ background: T.card, borderRadius: 14, padding: "14px 16px", minWidth: 0 }}>
          {be.kind === "value" ? (<>
            <div className="bp-dpo-scale" style={{ "--be": `${scalePos(be.ret)}%` }}>
              <div className="track" />
              <div className="mk" style={{ left: `${scalePos(be.ret)}%` }}><b>{beTxt}</b>break-even</div>
              {hasRet && <div className="mk you" style={{ left: `${scalePos(ret)}%` }}>your pick: {pctTxt(ret)}</div>}
            </div>
            <div className="bp-dpo-ends"><span>More down wins</span><span>Investing wins</span></div>
          </>) : (
            <div className="bp-dpo-empty">{be.kind === "any" ? "Keeping the money invested is ahead at any return over this timeframe." : "No return up to 30% a year puts the smaller down payment ahead over this timeframe."}</div>
          )}
          <div className="bp-dpo-earn">
            <div><span className="bp-dpo-over">Extra down earns{earns.hasPmi ? ", PMI on" : ""}</span><b>{one(earns.withPmi)}</b></div>
            <div><span className="bp-dpo-over">{earns.hasPmi ? "After PMI is off" : "Certain, after tax"}</span><b>{one(earns.afterPmi)}</b></div>
          </div>
          <div className="bp-dpo-over" style={{ marginTop: 16 }}>The math, year one</div>
          <dl className="bp-dpo-dl">
            <dt>Interest not paid</dt><dd>{money(earns.interestSaved)}</dd>
            {earns.hasPmi && (<><dt>PMI not paid</dt><dd>{money(earns.pmiSaved)}</dd></>)}
            {!noIncome && (<><dt>Tax savings given up</dt><dd>{earns.taxLost > 0.5 ? `-${money(earns.taxLost)}` : "None"}</dd></>)}
            <dt className="tot">Earned on the extra {money(earns.extra)}</dt><dd className="tot">{money(earns.interestSaved + earns.pmiSaved - earns.taxLost)} · {one(earns.withPmi)}</dd>
          </dl>
          <p className="bp-dpo-foot">The scale runs 0% to 14% a year. What the extra down payment earns is interest and PMI not paid, less the tax savings given up: it does not depend on the market.</p>
        </TabCard>
      </div>

      {/* Every down payment */}
      <TabCard T={T} title="Every down payment" style={{ background: T.card, borderRadius: 14, padding: mid ? "6px 8px 4px" : "4px 4px 2px", marginTop: 22, overflowX: "auto" }}>
        <table className="bp-dpo-table">
          <thead><tr>
            <th>Down payment</th>
            {mid && <th>Cash kept</th>}
            <th>Payment</th>
            {wide && <th>PMI</th>}
            <th>Break-even</th>
            {mid && <th className="barcell">{hasRet ? `Year ${years} at ${pctTxt(ret)}` : `Year ${years}`}</th>}
            <th />
          </tr></thead>
          <tbody>
            {options.map((o) => {
              const p = o.path, pick = () => { if (!o.isBase) set({ alt: o.pct }); };
              const w = (Math.abs(o.gap || 0) / gapMax) * 50;
              return (
                <tr key={o.pct} className={`${o.isBase ? "base" : ""}${o.isAlt ? " sel" : ""}`} onClick={pick}>
                  <td>
                    {/* The percent is a real button so a keyboard can pick the row too; the row click stays as a convenience. */}
                    <button type="button" className="bp-dpo-link dn" aria-pressed={o.isAlt} disabled={o.isBase} onClick={(e) => { e.stopPropagation(); pick(); }}>{pctTxt(o.pct)}</button>
                    {o.isBase && <span className="bp-dpo-tag">This Blueprint</span>}
                    {o.isAlt && <span className="bp-dpo-tag cmp">Comparing</span>}
                    {o.dtiOver && <span className="bp-dpo-tag warn">DTI {Math.round(o.dti * 100)}%</span>}
                    {o.categoryChanged && <span className="bp-dpo-tag warn">{o.category}</span>}
                    <small>{money(p.down)} down · {money(p.loan)} loan</small>
                    {o.sale && <small>Sell {money(o.sale.sell)} · {money(o.sale.tax)} tax</small>}
                  </td>
                  {mid && <td>{o.isBase ? "--" : `${o.keep > 0 ? "+" : "-"}${money(o.keep)}`}<small>{o.isBase ? "" : o.keep > 0 ? "stays invested" : "more into the home"}</small></td>}
                  <td>
                    {money(p.pi + p.pmi)}
                    <small onClick={(e) => e.stopPropagation()}>
                      {o.isBase || readOnly ? `at ${pctTxt(p.rate)}` : (
                        <span className="bp-dpo-rate">at <PctBox label={`Rate at ${pctTxt(o.pct)} down`} value={p.rate} onCommit={(n) => set({ rates: { ...(downOpt?.rates || {}), [o.pct]: n && n !== baseRate ? n : 0 } })} /></span>
                      )}
                    </small>
                    {!wide && p.pmi > 0 && <small>PMI {money(p.pmi)}, off yr {yearOf(p.pmiOffMonth)}</small>}
                  </td>
                  {wide && <td>{p.pmi > 0 ? `${money(p.pmi)}/mo` : "None"}<small>{p.pmi > 0 ? `off in year ${yearOf(p.pmiOffMonth)}` : ""}</small></td>}
                  <td><b>{o.isBase ? "--" : breakevenText(o.be)}</b>{mid && <small>{o.isBase ? "" : o.pct < base ? "market must beat this" : "below this, more down wins"}</small>}</td>
                  {mid && (
                    <td className="barcell">
                      {o.isBase ? <small>the baseline</small> : o.gap === null ? <small>pick a market return</small> : (<>
                        <span className={o.gap > 0 ? "pos" : "neg"}>{o.gap > 0 ? "ahead " : "behind "}{money(o.gap)}</span>
                        <div className="bar"><u /><i style={o.gap > 0 ? { left: "50%", width: `${w}%`, background: T.green } : { right: "50%", width: `${w}%`, background: T.blue }} /></div>
                      </>)}
                    </td>
                  )}
                  <td>{!o.isBase && !readOnly && applyDown && <button type="button" className="bp-dpo-link" onClick={(e) => { e.stopPropagation(); applyDown(o.pct, o.typedRate ? p.rate : null); }}>Apply</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!readOnly && (
          <button type="button" className="bp-dpo-more" onClick={() => set(more ? { more: false, ...(view.alt > 25 ? { alt: null } : {}) } : { more: true })}>
            {more ? "Show fewer" : <>Load more <span>30%, 40% and 50% down</span></>}
          </button>
        )}
      </TabCard>
      {!noIncome && taxCard()}
      <p className="bp-dpo-foot">Tap a row to compare it with this Blueprint's down payment. Both paths start with the same cash and spend the same each month: whoever has the lower payment invests the difference. The investments compound: each year's growth stays invested and earns the next year's return. Investment gains are taxed at the end of the timeframe at long-term rates. A rate typed for a down payment is used for that row only.</p>

      {noIncome && <Note label="Tax · needs income" color={T.orange}>Add income to count the tax savings on each down payment. Until then the comparison leaves taxes out.</Note>}
      {!noIncome && share < 0.999 && (
        <Note label="Tax · write-off limit" color={T.orange} fact={{ value: `${Math.round(share * 100)}%`, label: "of extra interest counts" }}>
          {share > 0.001
            ? <>Only {Math.round(share * 100)}% of the extra interest at {pctTxt(loPct)} down can count toward a write-off: mortgage interest counts on the first {fmt(interestLimit)} of loan.</>
            : <>None of the extra interest at {pctTxt(loPct)} down can be written off: both loans are over the {fmt(interestLimit)} limit on mortgage interest.</>}
          {" "}Property tax is the same at every down payment.
        </Note>
      )}
      <Note label="Assumptions · not a forecast" color={T.orange}>
        {hasRet ? <>{pctTxt(ret)} in the market</> : <>The market return you pick</>} and {pctTxt(app)} on the home are the same every year, with no bad years, and the market return compounds year over year. What the extra down payment saves is certain. The home gains the same on both paths, so appreciation only moves the answer by taking PMI off sooner.{noIncome ? "" : " Tax savings follow the SALT cap in the law today: up 1% a year through 2029, then $10,000 from 2030."} An illustration, not investment advice.
      </Note>
    </div>
  );
}
