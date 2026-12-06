import { FONT } from "../lib/fonts.js";
import React from "react";
import RentVsBuyCharts, { RentBuyBars } from "../components/RentVsBuyCharts.jsx";
import { devCheckProps } from "../lib/devPropCheck.js";


export default function RentVsBuyContent(props) {
  // Dev-only guard for curated-props drift (see src/lib/devPropCheck.js).
  if (import.meta.env.DEV) devCheckProps("RentVsBuyContent", props, ["T", "isDesktop", "calc", "fmt", "rbCalc", "rbCurrentRent", "setRbCurrentRent", "rbRentGrowth", "setRbRentGrowth", "rbInvestReturn", "setRbInvestReturn", "Hero", "Card", "Sec", "Inp", "Note", "MRow", "GuidedNextButton"]);
  const {
  T, isDesktop, calc, fmt, rbCalc,
  rbCurrentRent, setRbCurrentRent,
  rbRentGrowth, setRbRentGrowth,
  rbInvestReturn, setRbInvestReturn,
  Hero, Card, Sec, Inp, Note, MRow,
  GuidedNextButton,
} = props;

  return (<>
 <div style={isDesktop ? { display: "flex", gap: 24, marginTop: 20, alignItems: "flex-start" } : {}}>
 {/* LEFT: Hero + Summary (sticky) */}
 <div style={isDesktop ? { position: "sticky", top: 90, width: "50%", flexShrink: 0, maxHeight: "calc(100vh - 110px)", overflowY: "auto" } : {}}>
 <div style={isDesktop ? { marginBottom: 16 } : { marginTop: 20, marginBottom: 16 }}>
  <Hero value={rbCalc.breakEvenYear ? `Year ${rbCalc.breakEvenYear}` : "—"} label="Break-even Point" color={T.green} sub="When buying beats renting" />
 </div>
 <Sec title="Your Renting Costs">
  <Card>
   <Inp label="Current Monthly Rent" value={rbCurrentRent} onChange={setRbCurrentRent} />
   <Inp label="Annual Rent Increase" value={rbRentGrowth} onChange={setRbRentGrowth} prefix="" suffix="%" />
   <Inp label="Investment Return (if renting)" value={rbInvestReturn} onChange={setRbInvestReturn} prefix="" suffix="%" max={100} />
   <Note label="Renting · opportunity cost">If you rent, your down payment + closing costs ({fmt(calc.cashToClose)}) could be invested at {rbInvestReturn}% instead.</Note>
  </Card>
 </Sec>
 <Sec title="Monthly Cost Comparison">
  <Card>
   <RentBuyBars T={T} fmt={fmt} rent={Number(rbCurrentRent) || 0} payment={calc.housingPayment} />
  </Card>
 </Sec>
 <Sec title="But Buying Builds Wealth">
  <Card>
   {/* Reads the shared ladder (calc.netPostSaleExpense) rather than
       re-deriving it — this used to inline the four-term expression and drift
       from the same number shown in Payment Breakdown and Tax Savings. */}
   {calc.ladderRentCredit > 0 && <MRow label="Monthly Rental Income" value={fmt(calc.ladderRentCredit)} />}
   <MRow label="Monthly Tax Savings (Yr 1)" value={fmt(calc.ladderTaxSavings)} />
   <MRow label="Monthly Principal Paydown" value={fmt(calc.monthlyPrinReduction)} />
   <MRow label="Monthly Appreciation" value={fmt(calc.monthlyAppreciation)} />
   <div style={{ borderTop: `1px solid ${T.separator}`, marginTop: 8, paddingTop: 8 }}>
    <MRow label="True Net Cost of Buying" value={fmt(calc.netPostSaleExpense)} bold />
    <MRow label="True Net Cost of Renting" value={fmt(rbCurrentRent)} bold />
   </div>
   {calc.netPostSaleExpense < rbCurrentRent && (
    <Note label="Buying · ahead" color={T.green}>When you factor in tax savings, equity, and appreciation, buying is actually <strong>cheaper</strong> than renting!</Note>
   )}
  </Card>
 </Sec>
 </div>{/* end rentvbuy left column */}
 {/* RIGHT: Tables & details (scrollable) */}
 <div style={isDesktop ? { flex: "1 1 0", minWidth: 0, overflow: "hidden" } : {}}>
 <RentVsBuyCharts T={T} fmt={fmt} rbCalc={rbCalc} payment={calc.housingPayment} Card={Card} Sec={Sec} />
 <Sec title="Year by Year">
  <Card>
   <div style={{ overflowX: "auto" }}>
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
     <thead>
      <tr style={{ borderBottom: `2px solid ${T.separator}` }}>
       {["Year","Rent/mo","Home Value","Equity","Renter $","Advantage"].map(h => (
        <th key={h} style={{ padding: "6px 4px", textAlign: "right", color: T.textTertiary, fontWeight: 600, fontSize: 11 }}>{h}</th>
       ))}
      </tr>
     </thead>
     <tbody>
      {rbCalc.data.filter(d => [1,2,3,5,7,10,15,20,25,30].includes(d.yr)).map(d => {
       const adv = d.buyerNet - d.renterNet;
       return (
       <tr key={d.yr} style={{ borderBottom: `1px solid ${T.separator}`, background: d.yr === rbCalc.breakEvenYear ? "rgba(52,199,89,0.1)" : "transparent" }}>
        <td style={{ padding: "6px 4px", fontWeight: d.yr === rbCalc.breakEvenYear ? 700 : 400 }}>{d.yr}{d.yr === rbCalc.breakEvenYear ? " →" : ""}</td>
        <td style={{ padding: "6px 4px", textAlign: "right" }}>{fmt(d.rentMo)}</td>
        <td style={{ padding: "6px 4px", textAlign: "right" }}>{fmt(d.homeVal, true)}</td>
        <td style={{ padding: "6px 4px", textAlign: "right", color: T.green }}>{fmt(d.equity, true)}</td>
        <td style={{ padding: "6px 4px", textAlign: "right" }}>{fmt(d.renterWealth, true)}</td>
        <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 600, color: adv >= 0 ? T.green : T.red }}>{adv >= 0 ? "+" : ""}{fmt(adv, true)}</td>
       </tr>
      );})}
     </tbody>
    </table>
   </div>
  </Card>
 </Sec>
 <Card style={{ background: T.pillBg, marginTop: 8 }}>
  <div style={{ fontSize: 12, color: T.textTertiary, lineHeight: 1.6, textAlign: "center" }}>
   Rent vs Buy analysis available for First-Time Homebuyers. Adjust assumptions above. Tax savings use your data from the Tax Savings tab.
  </div>
 </Card>
 </div>{/* end rentvbuy right column */}
 </div>{/* end rentvbuy desktop flex wrapper */}
 <GuidedNextButton />
</>);
}
