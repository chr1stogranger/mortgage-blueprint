import React, { useId, useMemo, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { useWidth } from "../lib/useWidth.js";
import { useTween, useSeen } from "../lib/useTween.js";
import { milestoneYears, niceTicks, niceRange, fmtAxis, curvePath, bandPath } from "../lib/equityChart.js";

// Rent vs Buy's charts (Chris 2026-12-03), the same treatment as the Equity
// section (components/EquityCharts.jsx): one year is in hand at a time, from
// moving over either chart, dragging on a phone or tapping a chip, and the
// headline and both charts follow it. They draw in the first time they are
// on screen and glide when a number changes. Every figure is rbCalc's.

const overline = (T) => ({ fontFamily: MONO, fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase", color: T.textTertiary, fontWeight: 500 });
const dot = (c) => ({ width: 8, height: 8, borderRadius: 9999, background: c, display: "inline-block", flex: "none" });
const signed = (v, fmt) => `${v >= 0 ? "+" : "-"}${fmt(Math.abs(v))}`;

function Num({ value, ms = 260, fmt }) {
  return fmt(useTween(value, ms));
}

/** Today's rent beside today's payment, as two bars that grow in. */
export function RentBuyBars({ T, fmt, rent, payment }) {
  const [ref, seen] = useSeen(0.3);
  const p = useTween(seen ? 1 : 0, 1100);
  const top = Math.max(rent, payment, 1);
  const more = payment > rent;
  const rows = [["Renting", rent, T.red, "per month today"], ["Buying", payment, T.blue, "PITI + HOA"]];
  return (
    <div ref={ref}>
      {rows.map(([label, v, color, sub]) => (
        <div key={label} style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
            <div><span style={overline(T)}>{label}</span> <span style={{ fontSize: 12, color: T.textTertiary, marginLeft: 6 }}>{sub}</span></div>
            <div style={{ fontSize: 24, fontWeight: 700, color, fontFamily: FONT, letterSpacing: "-0.03em" }}><Num value={seen ? v : 0} ms={p >= 1 ? 260 : 1000} fmt={fmt} /></div>
          </div>
          <div style={{ height: 10, borderRadius: 9999, background: T.inputBg, overflow: "hidden", marginTop: 6 }}>
            <div style={{ height: "100%", width: `${(v / top) * 100 * p}%`, background: color, borderRadius: 9999 }} />
          </div>
        </div>
      ))}
      <div style={{ fontSize: 14, color: T.textSecondary, borderTop: `1px solid ${T.separator}`, paddingTop: 12 }}>
        Buying is <strong style={{ color: more ? T.red : T.green }}>{fmt(Math.abs(payment - rent))}/mo {more ? "more" : "less"}</strong> than renting today
      </div>
    </div>
  );
}

export default function RentVsBuyCharts({ T, fmt, rbCalc, payment, Card, Sec }) {
  const uid = useId().replace(/:/g, "");
  const rows = rbCalc.data;
  const flat = useMemo(() => rows.flatMap((r) => [r.buyerNet, r.renterNet, r.rentMo]), [rows]);
  const glide = useTween(flat, 550);
  const g = glide.length === flat.length ? glide : flat;
  const payG = useTween(payment, 550);
  const [seenRef, seen] = useSeen(0.15);
  const p = useTween(seen ? 1 : 0, 1500);
  const drawn = p >= 1;
  const [wRef, w] = useWidth();
  const [hover, setHover] = useState(null);
  const [pin, setPin] = useState(null);

  const n = rows.length, last = n - 1;
  if (n < 2) return null;
  const picked = hover ?? pin;
  const idx = Math.min(last, Math.max(0, picked ?? last));
  const act = rows[idx];
  const adv = act.buyerNet - act.renterNet;
  const countMs = drawn ? 240 : 1300;
  const show = (v) => (seen ? v : 0);
  const be = rbCalc.breakEvenYear;
  const yearName = (yr) => (yr === 0 ? "Today" : `Year ${yr}`);

  // ── Shared geometry ──
  const W = Math.max(w, 0), H = Math.round(Math.min(300, Math.max(210, W * 0.48)));
  const pad = { t: 28, r: 14, b: 26, l: 52 };
  const cW = Math.max(1, W - pad.l - pad.r), cH = H - pad.t - pad.b;
  const x = (i) => pad.l + (i / last) * cW;
  const xStep = last >= 15 ? (W < 340 ? 10 : 5) : last > 7 ? 2 : 1;
  const xLabels = rows.map((r) => r.yr).filter((yr) => yr % xStep === 0);
  if (!xLabels.includes(last)) xLabels.push(last);
  const at = (px) => Math.min(last, Math.max(0, Math.round(((px - pad.l) / cW) * last)));
  const surface = {
    onPointerMove: (e) => { const i = at(e.clientX - e.currentTarget.getBoundingClientRect().left); if (e.pointerType === "mouse") setHover(i); else setPin(i); },
    onPointerDown: (e) => { const i = at(e.clientX - e.currentTarget.getBoundingClientRect().left); setPin((cur) => (e.pointerType === "mouse" && cur === i ? null : i)); },
    onPointerLeave: () => setHover(null),
    style: { cursor: "crosshair", touchAction: "pan-y" },
  };
  const wipe = <clipPath id={`${uid}wipe`}><rect x={pad.l - 6} y={0} width={(cW + 12) * p} height={400} /></clipPath>;
  const xAxis = (h) => xLabels.map((yr) => (
    <text key={yr} x={x(yr)} y={h - 7} textAnchor={yr === 0 ? "start" : yr === last ? "end" : "middle"} fill={T.textTertiary} fontSize="10.5" fontFamily={FONT}>{yr === 0 ? "Today" : `Yr ${yr}`}</text>
  ));
  const grid = (ticks, yy) => ticks.map((t) => (
    <g key={t}>
      <line x1={pad.l} x2={pad.l + cW} y1={yy(t)} y2={yy(t)} stroke={t === 0 ? T.textTertiary : T.separator} strokeOpacity={t === 0 ? 0.55 : 1} strokeWidth="1" strokeDasharray={t === 0 ? undefined : "2 4"} />
      <text x={pad.l - 8} y={yy(t) + 3.5} textAnchor="end" fill={T.textTertiary} fontSize="10.5" fontFamily={FONT}>{fmtAxis(t)}</text>
    </g>
  ));
  const pill = (cx, top, text) => (
    <g transform={`translate(${Math.min(pad.l + cW - 22, Math.max(pad.l + 22, cx))},${top})`}>
      <rect x="-22" y="-9" width="44" height="18" rx="9" fill={T.text} />
      <text y="3.5" textAnchor="middle" fill={T.card} fontSize="10.5" fontWeight="600" fontFamily={FONT}>{text}</text>
    </g>
  );
  const marker = (yr, text, color, h) => {
    const cx = x(yr), right = cx > pad.l + cW * 0.6;
    return (
      <g style={{ opacity: drawn ? 1 : 0, transition: "opacity 0.5s ease" }} pointerEvents="none">
        <line x1={cx} x2={cx} y1={pad.t - 4} y2={h - pad.b} stroke={color} strokeWidth="1" strokeDasharray="3 3" />
        <text x={cx + (right ? -6 : 6)} y={pad.t + 6} textAnchor={right ? "end" : "start"} fill={color} fontSize="10.5" fontWeight="600" fontFamily={FONT}>{text}</text>
      </g>
    );
  };

  // ── Where each path leaves you ──
  const range = niceRange(Math.min(...rows.map((r) => Math.min(r.buyerNet, r.renterNet))), Math.max(...rows.map((r) => Math.max(r.buyerNet, r.renterNet))));
  const y = (v) => pad.t + cH - ((v - range.lo) / (range.hi - range.lo)) * cH;
  const buyPts = rows.map((_, i) => [x(i), y(g[i * 3])]);
  const rentPts = rows.map((_, i) => [x(i), y(g[i * 3 + 1])]);
  const hiPts = rows.map((_, i) => [x(i), y(Math.max(g[i * 3], g[i * 3 + 1]))]);

  // ── Rent against the payment ──
  const RH = 200;
  const rT = niceTicks(Math.max(...rows.map((r) => r.rentMo), payment, 1), 3);
  const ry = (v) => pad.t + (RH - pad.t - pad.b) * (1 - v / rT.top);
  const rPts = rows.map((_, i) => [x(i), ry(g[i * 3 + 2])]);
  const rBase = rows.map((_, i) => [x(i), ry(0)]);
  const passYr = rows[0].rentMo <= payment ? rows.find((r) => r.yr > 0 && r.rentMo > payment)?.yr ?? null : null;
  const totalRent = rows.reduce((s, d) => s + d.annualRentCost, 0);
  const chips = milestoneYears(last);

  return (
    <div ref={seenRef}>
      <Sec title="Wealth Comparison Over Time">
        <Card pad={18}>
          <div style={overline(T)}>{adv >= 0 ? "Buying ahead" : "Renting ahead"} · {yearName(act.yr)}</div>
          <div style={{ fontSize: 34, fontWeight: 700, color: adv >= 0 ? T.green : T.red, letterSpacing: "-0.03em", lineHeight: 1.1, marginTop: 4, fontFamily: FONT }}>
            <Num value={show(adv)} ms={countMs} fmt={(v) => signed(v, fmt)} />
          </div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 8, fontSize: 12, color: T.textSecondary }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><i style={dot(T.blue)} />Buying <b style={{ color: T.text, fontWeight: 600 }}><Num value={show(act.buyerNet)} ms={countMs} fmt={fmt} /></b></span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><i style={dot(T.red)} />Renting <b style={{ color: T.text, fontWeight: 600 }}><Num value={show(act.renterNet)} ms={countMs} fmt={fmt} /></b></span>
          </div>
          <div ref={wRef} style={{ marginTop: 6, height: H }}>
            {W > 0 && (
              <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Buying and renting compared by year. ${yearName(act.yr)}: ${adv >= 0 ? "buying" : "renting"} ahead by ${fmt(Math.abs(adv))}.`} style={{ display: "block", overflow: "visible" }}>
                <defs>{wipe}</defs>
                {grid(range.ticks, y)}
                {xAxis(H)}
                <g clipPath={`url(#${uid}wipe)`}>
                  <path d={bandPath(hiPts, rentPts)} fill={T.green} opacity="0.2" />
                  <path d={bandPath(hiPts, buyPts)} fill={T.red} opacity="0.16" />
                  <path d={curvePath(rentPts)} fill="none" stroke={T.red} strokeWidth="2" strokeLinecap="round" />
                  <path d={curvePath(buyPts)} fill="none" stroke={T.blue} strokeWidth="2.75" strokeLinecap="round" />
                </g>
                {be != null && be !== idx && marker(be, `Break-even · Yr ${be}`, T.green, H)}
                <g style={{ opacity: drawn || picked != null ? 1 : 0, transition: "opacity 0.4s ease" }} pointerEvents="none">
                  <line x1={x(idx)} x2={x(idx)} y1={pad.t - 6} y2={H - pad.b} stroke={T.textTertiary} strokeWidth="1" strokeDasharray="2 3" opacity="0.6" />
                  <line x1={x(idx)} x2={x(idx)} y1={buyPts[idx][1]} y2={rentPts[idx][1]} stroke={adv >= 0 ? T.green : T.red} strokeWidth="3" strokeLinecap="round" />
                  <circle cx={x(idx)} cy={rentPts[idx][1]} r="4.5" fill={T.red} stroke={T.card} strokeWidth="2" />
                  <circle className="bp-eq-halo" cx={x(idx)} cy={buyPts[idx][1]} r="5" fill={T.blue} />
                  <circle cx={x(idx)} cy={buyPts[idx][1]} r="5" fill={T.blue} stroke={T.card} strokeWidth="2" />
                  {pill(x(idx), pad.t - 16, act.yr === 0 ? "Today" : `Yr ${act.yr}`)}
                </g>
                <rect x={0} y={0} width={W} height={H} fill="transparent" {...surface} />
              </svg>
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${chips.length}, 1fr)`, gap: 8, marginTop: 12 }}>
            {chips.map((yr) => {
              const on = idx === yr, a = rows[yr].buyerNet - rows[yr].renterNet, c = a >= 0 ? T.green : T.red;
              return (
                <button key={yr} className="bp-eq-chip" aria-pressed={on} onClick={() => setPin((cur) => (cur === yr ? null : yr))}
                  style={{ textAlign: "left", background: on ? `${c}14` : T.inputBg, border: `1px solid ${on ? c : "transparent"}`, borderRadius: 12, padding: "9px 12px", cursor: "pointer", fontFamily: FONT, color: T.text, minWidth: 0 }}>
                  <div style={overline(T)}>Year {yr}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: c, marginTop: 2, letterSpacing: "-0.02em" }}><Num value={show(a)} ms={countMs} fmt={(v) => signed(v, (n) => fmt(n, true))} /></div>
                  <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 1 }}>{a >= 0 ? "Buy wins" : "Rent wins"}</div>
                </button>
              );
            })}
          </div>
          <div style={{ fontSize: 12, color: T.textSecondary, marginTop: 12, lineHeight: 1.5 }}>
            Each line is what that path leaves you with, less what it cost: home equity for buying, the cash to close invested for renting.
            {be != null && <> Buying overtakes renting at <strong style={{ color: T.green }}>year {be}</strong>.</>}
          </div>
        </Card>
      </Sec>

      <Sec title="The Hidden Costs of Renting">
        <Card pad={18}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Rent climbs, the payment holds</div>
            <div style={overline(T)}>{yearName(act.yr)}</div>
          </div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 8, fontSize: 12, color: T.textSecondary }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><i style={dot(T.red)} />Rent <b style={{ color: T.text, fontWeight: 600 }}><Num value={show(act.rentMo)} ms={countMs} fmt={fmt} />/mo</b></span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><i style={dot(T.blue)} />Payment <b style={{ color: T.text, fontWeight: 600 }}><Num value={show(payment)} ms={countMs} fmt={fmt} />/mo</b></span>
          </div>
          <div style={{ marginTop: 6, height: RH }}>
            {W > 0 && (
              <svg width={W} height={RH} viewBox={`0 0 ${W} ${RH}`} role="img" aria-label={`Monthly rent by year against the payment. ${yearName(act.yr)}: rent ${fmt(act.rentMo)}, payment ${fmt(payment)}.`} style={{ display: "block", overflow: "visible" }}>
                <defs>
                  <linearGradient id={`${uid}rent`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={T.red} stopOpacity="0.3" />
                    <stop offset="1" stopColor={T.red} stopOpacity="0.03" />
                  </linearGradient>
                </defs>
                {grid(rT.ticks, ry)}
                {xAxis(RH)}
                <g clipPath={`url(#${uid}wipe)`}>
                  <path d={bandPath(rPts, rBase)} fill={`url(#${uid}rent)`} />
                  <path d={curvePath(rPts)} fill="none" stroke={T.red} strokeWidth="2.5" strokeLinecap="round" />
                  <line x1={pad.l} x2={pad.l + cW} y1={ry(payG)} y2={ry(payG)} stroke={T.blue} strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 6" />
                </g>
                {passYr != null && passYr !== idx && marker(passYr, `Rent passes the payment · Yr ${passYr}`, T.red, RH)}
                <g style={{ opacity: drawn || picked != null ? 1 : 0, transition: "opacity 0.4s ease" }} pointerEvents="none">
                  <line x1={x(idx)} x2={x(idx)} y1={pad.t - 6} y2={ry(0)} stroke={T.textTertiary} strokeWidth="1" strokeDasharray="2 3" opacity="0.6" />
                  <circle cx={x(idx)} cy={ry(payG)} r="4.5" fill={T.blue} stroke={T.card} strokeWidth="2" />
                  <circle cx={x(idx)} cy={rPts[idx][1]} r="5" fill={T.red} stroke={T.card} strokeWidth="2" />
                </g>
                <rect x={0} y={0} width={W} height={RH} fill="transparent" {...surface} />
              </svg>
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 12, paddingTop: 12, borderTop: `1px solid ${T.separator}` }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, color: T.textSecondary }}>Rent paid over {last} years</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: T.red, letterSpacing: "-0.03em", fontFamily: FONT }}><Num value={show(totalRent)} ms={countMs} fmt={fmt} /></div>
              <div style={{ fontSize: 12, color: T.textTertiary }}>and nothing owned</div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, color: T.textSecondary }}>Home value in year {last}</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: T.green, letterSpacing: "-0.03em", fontFamily: FONT }}><Num value={show(rows[last].homeVal)} ms={countMs} fmt={fmt} /></div>
              <div style={{ fontSize: 12, color: T.textTertiary }}>at this Blueprint's appreciation rate</div>
            </div>
          </div>
          <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 10, lineHeight: 1.5 }}>
            The payment is today's PITI + HOA, held flat in this estimate. Principal and interest are fixed on a fixed-rate loan; taxes and insurance can rise.
          </div>
        </Card>
      </Sec>
    </div>
  );
}
