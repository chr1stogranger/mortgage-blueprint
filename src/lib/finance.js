// src/lib/finance.js
//
// THE FINANCIAL ENGINE — every money formula in Blueprint lives here.
// (CIO audit M-1: formulas were inlined across the 6,800-line monolith;
// this module makes them pure, importable, and unit-testable.)
//
// RULES FOR THIS FILE:
//   - No React. No JSX. No component imports. Pure functions + data tables only.
//   - Every function is deterministic: same inputs → same outputs
//     (the two date-based helpers take dates as inputs).
//   - Tested by src/lib/finance.test.js — run `npm test` after ANY change here.
//   - JSDoc types on everything (the "minimal path to type-checking the
//     calculation layer" from the audit, M-2).

import { bizOf, bizEntered } from "./bizIncome.js";
import { STATE_HOME, stateHomeSide, minnesotaCut } from "./stateHome.js";

// ─────────────────────────────────────────────────────────────────────────────
// DATA TABLES
// ─────────────────────────────────────────────────────────────────────────────

/** VA funding fee rate by usage tier and down-payment band (0% / 5% / 10%+). */
export const VA_FUNDING_FEES = {
 "First Use": { 0: 0.0215, 5: 0.015, 10: 0.0125 },
 "Subsequent": { 0: 0.033, 5: 0.015, 10: 0.0125 },
 "Disabled": { 0: 0, 5: 0, 10: 0 },
};

/** 2026 federal tax brackets by filing status. */
export const FED_BRACKETS = {
 Single: [{min:0,max:12400,rate:0.10},{min:12401,max:50400,rate:0.12},{min:50401,max:105700,rate:0.22},{min:105701,max:201775,rate:0.24},{min:201776,max:256225,rate:0.32},{min:256226,max:640600,rate:0.35},{min:640601,max:Infinity,rate:0.37}],
 MFJ: [{min:0,max:24800,rate:0.10},{min:24801,max:100800,rate:0.12},{min:100801,max:211400,rate:0.22},{min:211401,max:403550,rate:0.24},{min:403551,max:512450,rate:0.32},{min:512451,max:768700,rate:0.35},{min:768701,max:Infinity,rate:0.37}],
 MFS: [{min:0,max:12400,rate:0.10},{min:12401,max:50400,rate:0.12},{min:50401,max:105700,rate:0.22},{min:105701,max:201775,rate:0.24},{min:201776,max:256225,rate:0.32},{min:256226,max:384350,rate:0.35},{min:384351,max:Infinity,rate:0.37}],
 HOH: [{min:0,max:17700,rate:0.10},{min:17701,max:67450,rate:0.12},{min:67451,max:105700,rate:0.22},{min:105701,max:201775,rate:0.24},{min:201776,max:256200,rate:0.32},{min:256201,max:640600,rate:0.35},{min:640601,max:Infinity,rate:0.37}],
};

/** 2026 federal standard deduction by filing status. */
export const FED_STD_DEDUCTION = { Single: 16100, MFJ: 32200, MFS: 16100, HOH: 24150 };

/** 2027 federal brackets and standard deduction: IRS Rev. Proc. 2026-35, sections 4.01 (tables 1 to 4) and 4.15, read 2026-12-30. */
const fedRows = (tops) => [0.10, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37].map((rate, i) => ({ min: i ? tops[i - 1] + 1 : 0, max: tops[i] ?? Infinity, rate }));
export const FED_TAX_TABLES = {
 2026: { source: "IRS Rev. Proc. 2025-32", brackets: FED_BRACKETS, std: FED_STD_DEDUCTION },
 2027: {
  source: "IRS Rev. Proc. 2026-35",
  brackets: {
   Single: fedRows([12800, 52025, 109125, 208325, 264550, 661375]),
   MFJ: fedRows([25600, 104050, 218250, 416650, 529100, 793650]),
   MFS: fedRows([12800, 52025, 109125, 208325, 264550, 396825]),
   HOH: fedRows([18250, 69650, 109100, 208300, 264550, 661350]),
  },
  std: { Single: 16600, MFJ: 33200, MFS: 16600, HOH: 24925 },
 },
};
const FIRST_FED_YEAR = 2026, LATEST_FED_YEAR = 2027;

/** The published federal table for a tax year; a year past the last one published uses the latest. */
export function fedTaxTable(taxYear) {
 const y = Math.max(FIRST_FED_YEAR, Math.min(LATEST_FED_YEAR, Math.floor(Number(taxYear)) || LATEST_FED_YEAR));
 return { year: y, ...FED_TAX_TABLES[y] };
}

/**
 * The federal SALT cap for a tax year, 26 USC 164(b)(6) and (7) as amended by
 * P.L. 119-21 (statute read 2026-12-30). 2026: $40,400, less 30% of income over
 * $505,000, never under $10,000. Both the cap and the income line then rise 1%
 * a year (2027: $40,804 and $510,050) through 2029. From 2030 the cap is a flat
 * $10,000 at every income. Married filing separately uses half of each.
 * Nothing to refresh each January unless Congress changes the law.
 * @returns {{ base: number, phaseStart: number|null, floor: number }}
 */
export function saltLimits(taxYear, married) {
 const half = married === "MFS" ? 0.5 : 1;
 const y = Math.max(FIRST_FED_YEAR, Math.floor(Number(taxYear)) || LATEST_FED_YEAR);
 const floor = 10000 * half;
 if (y >= 2030) return { base: floor, phaseStart: null, floor };
 const grown = (n) => Math.round(n * Math.pow(1.01, y - 2026) * half);
 return { base: grown(40400), phaseStart: grown(505000), floor };
}

/** Build bracket array from [max, rate] pairs (mins derived from prior max). */
const B = (pairs) => pairs.map(([max, rate]) => ({ min: 0, max, rate })).reduce((acc, b, i) => { if (i > 0) acc[i].min = acc[i - 1].max + 1; return acc; }, pairs.map(([max, rate]) => ({ min: 0, max, rate })));

/**
 * 2026 state income tax, every state and DC, read 2026-12-31 from each state's
 * own schedules, forms or statutes and checked against the Tax Foundation's
 * 2026 table. State tax only (no city or county tax, credits or exemptions).
 * s / m / h / p = single, joint, head of household, married separate; h and p
 * only where the state prints a different table. Refresh each January.
 */
export const STATE_TAX = {
 // The deduction is the one at $35,500 of income and up; below that it is higher. Not modeled: the deduction for federal income tax paid, so this reads high.
 "Alabama": { type:"progressive", year:2026, std:{s:2500,m:5000,h:2500},
  s:B([[500,0.02],[3000,0.04],[Infinity,0.05]]),
  m:B([[1000,0.02],[6000,0.04],[Infinity,0.05]]) },
 "Alaska": { type:"none" },
 // ltGainSubtraction: A.R.S. §43-1022(22), 25% of a net long-term gain on an asset acquired after 2011.
 "Arizona": { type:"flat", year:2026, rate:0.025, std:{s:16100,m:32200,h:24150}, ltGainSubtraction:{ share:0.25, acquiredAfter:2011 } },
 // Top rate cut to 3.7% in May 2026, back to January 1. Not modeled: the second table over $94,700 of taxable income (about $290 a year more).
 "Arkansas": { type:"progressive", year:2026, std:{s:2470,m:4940,h:2470},
  s:B([[5599,0],[11199,0.02],[15999,0.03],[26399,0.034],[Infinity,0.037]]),
  m:B([[5599,0],[11199,0.02],[15999,0.03],[26399,0.034],[Infinity,0.037]]) },
 // FTB 2026 Schedules X, Y and Z and Tax News October 2026 (up 3.4%). What a home does to a state's return is STATE_HOME in lib/stateHome.js. Not modeled: the 1% Behavioral Health Services Tax on taxable income over $1M.
 "California": { type:"progressive", year:2026, std:{s:5900,m:11800,h:11800},
  s:B([[11456,0.01],[27157,0.02],[42861,0.04],[59498,0.06],[75197,0.08],[384109,0.093],[460927,0.103],[768213,0.113],[Infinity,0.123]]),
  m:B([[22912,0.01],[54314,0.02],[85722,0.04],[118996,0.06],[150394,0.08],[768218,0.093],[921854,0.103],[1536426,0.113],[Infinity,0.123]]),
  h:B([[22927,0.01],[54316,0.02],[70018,0.04],[86654,0.06],[102356,0.08],[522385,0.093],[626864,0.103],[1044771,0.113],[Infinity,0.123]]) },
 // Taxes federal taxable income, so the deduction is the federal one. dedAddback: over $300,000 of income, deductions above $1,000 / $2,000 are added back from 2026. Amendment 87 sets graduated rates (3.7% to 8.4%) from 2027 but is in court: check it before moving Colorado to 2027.
 "Colorado": { type:"flat", year:2026, rate:0.044, std:{s:16100,m:32200,h:24150}, dedAddback:{ over:300000, s:1000, m:2000 } },
 // Not modeled: the 2% rate phase-out and the high-income recapture.
 "Connecticut": { type:"progressive", year:2026, std:{s:0,m:0,h:0},
  s:B([[10000,0.02],[50000,0.045],[100000,0.055],[200000,0.06],[250000,0.065],[500000,0.069],[Infinity,0.0699]]),
  m:B([[20000,0.02],[100000,0.045],[200000,0.055],[400000,0.06],[500000,0.065],[1000000,0.069],[Infinity,0.0699]]),
  h:B([[16000,0.02],[80000,0.045],[160000,0.055],[320000,0.06],[400000,0.065],[800000,0.069],[Infinity,0.0699]]) },
 "Delaware": { type:"progressive", year:2026, std:{s:3250,m:6500,h:3250},
  s:B([[2000,0],[5000,0.022],[10000,0.039],[20000,0.048],[25000,0.052],[60000,0.0555],[Infinity,0.066]]),
  m:B([[2000,0],[5000,0.022],[10000,0.039],[20000,0.048],[25000,0.052],[60000,0.0555],[Infinity,0.066]]) },
 "Florida": { type:"none" },
 // HB 463, signed May 2026, back to January 1. A further cut for 2027 depends on a revenue test.
 "Georgia": { type:"flat", year:2026, rate:0.0499, std:{s:15000,m:30000,h:15000} },
 // Act 46 (SLH 2024); the 2026 N-11 confirms the $12,000 head of household deduction and the ltGainCap floors (HRS §235-51(f) worksheet). Not modeled: the $1,144 personal exemption. Act 24 changes the brackets for 2027 (top rate 13%).
 "Hawaii": { type:"progressive", year:2026, std:{s:8000,m:16000,h:12000},
  ltGainCap:{ rate:0.0725, floor:{s:48000,m:96000,h:72000} },
  s:B([[9600,0.014],[14400,0.032],[19200,0.055],[24000,0.064],[36000,0.068],[48000,0.072],[125000,0.076],[175000,0.079],[225000,0.0825],[275000,0.09],[325000,0.1],[Infinity,0.11]]),
  m:B([[19200,0.014],[28800,0.032],[38400,0.055],[48000,0.064],[72000,0.068],[96000,0.072],[250000,0.076],[350000,0.079],[450000,0.0825],[550000,0.09],[650000,0.1],[Infinity,0.11]]),
  h:B([[14400,0.014],[21600,0.032],[28800,0.055],[36000,0.064],[54000,0.068],[72000,0.072],[187500,0.076],[262500,0.079],[337500,0.0825],[412500,0.09],[487500,0.1],[Infinity,0.11]]) },
 // Rate and deduction are 2026. The 0% bracket is still the 2025 amount: Idaho had not posted 2026 on 2026-12-31.
 "Idaho": { type:"progressive", year:2026, std:{s:16100,m:32200,h:24150},
  s:B([[4811,0],[Infinity,0.053]]),
  m:B([[9622,0],[Infinity,0.053]]),
  h:B([[9622,0],[Infinity,0.053]]) },
 "Illinois": { type:"flat", year:2026, rate:0.0495 },
 // 2.90% from 2027. County tax is on top.
 "Indiana": { type:"flat", year:2026, rate:0.0295 },
 "Iowa": { type:"flat", year:2026, rate:0.038, std:{s:16100,m:32200,h:24150} },
 "Kansas": { type:"progressive", year:2026, std:{s:3605,m:8240,h:6180},
  s:B([[23000,0.052],[Infinity,0.0558]]),
  m:B([[46000,0.052],[Infinity,0.0558]]) },
 // One $3,360 deduction on a joint return, not confirmed against the Form 740 instructions.
 "Kentucky": { type:"flat", year:2026, rate:0.035, std:{s:3360,m:3360,h:3360} },
 // The deduction is the revenue department's own estimate for 2026.
 "Louisiana": { type:"flat", year:2026, rate:0.03, std:{s:12875,m:25750,h:25750} },
 // Bracket tops are from a trade report of the state schedule (maine.gov blocked the lookup). The top step is the 2% surcharge enacted in 2026, back to January 1.
 "Maine": { type:"progressive", year:2026, std:{s:15700,m:31400,h:23550}, stdPhase:{s:[102250,177250],m:[204550,354550],h:[153400,265900]},
  s:B([[27400,0.058],[64850,0.0675],[1000000,0.0715],[Infinity,0.0915]]),
  m:B([[54850,0.058],[129750,0.0675],[1500000,0.0715],[Infinity,0.0915]]),
  h:B([[41100,0.058],[97300,0.0675],[1500000,0.0715],[Infinity,0.0915]]) },
 // State tax only: county tax is on top.
 "Maryland": { type:"progressive", year:2026, std:{s:3400,m:6850,h:6850},
  s:B([[1000,0.02],[2000,0.03],[3000,0.04],[100000,0.0475],[125000,0.05],[150000,0.0525],[250000,0.055],[500000,0.0575],[1000000,0.0625],[Infinity,0.065]]),
  m:B([[1000,0.02],[2000,0.03],[3000,0.04],[150000,0.0475],[175000,0.05],[225000,0.0525],[300000,0.055],[600000,0.0575],[1200000,0.0625],[Infinity,0.065]]),
  h:B([[1000,0.02],[2000,0.03],[3000,0.04],[150000,0.0475],[175000,0.05],[225000,0.0525],[300000,0.055],[600000,0.0575],[1200000,0.0625],[Infinity,0.065]]) },
 // The surtax line is indexed.
 "Massachusetts": { type:"flat", year:2026, rate:0.05, surtax:{ threshold:1107750, rate:0.04 } },
 "Michigan": { type:"flat", year:2026, rate:0.0425 },
 "Minnesota": { type:"progressive", year:2026, std:{s:15300,m:30600,h:23000}, stdCut:true,
  s:B([[33310,0.0535],[109430,0.068],[203150,0.0785],[Infinity,0.0985]]),
  m:B([[48700,0.0535],[193480,0.068],[337930,0.0785],[Infinity,0.0985]]),
  h:B([[41010,0.0535],[164800,0.068],[270060,0.0785],[Infinity,0.0985]]),
  p:B([[24350,0.0535],[96740,0.068],[168965,0.0785],[Infinity,0.0985]]) },
 // 3.75% from 2027.
 "Mississippi": { type:"progressive", year:2026, std:{s:2300,m:4600,h:3400},
  s:B([[10000,0],[Infinity,0.04]]),
  m:B([[10000,0],[Infinity,0.04]]) },
 "Missouri": { type:"progressive", year:2026, std:{s:16100,m:32200,h:24150},
  s:B([[1348,0],[2696,0.02],[4044,0.025],[5392,0.03],[6740,0.035],[8088,0.04],[9436,0.045],[Infinity,0.047]]),
  m:B([[1348,0],[2696,0.02],[4044,0.025],[5392,0.03],[6740,0.035],[8088,0.04],[9436,0.045],[Infinity,0.047]]) },
 // Not modeled: its lower long-term gain rates (3.0% / 4.1%).
 "Montana": { type:"progressive", year:2026, std:{s:16100,m:32200,h:24150},
  s:B([[47500,0.047],[Infinity,0.0565]]),
  m:B([[95000,0.047],[Infinity,0.0565]]),
  h:B([[71250,0.047],[Infinity,0.0565]]) },
 "Nebraska": { type:"progressive", year:2026, std:{s:8850,m:17700,h:12950},
  s:B([[4130,0.0246],[24760,0.0351],[Infinity,0.0455]]),
  m:B([[8250,0.0246],[49530,0.0351],[Infinity,0.0455]]),
  h:B([[7700,0.0246],[39620,0.0351],[Infinity,0.0455]]) },
 "Nevada": { type:"none" },
 "New Hampshire": { type:"none" },
 "New Jersey": { type:"progressive", year:2026, std:{s:0,m:0,h:0},
  s:B([[20000,0.014],[35000,0.0175],[40000,0.035],[75000,0.05525],[500000,0.0637],[1000000,0.0897],[Infinity,0.1075]]),
  m:B([[20000,0.014],[50000,0.0175],[70000,0.0245],[80000,0.035],[150000,0.05525],[500000,0.0637],[1000000,0.0897],[Infinity,0.1075]]),
  h:B([[20000,0.014],[50000,0.0175],[70000,0.0245],[80000,0.035],[150000,0.05525],[500000,0.0637],[1000000,0.0897],[Infinity,0.1075]]) },
 "New Mexico": { type:"progressive", year:2026, std:{s:16100,m:32200,h:24150},
  s:B([[5500,0.015],[16500,0.032],[33500,0.043],[66500,0.047],[210000,0.049],[Infinity,0.059]]),
  m:B([[8000,0.015],[25000,0.032],[50000,0.043],[100000,0.047],[315000,0.049],[Infinity,0.059]]),
  h:B([[8000,0.015],[25000,0.032],[50000,0.043],[100000,0.047],[315000,0.049],[Infinity,0.059]]),
  p:B([[4000,0.015],[12500,0.032],[25000,0.043],[50000,0.047],[157500,0.049],[Infinity,0.059]]) },
 // State tax only. Not modeled: the recapture above $107,650.
 "New York": { type:"progressive", year:2026, std:{s:8000,m:16050,h:11200},
  s:B([[8500,0.039],[11700,0.044],[13900,0.0515],[80650,0.054],[215400,0.059],[1077550,0.0685],[5000000,0.0965],[25000000,0.103],[Infinity,0.109]]),
  m:B([[17150,0.039],[23600,0.044],[27900,0.0515],[161550,0.054],[323200,0.059],[2155350,0.0685],[5000000,0.0965],[25000000,0.103],[Infinity,0.109]]),
  h:B([[12800,0.039],[17650,0.044],[20900,0.0515],[107650,0.054],[269300,0.059],[1616450,0.0685],[5000000,0.0965],[25000000,0.103],[Infinity,0.109]]) },
 // 3.49% from 2027.
 "North Carolina": { type:"flat", year:2026, rate:0.0399, std:{s:12750,m:25500,h:19125} },
 "North Dakota": { type:"progressive", year:2026, std:{s:16100,m:32200,h:24150},
  s:B([[49575,0],[250400,0.0195],[Infinity,0.025]]),
  m:B([[82800,0],[304850,0.0195],[Infinity,0.025]]),
  h:B([[66400,0],[277600,0.0195],[Infinity,0.025]]),
  p:B([[41400,0],[152425,0.0195],[Infinity,0.025]]) },
 // Not modeled: the flat $332 added once income passes $26,050.
 "Ohio": { type:"progressive", year:2026, std:{s:0,m:0,h:0},
  s:B([[26050,0],[Infinity,0.0275]]),
  m:B([[26050,0],[Infinity,0.0275]]) },
 "Oklahoma": { type:"progressive", year:2026, std:{s:6350,m:12700,h:9350},
  s:B([[3750,0],[4900,0.025],[7200,0.035],[Infinity,0.045]]),
  m:B([[7500,0],[9800,0.025],[14400,0.035],[Infinity,0.045]]),
  h:B([[7500,0],[9800,0.025],[14400,0.035],[Infinity,0.045]]) },
 "Oregon": { type:"progressive", year:2026, std:{s:2910,m:5820,h:4685},
  s:B([[4550,0.0475],[11400,0.0675],[125000,0.0875],[Infinity,0.099]]),
  m:B([[9100,0.0475],[22800,0.0675],[250000,0.0875],[Infinity,0.099]]),
  h:B([[9100,0.0475],[22800,0.0675],[250000,0.0875],[Infinity,0.099]]) },
 "Pennsylvania": { type:"flat", year:2026, rate:0.0307 },
 // A surtax over $1M starts in 2027.
 "Rhode Island": { type:"progressive", year:2026, std:{s:11200,m:22400,h:16800},
  s:B([[82050,0.0375],[186450,0.0475],[Infinity,0.0599]]),
  m:B([[82050,0.0375],[186450,0.0475],[Infinity,0.0599]]) },
 // A 2026 law, back to January 1, ended itemized deductions: a home saves no state tax. The deduction runs down with income.
 "South Carolina": { type:"progressive", year:2026, std:{s:15000,m:30000,h:22500},
  stdPhase:{ s:[40000,95000], m:[80000,190000], h:[60000,142500] },
  s:B([[30000,0.0199],[Infinity,0.0521]]),
  m:B([[30000,0.0199],[Infinity,0.0521]]) },
 "South Dakota": { type:"none" },
 "Tennessee": { type:"none" },
 "Texas": { type:"none" },
 // Not modeled: the taxpayer credit that stands in for a standard deduction.
 "Utah": { type:"flat", year:2026, rate:0.0445 },
 // The state calls its 2026 schedule preliminary.
 "Vermont": { type:"progressive", year:2026, std:{s:7850,m:15700,h:11800},
  s:B([[50750,0.0335],[122850,0.066],[256300,0.076],[Infinity,0.0875]]),
  m:B([[84700,0.0335],[204750,0.066],[312050,0.076],[Infinity,0.0875]]),
  h:B([[68000,0.0335],[175500,0.066],[284150,0.076],[Infinity,0.0875]]),
  p:B([[42350,0.0335],[102375,0.066],[156025,0.076],[Infinity,0.0875]]) },
 // $9,200 / $18,400 deduction from 2027.
 "Virginia": { type:"progressive", year:2026, std:{s:8750,m:17500,h:8750},
  s:B([[3000,0.02],[5000,0.03],[17000,0.05],[Infinity,0.0575]]),
  m:B([[3000,0.02],[5000,0.03],[17000,0.05],[Infinity,0.0575]]) },
 "Washington": { type:"none" },
 "West Virginia": { type:"progressive", year:2026, std:{s:0,m:0,h:0},
  s:B([[10000,0.0211],[25000,0.0281],[40000,0.0316],[60000,0.0422],[Infinity,0.0458]]),
  m:B([[10000,0.0211],[25000,0.0281],[40000,0.0316],[60000,0.0422],[Infinity,0.0458]]),
  p:B([[5000,0.0211],[12500,0.0281],[20000,0.0316],[30000,0.0422],[Infinity,0.0458]]) },
 // The deduction runs down with income. Married separate has its own; the single one stands in.
 "Wisconsin": { type:"progressive", year:2026, std:{s:13960,m:25840,h:18030},
  stdPhase:{ s:[20119,136453], m:[29039,159690], h:[20119,100199] },
  s:B([[15110,0.035],[51950,0.044],[332720,0.053],[Infinity,0.0765]]),
  m:B([[20150,0.035],[69260,0.044],[443630,0.053],[Infinity,0.0765]]),
  p:B([[10080,0.035],[34630,0.044],[221820,0.053],[Infinity,0.0765]]) },
 "Wyoming": { type:"none" },
 "District of Columbia": { type:"progressive", year:2026, std:{s:15000,m:30000,h:22500},
  s:B([[10000,0.04],[40000,0.06],[60000,0.065],[250000,0.085],[500000,0.0925],[1000000,0.0975],[Infinity,0.1075]]),
  m:B([[10000,0.04],[40000,0.06],[60000,0.065],[250000,0.085],[500000,0.0925],[1000000,0.0975],[Infinity,0.1075]]) },
};

/** Sorted state names for pickers. */
export const STATE_NAMES = Object.keys(STATE_TAX).sort();

/** The bracket table a filing status uses: `p` (married separate) and `h` only where the state prints its own. */
export function stateBrackets(st, married) {
 return (married === "HOH" && st?.h) || (married === "MFS" && st?.p) || st?.[married === "MFJ" ? "m" : "s"] || [];
}

/** Above a state's add-back line only a small deduction counts, itemized or not (Colorado). */
const afterAddback = (st, married, income, deduction) => (st?.dedAddback && income > st.dedAddback.over
 ? Math.min(deduction, married === "MFJ" ? st.dedAddback.m : st.dedAddback.s) : deduction);

/**
 * The state standard deduction at an income. `stdPhase` runs it down in a
 * straight line from the first figure to $0 at the second; a head of household
 * never gets less than a single filer. `stdCut` is Minnesota's income limit.
 */
export function stateStdDeduction(st, married, income) {
 if (!st?.std) return 0;
 const at = (key) => {
  const full = st.std[key] || 0, ph = st.stdPhase?.[key];
  return ph ? full * Math.max(0, Math.min(1, (ph[1] - (income || 0)) / (ph[1] - ph[0]))) : full;
 };
 let std = married === "MFJ" ? at("m") : married === "HOH" ? Math.max(at("h"), at("s")) : at("s");
 if (st.stdCut) std -= minnesotaCut(std, income || 0, married);
 return afterAddback(st, married, income, std);
}

/** State income tax on taxable income, flat or by bracket. */
export function stateIncomeTaxOn(st, married, taxable) {
 const t = Math.max(0, taxable || 0);
 if (st?.type === "flat") return t * (st.rate || 0) + (st.surtax && t > st.surtax.threshold ? (t - st.surtax.threshold) * st.surtax.rate : 0);
 return st?.type === "progressive" ? progressiveTax(t, stateBrackets(st, married)) : 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// CORE LOAN MATH
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Standard amortizing P&I payment: M = P·r(1+r)^n / ((1+r)^n − 1).
 * 0%-rate and 0-term guarded (falls back to straight-line principal).
 * @param {number} loanAmt   total loan amount ($)
 * @param {number} annualRate annual interest rate in percent (e.g. 6.5)
 * @param {number} termYears  loan term in years (e.g. 30)
 * @returns {number} monthly principal + interest payment ($)
 */
export function calcPI(loanAmt, annualRate, termYears) {
 if (!loanAmt || loanAmt <= 0) return 0;
 const mr = (annualRate / 100) / 12;
 const np = termYears * 12;
 if (mr <= 0 || np <= 0) return loanAmt / (np || 1);
 return (loanAmt * mr * Math.pow(1 + mr, np)) / (Math.pow(1 + mr, np) - 1);
}

/**
 * Remaining balance after N payments — monthly-rate form.
 * @param {number} loanAmt    total loan amount ($)
 * @param {number} mr         monthly interest rate as a fraction (annual%/100/12)
 * @param {number} np         total number of payments
 * @param {number} paidMonths payments already made
 * @returns {number} remaining principal balance ($)
 */
export function balanceAfter(loanAmt, mr, np, paidMonths) {
 if (mr <= 0 || np <= 0) return Math.max(0, loanAmt * (1 - paidMonths / np));
 return loanAmt * (Math.pow(1 + mr, np) - Math.pow(1 + mr, paidMonths)) / (Math.pow(1 + mr, np) - 1);
}

/**
 * Remaining balance after N payments on a standard amortizing loan.
 * @param {number} loanAmt    total loan amount ($)
 * @param {number} annualRate annual interest rate in percent
 * @param {number} termYears  loan term in years
 * @param {number} paidMonths payments already made
 * @returns {number} remaining principal balance ($)
 */
export function calcBalance(loanAmt, annualRate, termYears, paidMonths) {
 const mr = (annualRate / 100) / 12;
 const np = termYears * 12;
 return balanceAfter(loanAmt, mr, np, paidMonths);
}

/**
 * Temporary rate buydown (1-0, 1-1, 2-1, 3-2-1) — rate is reduced in the early
 * years, funded by an escrow subsidy (usually a seller/lender credit).
 * Borrower still qualifies at the NOTE rate; this only changes early cash
 * flow. Reduced rates clamp at 0% (e.g. a 2.5% note with a 3-2-1).
 * @param {number} loanAmt   total loan amount ($)
 * @param {number} noteRate  note rate in percent (e.g. 6.5)
 * @param {number} termYears loan term in years (e.g. 30)
 * @param {"1-0"|"1-1"|"2-1"|"3-2-1"} type buydown structure
 * @returns {{ notePI: number,
 *             years: { year: number, rate: number, pi: number,
 *                      monthlySavings: number, annualSavings: number }[],
 *             totalCost: number }} note-rate P&I, per-year buydown rows, and
 *             the total subsidy cost (sum of each year's payment savings)
 */
export function calcTempBuydown(loanAmt, noteRate, termYears, type) {
 // type: "1-0" | "1-1" | "2-1" | "3-2-1". 1-1 = 1% off for BOTH of the
 // first two years. An unknown type yields no buydown years rather than
 // throwing (a stale/garbled saved value must not crash the calc).
 const REDUCTIONS = { "1-0": [1], "1-1": [1, 1], "2-1": [2, 1], "3-2-1": [3, 2, 1] };
 const notePI = calcPI(loanAmt, noteRate, termYears);
 const years = (REDUCTIONS[type] || []).map((cut, i) => {
  const rate = Math.max(noteRate - cut, 0);
  const pi = calcPI(loanAmt, rate, termYears);
  return { year: i + 1, rate, pi, monthlySavings: notePI - pi, annualSavings: (notePI - pi) * 12 };
 });
 return { notePI, years, totalCost: years.reduce((s, y) => s + y.annualSavings, 0) };
}

/**
 * APR — effective annual rate including financed fees, via Newton's method.
 * @param {number} loanAmt total loan ($), {number} annualRate %, {number} termYears,
 * @param {number} totalFees finance charges included in APR ($)
 * @returns {number} APR in percent
 */
export function calcAPR(loanAmt, annualRate, termYears, totalFees) {
 if (!loanAmt || loanAmt <= 0 || !annualRate || annualRate <= 0) return 0;
 const monthlyPmt = calcPI(loanAmt, annualRate, termYears);
 const np = termYears * 12;
 const netProceeds = loanAmt - totalFees; // what borrower actually receives
 if (netProceeds <= 0) return annualRate;
 // Newton's method to find monthly rate where PV of payments = netProceeds
 let r = annualRate / 100 / 12; // initial guess
 for (let i = 0; i < 100; i++) {
  const pvFactor = (1 - Math.pow(1 + r, -np)) / r;
  const pv = monthlyPmt * pvFactor;
  const pvPrime = monthlyPmt * ((-np * Math.pow(1 + r, -np - 1) * r - (1 - Math.pow(1 + r, -np))) / (r * r));
  const diff = pv - netProceeds;
  if (Math.abs(diff) < 0.01) break;
  r = r - diff / pvPrime;
  if (r <= 0) { r = annualRate / 100 / 12; break; }
 }
 return r * 12 * 100; // convert monthly rate back to annual percentage
}

/**
 * Loan-to-value ratio. Returns 0 (not NaN) when value is 0/unknown.
 * @param {number} loanAmt base loan ($)
 * @param {number} propertyValue sales price or appraised value ($)
 * @returns {number} LTV as a fraction (0.85 = 85%)
 */
export function computeLTV(loanAmt, propertyValue) {
 return propertyValue > 0 ? loanAmt / propertyValue : 0;
}

/**
 * Back-end DTI. Returns null (not 0 / NaN) when income is unknown, so the UI
 * can show "—" instead of a misleading 0%.
 * NOTE: result is a FRACTION (0.43 = 43%) — multiply by 100 for display.
 * @param {number} totalMonthlyPayment housing + all debts ($/mo)
 * @param {number} monthlyIncome qualifying gross income ($/mo)
 * @returns {number|null} DTI fraction, or null when income ≤ 0
 */
export function computeDTI(totalMonthlyPayment, monthlyIncome) {
 return monthlyIncome > 0 ? totalMonthlyPayment / monthlyIncome : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// MORTGAGE INSURANCE & GOVERNMENT FEES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * PMI rate lookup — Radian-based matrix by LTV and FICO (>20yr, Purchase/
 * Rate-Term, Non-Refundable). Annual rate as a fraction of loan amount
 * (monthly premium = rate × loanAmt / 12). Source: Radian PMI Rate Card
 * (Nov 2021 effective), Primary Res, Fixed, >20yr term.
 * @param {number} ltv LTV as a fraction (0.95 = 95%)
 * @param {number} fico middle credit score (defaults 700 when falsy)
 * @returns {number} annual PMI rate as a fraction (0.0038 = 0.38%)
 */
export function getPMIRate(ltv, fico) {
 const matrix = {
  97: { 760: 0.0058, 740: 0.0070, 720: 0.0087, 700: 0.0099, 680: 0.0121, 660: 0.0154, 640: 0.0165, 620: 0.0186 },
  95: { 760: 0.0038, 740: 0.0048, 720: 0.0059, 700: 0.0068, 680: 0.0087, 660: 0.0111, 640: 0.0119, 620: 0.0138 },
  90: { 760: 0.0030, 740: 0.0039, 720: 0.0046, 700: 0.0056, 680: 0.0067, 660: 0.0087, 640: 0.0096, 620: 0.0111 },
  85: { 760: 0.0019, 740: 0.0020, 720: 0.0023, 700: 0.0025, 680: 0.0028, 660: 0.0038, 640: 0.0042, 620: 0.0044 },
 };
 const ltvPct = ltv * 100;
 const bucket = ltvPct > 95 ? 97 : ltvPct > 90 ? 95 : ltvPct > 85 ? 90 : 85;
 const rates = matrix[bucket];
 const score = fico || 700; // default to 700 if not provided
 const ficoBucket = score >= 760 ? 760 : score >= 740 ? 740 : score >= 720 ? 720 : score >= 700 ? 700 : score >= 680 ? 680 : score >= 660 ? 660 : score >= 640 ? 640 : 620;
 return rates[ficoBucket] || rates[700];
}

/**
 * The conventional PMI rate a purchase is charged: the loan officer's custom
 * rate when the lock is off, else the card's rate. Nothing at or under 80%
 * LTV, whatever was typed: PMI does not exist there.
 * @param {{ltv:number, autoRate:number, locked:boolean, override:number}} p
 *   ltv as a fraction, autoRate as a fraction, override in percent
 */
export function conventionalPmiRate({ ltv, autoRate, locked, override }) {
 if (!(ltv > 0.80)) return 0;
 return (!locked && override > 0) ? override / 100 : (autoRate || 0);
}

/**
 * FHA annual MIP rate — FHA's own schedule, NOT the Radian PMI matrix.
 * Source: FHA Mortgage Insurance table (eff. 3/1/2023). Keyed off the BASE
 * loan amount ($726,200 FHA base loan limit) and LTV bucket.
 *   Base > $726,200: LTV > 95% → 0.75% ; ≤ 95% → 0.70%
 *   Base ≤ $726,200: LTV > 95% → 0.55% ; ≤ 95% → 0.50%
 * @param {number} baseLoan base loan amount ($)
 * @param {number} ltv LTV as a fraction
 * Terms of 15 years or less have a schedule of their own (HUD ML 2023-05). Only
 * a refinance passes its term today; a purchase reads the 30-year rates.
 * @param {number} [termYears]
 * @returns {number} annual MIP rate as a fraction (0.0055 = 0.55%)
 */
export function getFHAMipRate(baseLoan, ltv, termYears = 30) {
 const ltvPct = ltv * 100;
 const overLimit = baseLoan > 726200;
 if (termYears > 0 && termYears <= 15) {
  if (overLimit) return ltvPct > 90 ? 0.0065 : ltvPct > 78 ? 0.0040 : 0.0015;
  return ltvPct > 90 ? 0.0040 : 0.0015;
 }
 if (overLimit) return ltvPct > 95 ? 0.0075 : 0.0070;
 return ltvPct > 95 ? 0.0055 : 0.0050;
}

/**
 * VA funding fee rate by usage tier and down-payment percent.
 * @param {"First Use"|"Subsequent"|"Disabled"} usage
 * @param {number} downPct down payment in PERCENT (10 = 10%)
 * @returns {number} fee rate as a fraction of base loan (0.0215 = 2.15%)
 */
export function vaFundingFeeRate(usage, downPct) {
 const tier = VA_FUNDING_FEES[usage] || { 0: 0 };
 return downPct >= 10 ? (tier[10] || 0) : downPct >= 5 ? (tier[5] || 0) : (tier[0] || 0);
}

// ─────────────────────────────────────────────────────────────────────────────
// INCOME & TAX
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert an income amount to monthly based on pay frequency.
 * @param {number} amount
 * @param {string} frequency Annual|Bi-Annual|Quarterly|Semi-Monthly|Bi-Weekly|Weekly|Hourly|Monthly
 * @returns {number} monthly amount
 */
export function toMonthly(amount, frequency) {
 const a = Number(amount) || 0;
 if (frequency === "Annual") return a / 12;
 if (frequency === "Bi-Annual") return (a * 2) / 12;          // 2 payments/yr
 if (frequency === "Quarterly") return (a * 4) / 12;          // 4 payments/yr
 if (frequency === "Semi-Monthly") return a * 2;              // 2 payments/mo (24/yr)
 if (frequency === "Bi-Weekly") return a * 26 / 12;           // 26 payments/yr
 if (frequency === "Weekly") return a * 52 / 12;
 if (frequency === "Hourly") return a * 2080 / 12;
 return a; // Monthly or unrecognized
}

/**
 * Declining income detection. Christo (2026-05-05): when income drops from
 * year-2 to year-1, Fannie/Freddie says you must use only the most recent
 * year's amount — averaging would inflate the qualifying figure on a
 * borrower whose income is shrinking.
 * @param {number|string} py1 prior year 1 annual amount (most recent full year)
 * @param {number|string} py2 prior year 2 annual amount
 * @returns {boolean} true when both years are entered and py2 > py1
 */
export function isDecliningIncome(py1, py2) {
 const p1 = Number(py1) || 0;
 const p2 = Number(py2) || 0;
 return p1 > 0 && p2 > 0 && p2 > p1;
}

/**
 * Compute all 4 variable-income averaging methods at once so the UI can
 * preview them side-by-side, and so the qualifying-income aggregation uses
 * the SAME math the Income tab displays (they were hand-mirrored copies and
 * drifted — same failure mode as the toMonthly dedup, audit M-1).
 *
 * py1 / py2 are full-year amounts, ytd is the dollars paid so far this year
 * and monthsElapsed the months those dollars cover. Returns annual qualifying
 * $/yr per method (divide by 12 for the monthly figure).
 *
 * The year-to-date methods divide dollars by months (Chris 2026-12-02), the
 * way an underwriter works it: 2-yr + YTD with a paystub through November 22
 * is (2024 + 2025 + YTD dollars) ÷ 34.7 months, not three "years" averaged
 * with the partial year scaled up to a full one. A partial year carries only
 * the weight of the months it covers.
 *
 * Declining-income protection: when py2 > py1 the 2-year methods collapse to
 * the corresponding 1-year method (most recent year only) per Fannie/Freddie
 * underwriting. The 1-year methods are unaffected.
 * @param {object} p
 * @param {number|string} p.ytd  year-to-date amount ($)
 * @param {number|string} p.py1  prior year 1 annual amount ($)
 * @param {number|string} p.py2  prior year 2 annual amount ($)
 * @param {number} p.monthsElapsed months represented by the YTD figure
 * @param {boolean} [p.lumpSum] once-a-year payment (annual bonus): YTD is not annualized
 * @returns {{"1Y+":number,"2Y+":number,"1Y_YTD":number,"2Y_YTD":number}} annual $/yr per method
 */
/** Annual bonus: paid once a year, so its YTD counts as the year's amount. */
export const isLumpSumIncome = (inc) => inc?.payType === "Bonus" && (inc?.frequency || "Annual") === "Annual";

/**
 * Which way variable income is trending, for the declining-income rule.
 * Christo (2026-11-29): whenever variable income is declining, qualify off the
 * most recent year only. Checks this year's YTD (annualized, or as-is for an
 * annual bonus) against last year first, then last year against the year before.
 * @returns {null | {kind:"ytd"|"prior", fromAnnual:number, toAnnual:number}}
 */
export function incomeDecline({ ytd, py1, py2, monthsElapsed, lumpSum = false }) {
 const y  = Number(ytd) || 0;
 const p1 = Number(py1) || 0;
 const p2 = Number(py2) || 0;
 const m  = Math.max(1, Number(monthsElapsed) || 1);
 const ytdAnn = y > 0 ? (lumpSum ? y : (y * 12) / m) : 0;
 if (ytdAnn > 0 && p1 > 0 && ytdAnn < p1) return { kind: "ytd", fromAnnual: p1, toAnnual: ytdAnn };
 // A once-a-year bonus already paid this year averages this year and last
 // (lumpSumPaid), so the year before that is not part of the trend.
 if (lumpSumPaid({ ytd, lumpSum })) return null;
 if (isDecliningIncome(p1, p2)) return { kind: "prior", fromAnnual: p2, toAnnual: p1 };
 return null;
}

/**
 * A once-a-year payment (annual bonus) that has been paid this year. It is
 * this year's whole amount, so it is the most recent year: the 1-year average
 * is this year, the 2-year average is this year and last (Chris 2026-12-02:
 * "it should take the most recent 2 years that we have received bonuses").
 * Until it is paid, the averages stay on the two full years before.
 */
export const lumpSumPaid = ({ ytd, lumpSum }) => !!lumpSum && (Number(ytd) || 0) > 0;

/**
 * Which years a method is built from once the declining rule has had its say:
 * a list of "p2" (the year before last), "p1" (last year) and "ytd" (this
 * year), oldest first. The Income tab reads this to show the years, the math
 * line and which bars count, so the view never works it out a second way.
 */
export function incomeYearsUsed(method, { ytd, py1, py2, monthsElapsed, lumpSum = false }) {
 const decline = incomeDecline({ ytd, py1, py2, monthsElapsed, lumpSum });
 if (decline?.kind === "ytd") return ["ytd"];
 if (lumpSumPaid({ ytd, lumpSum })) {
  if (method === "1Y+") return ["ytd"];
  if (method === "2Y+" || method === "1Y_YTD") return ["p1", "ytd"];
  return ["p2", "p1", "ytd"];
 }
 const prior = decline?.kind === "prior";
 if (method === "1Y+") return ["p1"];
 if (method === "2Y+") return prior ? ["p1"] : ["p2", "p1"];
 if (method === "1Y_YTD") return ["p1", "ytd"];
 return prior ? ["p1", "ytd"] : ["p2", "p1", "ytd"];
}

export function computeIncomeMethods({ ytd, py1, py2, monthsElapsed, lumpSum = false }) {
 const y  = Number(ytd) || 0;
 const p1 = Number(py1) || 0;
 const p2 = Number(py2) || 0;
 const m  = Math.max(1, Number(monthsElapsed) || 1);
 // A once-a-year payment (annual bonus) isn't earned evenly: YTD already IS
 // this year's amount once it's paid, so it isn't scaled up by 12 ÷ months.
 const ytdAnn = y > 0 ? (lumpSum ? y : (y * 12) / m) : 0;
 // This year running below last year: every method qualifies off this year
 // alone (Christo 2026-11-29: bonus 102.5k in 2025 → 75k in 2026 = 6,250/mo).
 if (ytdAnn > 0 && p1 > 0 && ytdAnn < p1) {
  return { "1Y+": ytdAnn, "2Y+": ytdAnn, "1Y_YTD": ytdAnn, "2Y_YTD": ytdAnn };
 }
 const raw = rawIncomeMethods({ ytd, py1, py2, monthsElapsed, lumpSum });
 // Last year below the year before. Not for an annual bonus already paid this
 // year: its two years are this year and last, checked just above.
 const declining = !lumpSumPaid({ ytd, lumpSum }) && isDecliningIncome(p1, p2);
 return {
  "1Y+":    raw["1Y+"],
  "2Y+":    declining ? raw["1Y+"] : raw["2Y+"],
  "1Y_YTD": raw["1Y_YTD"],
  "2Y_YTD": declining ? raw["1Y_YTD"] : raw["2Y_YTD"],
 };
}

/**
 * Months the year-to-date dollars stand for in a year-to-date average: the
 * months they cover, or a full 12 for a once-a-year bonus (it is the year's
 * amount once paid).
 */
export const ytdAverageMonths = (monthsElapsed, lumpSum = false) =>
 lumpSum ? 12 : Math.max(1, Number(monthsElapsed) || 1);

/**
 * The four methods before the declining-income rule is applied, annual $/yr.
 * The Income tab shows these struck through beside the figure that replaces
 * them.
 */
export function rawIncomeMethods({ ytd, py1, py2, monthsElapsed, lumpSum = false }) {
 const y  = Number(ytd) || 0;
 const p1 = Number(py1) || 0;
 const p2 = Number(py2) || 0;
 const ym = ytdAverageMonths(monthsElapsed, lumpSum);
 // An annual bonus paid this year: the most recent year is this one.
 const paid = lumpSumPaid({ ytd, lumpSum });
 return {
  "1Y+":    paid ? y : p1,
  "2Y+":    paid ? (y + p1) / 2 : (p1 + p2) / 2,
  "1Y_YTD": ((p1 + y) / (12 + ym)) * 12,
  "2Y_YTD": ((p1 + p2 + y) / (24 + ym)) * 12,
 };
}

// ── One income-row engine (2026-12-02) ──────────────────────────────────────
// The Income tab, the DTI total, Compare and the saved summary each had their
// own copy of "what does this row count for", and they disagreed: a Salary row
// that still carried an averaging pick from an earlier pay type showed
// $11,939/mo on its row and counted as $0 in the total. Everything below is the
// single answer; nothing else decides what a row is worth.

/** Self-employment goes off tax returns only: no YTD methods. */
const SELF_EMPLOYED_PAY = new Set(["Sch-C", "1120-S", "1065", "1120", "Self-Emp", "Self-Employment"]);
/** Pay that is averaged from history instead of amount × frequency. */
const VARIABLE_PAY = new Set(["Overtime", "Bonus", "Commission", "RSU", "Tips", "Other", ...SELF_EMPLOYED_PAY]);
export const isVariablePay = (payType) => VARIABLE_PAY.has(payType);
/** Pay earned through the year: always averaged with the year to date (Chris 2026-12-02). An annual bonus is the exception, handled first. */
const YTD_ONLY_PAY = new Set(["Overtime", "Bonus", "Commission", "RSU", "Tips"]);
export const isSelfEmployedPay = (payType) => SELF_EMPLOYED_PAY.has(payType);

/**
 * Averaging methods a pay type may use (Christo 2026-12-02):
 *   Overtime        → 1-yr + YTD or 2-yr + YTD, always with the year to date
 *   Bonus, once a year → 1-yr or 2-yr average (one payment is not a pace),
 *     over the most recent years paid: this year counts once it is in
 *     (lumpSumPaid)
 *   Bonus, paid more than once a year → 1-yr + YTD or 2-yr + YTD, so this
 *     year is always in the figure
 *   Commission, stock vesting, tips → 1-yr + YTD or 2-yr + YTD, the same
 *     reason: a plain average of past years leaves this year out
 *   Self-employment → 1-yr or 2-yr average (tax returns only)
 *   "Other" → all four
 * A bonus with no frequency saved is read as once a year (isLumpSumIncome).
 */
export function incomeMethodsFor(payType, frequency) {
 if (SELF_EMPLOYED_PAY.has(payType)) return ["1Y+", "2Y+"];
 if (payType === "Bonus" && (frequency || "Annual") === "Annual") return ["1Y+", "2Y+"];
 if (YTD_ONLY_PAY.has(payType)) return ["1Y_YTD", "2Y_YTD"];
 return ["1Y+", "2Y+", "1Y_YTD", "2Y_YTD"];
}

export function defaultIncomeMethod(payType, frequency) {
 if (SELF_EMPLOYED_PAY.has(payType)) return "2Y+";
 if (payType === "Bonus" && (frequency || "Annual") === "Annual") return "2Y+";
 return "1Y_YTD";
}

// Same span of years, with or without the year to date. A saved pick the pay
// type no longer allows moves to its twin, so a 2-year bonus stays 2-year.
const METHOD_TWIN = { "1Y+": "1Y_YTD", "1Y_YTD": "1Y+", "2Y+": "2Y_YTD", "2Y_YTD": "2Y+" };

const hasIncomeHistory = (inc) => bizEntered(inc) || (Number(inc?.ytd) || 0) > 0 || (Number(inc?.py1) || 0) > 0 || (Number(inc?.py2) || 0) > 0;

/** The row's tax return calculator (lib/bizIncome.js), once something is typed into it. */
const bizFigure = (inc, now) => { const b = bizOf(inc, now); return b?.on ? b : null; };

/** Does this row have any figure on it yet? */
export const incomeRowHasValue = (inc) => (Number(inc?.amount) || 0) > 0 || hasIncomeHistory(inc);

/**
 * How a row is counted: "Amount" (amount × frequency), legacy "YTD", or one of
 * the four averaging methods. Fixed pay is always "Amount", whatever is saved
 * on the row. Variable pay is "Amount" only for a stated figure with no history
 * behind it yet (an import from the application); once a year is entered it
 * averages.
 */
export function incomeMethodOf(inc) {
 const payType = inc?.payType;
 if (!isVariablePay(payType)) return "Amount";
 const biz = bizFigure(inc);
 if (biz) return biz.method;
 const sel = inc?.selection;
 if (sel === "Amount" && (Number(inc?.amount) || 0) > 0 && !hasIncomeHistory(inc)) return "Amount";
 if (sel === "YTD") return "YTD";
 const allowed = incomeMethodsFor(payType, inc?.frequency);
 if (allowed.includes(sel)) return sel;
 if (allowed.includes(METHOD_TWIN[sel])) return METHOD_TWIN[sel];
 return defaultIncomeMethod(payType, inc?.frequency);
}

/**
 * Months the year-to-date figure covers. With a paystub date (`ytdThru`,
 * YYYY-MM-DD: the period end on the most recent paystub) it is January 1
 * through that day, in months and a fraction. Without one it falls back to the
 * current month number, which overstates the months early in a month.
 */
export function ytdMonthsOf(inc, now = new Date()) {
 const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(inc?.ytdThru || ""));
 if (m) {
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo >= 1 && mo <= 12 && d >= 1) {
   const daysInMonth = new Date(y, mo, 0).getDate();
   return Math.max(0.5, (mo - 1) + Math.min(d, daysInMonth) / daysInMonth);
  }
 }
 return Math.max(1, now.getMonth() + 1);
}

/** Declining-income check for one row (see incomeDecline). */
export function incomeRowDecline(inc, now = new Date()) {
 if (!isVariablePay(inc?.payType) || incomeMethodOf(inc) === "Amount") return null;
 const biz = bizFigure(inc, now);
 if (biz) return biz.declining ? { kind: "prior", fromAnnual: biz.annual.p2, toAnnual: biz.annual.p1 } : null;
 return incomeDecline({ ytd: inc.ytd, py1: inc.py1, py2: inc.py2, monthsElapsed: ytdMonthsOf(inc, now), lumpSum: isLumpSumIncome(inc) });
}

/** The years one row's method is built from (see incomeYearsUsed). */
export function incomeRowYearsUsed(inc, method, now = new Date()) {
 return incomeYearsUsed(method, { ytd: inc?.ytd, py1: inc?.py1, py2: inc?.py2, monthsElapsed: ytdMonthsOf(inc, now), lumpSum: isLumpSumIncome(inc) });
}

/** All four methods for one row, annual $/yr, on that row's own YTD months. */
export function incomeRowMethods(inc, now = new Date()) {
 return computeIncomeMethods({ ytd: inc?.ytd, py1: inc?.py1, py2: inc?.py2, monthsElapsed: ytdMonthsOf(inc, now), lumpSum: isLumpSumIncome(inc) });
}

/** Qualifying $/mo for one income row. The underwriter override wins. */
export function incomeRowMonthly(inc, now = new Date()) {
 if (!inc) return 0;
 if (inc.moOverride !== undefined && inc.moOverride !== null && inc.moOverride !== "") return Number(inc.moOverride) || 0;
 const biz = bizFigure(inc, now);
 if (biz) return biz.monthly;
 const method = incomeMethodOf(inc);
 if (method === "Amount") return toMonthly(Number(inc.amount) || 0, inc.frequency);
 if (method === "YTD") {
  const y = Number(inc.ytd) || 0;
  return y > 0 ? y / ytdMonthsOf(inc, now) : 0;
 }
 return (incomeRowMethods(inc, now)[method] || 0) / 12;
}

/**
 * Qualifying $/mo across income rows. A previous employer (any of its rows has
 * an end date) is left out as a whole group: its history is context only.
 */
export function qualifyingIncomeMonthly(incomes, now = new Date()) {
 const list = Array.isArray(incomes) ? incomes : [];
 const previous = new Set();
 list.forEach(i => { if (i.end && i.end !== "") previous.add(`${i.borrower}::${i.source || ""}`); });
 return list.reduce((s, i) => previous.has(`${i.borrower}::${i.source || ""}`) ? s : s + incomeRowMonthly(i, now), 0);
}

/**
 * State tax on a gain. Most states tax gains as ordinary income, so it stacks on
 * top of other income through the state's own brackets, after its standard
 * deduction. Flat states charge the rate on the whole gain, plus any surtax on
 * the part above its threshold. Long-term breaks are modeled for Arizona and
 * Hawaii only (see STATE_TAX); other states' breaks are not.
 * @param {number} gain taxable gain ($)
 * @param {number} income other annual income ($)
 * @param {string} stateName key into STATE_TAX
 * @param {string} married filing status
 * @param {{longTerm?:boolean, acquiredYear?:number}} [sale] holding period and purchase year
 * @returns {number} state tax on the gain ($)
 */
export function stateGainTax(gain, income, stateName, married, { longTerm = false, acquiredYear } = {}) {
 const st = STATE_TAX[stateName];
 if (!(gain > 0) || !st || st.type === "none") return 0;
 const other = income || 0;
 if (st.type === "flat") {
  const sub = st.ltGainSubtraction;
  const taxed = longTerm && sub && acquiredYear > sub.acquiredAfter ? gain * (1 - sub.share) : gain;
  const over = (amt) => Math.max(0, amt - (st.surtax?.threshold || 0));
  return taxed * st.rate + (st.surtax ? (over(other + gain) - over(other)) * st.surtax.rate : 0);
 }
 const key = married === "MFJ" ? "m" : married === "HOH" ? "h" : "s";
 const brackets = stateBrackets(st, married);
 const before = other - stateStdDeduction(st, married, other);
 const after = st.stdPhase || st.stdCut ? other + gain - stateStdDeduction(st, married, other + gain) : before + gain;
 let taxAfter = progressiveTax(after, brackets);
 if (longTerm && st.ltGainCap) {
  const ordinaryPart = Math.max(before, st.ltGainCap.floor[key] || st.ltGainCap.floor.s);
  if (after > ordinaryPart) taxAfter = Math.min(taxAfter, progressiveTax(ordinaryPart, brackets) + (after - ordinaryPart) * st.ltGainCap.rate);
 }
 return taxAfter - progressiveTax(before, brackets);
}

/**
 * What a state's long-term break did to this sale, in words for the state tax line.
 * @returns {string|null} null when the state has no modeled break or the sale is short-term
 */
export function stateGainBreakNote(gain, income, stateName, married, sale = {}) {
 const st = STATE_TAX[stateName];
 if (!(gain > 0) || !st || !sale.longTerm) return null;
 if (st.ltGainSubtraction) {
  return sale.acquiredYear > st.ltGainSubtraction.acquiredAfter
   ? "after Arizona's 25% long-term subtraction"
   : "with no 25% subtraction on a purchase before 2012";
 }
 if (st.ltGainCap) {
  return stateGainTax(gain, income, stateName, married, sale) < stateGainTax(gain, income, stateName, married) ? "with Hawaii's 7.25% long-term cap" : null;
 }
 return null;
}

/**
 * Progressive tax on taxable income given a bracket table.
 * @param {number} taxableIncome
 * @param {{min:number,max:number,rate:number}[]} brackets
 * @returns {number} tax owed ($)
 */
export function progressiveTax(taxableIncome, brackets) {
 if (taxableIncome <= 0) return 0;
 let tax = 0;
 for (const b of brackets) { if (taxableIncome <= b.min) break; tax += (Math.min(taxableIncome, b.max) - b.min) * b.rate; }
 return tax;
}

/**
 * Long-term capital gains brackets by tax year and filing status: the top of
 * the 0% rate, then the top of the 15% rate. 2027 is IRS Rev. Proc. 2026-35
 * section 4.03, read 2026-12-31.
 */
const ltcgRows = (zeroTop, fifteenTop) => [{ min: 0, max: zeroTop, rate: 0 }, { min: zeroTop, max: fifteenTop, rate: 0.15 }, { min: fifteenTop, max: Infinity, rate: 0.20 }];
export const LTCG_TABLES = {
 2026: { Single: ltcgRows(49450, 545500), MFJ: ltcgRows(98900, 613700), MFS: ltcgRows(49450, 306850), HOH: ltcgRows(66200, 579600) },
 2027: { Single: ltcgRows(51050, 563200), MFJ: ltcgRows(102100, 633600), MFS: ltcgRows(51050, 316800), HOH: ltcgRows(68350, 598400) },
};

/** A gain sits on top of other income: the tax with it minus the tax without it, both after the standard deduction. */
function stackedGainTax(gain, income, married, table, std) {
 if (!(gain > 0)) return 0;
 const brackets = table[married] || table.Single;
 const taxableBefore = (income || 0) - (std[married] || std.Single);
 return progressiveTax(taxableBefore + gain, brackets) - progressiveTax(taxableBefore, brackets);
}

/**
 * Federal tax on a short-term gain, taxed as ordinary income.
 * @param {number} gain taxable gain ($)
 * @param {number} income other annual income ($)
 * @param {string} married filing status
 * @param {number} [taxYear] year of the sale; left out, the latest table
 * @returns {number} federal tax on the gain ($), before NIIT
 */
export function shortTermGainFedTax(gain, income, married, taxYear) {
 const t = fedTaxTable(taxYear);
 return stackedGainTax(gain, income, married, t.brackets, t.std);
}

/**
 * Federal tax on a long-term gain. Other income fills the 0% and 15% brackets
 * first, so one gain can span all three rates.
 * @param {number} gain taxable gain ($)
 * @param {number} income other annual income ($)
 * @param {string} married filing status
 * @param {number} [taxYear] year of the sale; left out, the latest table
 * @returns {number} federal tax on the gain ($), before NIIT
 */
export function longTermGainFedTax(gain, income, married, taxYear) {
 const t = fedTaxTable(taxYear);
 return stackedGainTax(gain, income, married, LTCG_TABLES[t.year], t.std);
}

/**
 * Net Investment Income Tax on a gain: 3.8% of the smaller of the gain and the
 * income above the threshold (IRC §1411). The thresholds are not indexed.
 * Counts the gain as the only investment income.
 * @param {number} gain taxable gain ($)
 * @param {number} income other annual income ($)
 * @param {string} married filing status
 * @returns {number} NIIT on the gain ($)
 */
export function gainNIIT(gain, income, married) {
 if (!(gain > 0)) return 0;
 const threshold = married === "MFJ" ? 250000 : married === "MFS" ? 125000 : 200000;
 return Math.max(0, Math.min(gain, (income || 0) + gain - threshold)) * 0.038;
}

/**
 * Homeownership tax-savings analysis: itemized-vs-standard differential across
 * full federal + state brackets, with the $750k mortgage-interest cap and the
 * year's SALT cap/phase-out (saltLimits). IMPORTANT: interest is YEAR-1 interest on the full
 * balance (loan × rate) — a first-year estimate, not a lifetime average.
 *
 * Mirrors the "Analysis of Tax Savings" section of the TEMPLATE - Blueprint
 * sheet as finalized 2026-08-13 (Recap FINAL doc):
 *  - SALT is ONE federal bucket: property tax + state income tax, capped
 *    together. The state-income-tax half uses the RENTING-side figure (the
 *    sheet's parked refinement would use the owning-side one; difference is
 *    marginal and the simpler version is easier to explain on a screen share).
 *  - The renter does not automatically take the standard deduction. A
 *    high-tax-state earner may already itemize on state income tax alone, so
 *    the "before" deduction is MAX(standard, MIN(state income tax, SALT cap)).
 *    Ignoring this overstates the benefit of owning.
 *  - Every state has its own answer to what a home takes off its tax: in
 *    full, capped, a credit, or nothing at all. lib/stateHome.js holds each
 *    one and works out both sides here.
 *  - propTaxFedValue is the federal tax actually saved by the property tax
 *    AFTER the SALT cap — the honest number most calculators overstate. At high
 *    incomes state income tax alone fills the cap and this reads $0.
 *
 * @param {object} p
 * @param {number} p.yearlyInc  gross annual income ($)
 * @param {"Single"|"MFJ"|"MFS"|"HOH"} p.married filing status
 * @param {string} p.taxState   state name (key of STATE_TAX)
 * @param {number} p.yearlyTax  annual property tax ($)
 * @param {number} p.loan       total loan amount ($)
 * @param {number} p.rate       annual interest rate in percent
 * @param {number} [p.yearOneInterest] Interest actually paid in the first
 *   twelve payments, from the amortization schedule (firstYearInterest). The
 *   balance falls a little every month, so this runs a touch under
 *   loan x rate; without it the simple product stands in.
 * @param {number} [p.taxYear] tax year priced: picks the federal brackets,
 *   standard deduction and SALT cap. Left out = the latest published table.
 * @param {number} [p.schedAShare=1] Fraction of property tax and mortgage
 *   interest that belongs on SCHEDULE A (personal use). On an owner-occupied
 *   duplex the borrower lives in half the building, so only half the tax and
 *   interest are itemized deductions — the rented half is a Schedule E expense
 *   instead, and double-counting it here would overstate the tax savings.
 *   1 = fully personal (a plain primary residence). 0 = pure investment.
 * @returns {object} every intermediate + totalTaxSavings (≥ 0)
 */
export function computeTaxSavings({ yearlyInc, married, taxState, yearlyTax, loan, rate, schedAShare = 1, yearOneInterest, current = null, taxYear }) {
  // The home owned today (lib/currentHome.js), when there is one: its property
  // tax and mortgage interest are already being written off, so the "before"
  // side is that return, not a renter's. null = renting, the figures below are
  // then exactly what they were before this input existed (Chris 2026-12-06).
  const hasCurrentHome = !!current;
  const curYearlyTax = hasCurrentHome ? Math.max(0, Number(current.yearlyTax) || 0) : 0;
  const curMortInt = hasCurrentHome ? Math.max(0, Number(current.mortInt) || 0) : 0;
  const curLoan = hasCurrentHome ? Math.max(0, Number(current.loan) || 0) : 0;
  // Number(x) never yields null/undefined, so `?? 1` was a no-op; NaN must be
  // caught explicitly or it poisons every downstream figure.
  const shareNum = Number(schedAShare);
  const share = Number.isFinite(shareNum) ? Math.max(0, Math.min(1, shareNum)) : 1;
  const fedTable = fedTaxTable(taxYear);
  const fedBrackets = fedTable.brackets[married] || fedTable.brackets.Single;
  const fedStdDeduction = fedTable.std[married] || fedTable.std.Single;
  const stInfo = STATE_TAX[taxState] || { type: "none" };
  const stBrackets = stateBrackets(stInfo, married);
  const stStdDeduction = stateStdDeduction(stInfo, married, yearlyInc);
  const stFlatRate = stInfo.rate || 0;
  const { base: saltBase, phaseStart: saltPhaseoutStart, floor: saltFloor } = saltLimits(taxYear, married);
  const saltCap = saltPhaseoutStart !== null && yearlyInc > saltPhaseoutStart
    ? Math.max(saltFloor, Math.round(saltBase - 0.30 * (yearlyInc - saltPhaseoutStart)))
    : saltBase;
  // Only the personal-use portion is itemized, and the SALT cap applies to that
  // portion alone — the rental share leaves via Schedule E, which SALT doesn't cap.
  const schedATax = yearlyTax * share;
  const mortIntDeductLimit = married === "MFS" ? 375000 : 750000;
  const deductibleLoanPct = loan > 0 ? Math.min(1, mortIntDeductLimit / loan) : 1;
  const totalMortInt = Number.isFinite(yearOneInterest) && yearOneInterest > 0 ? yearOneInterest : loan * (rate / 100);
  const schedAMortInt = totalMortInt * share;
  const fedMortInt = schedAMortInt * deductibleLoanPct;
  // State return: each state's own rules (lib/stateHome.js), on interest up to
  // the state's own debt limit (California $1M; most follow the federal $750K).
  const homeRule = STATE_HOME[taxState] || {};
  const stMortIntLimit = homeRule.debt ? (married === "MFS" ? homeRule.debt / 2 : homeRule.debt) : mortIntDeductLimit;
  const stateDeductibleLoanPct = loan > 0 ? Math.min(1, stMortIntLimit / loan) : 1;
  const curStateMortInt = curMortInt * (curLoan > 0 ? Math.min(1, stMortIntLimit / curLoan) : 1);
  const stateTaxOn = (taxable) => stateIncomeTaxOn(stInfo, married, taxable);
  // The state income tax with no home at all: the figure in the federal SALT
  // bucket on both sides (sheet convention). Utah's credit comes off it.
  const sideBase = { state: taxState, married, income: yearlyInc, saltCap, fedStd: fedStdDeduction, std: stStdDeduction, vsRenting: !hasCurrentHome };
  const stateTaxRenting = Math.max(0, stateTaxOn(yearlyInc - stStdDeduction) - stateHomeSide(sideBase).credit);
  const stateSideFor = (propTax, mortInt, fedDeducted) => {
    const side = stateHomeSide({ ...sideBase, propTax, mortInt, stateTax: stateTaxRenting, fedItemizes: Math.min(propTax + stateTaxRenting, saltCap) + fedDeducted > fedStdDeduction });
    const deduction = afterAddback(stInfo, married, yearlyInc, side.deduction);
    const tax = stateTaxOn(yearlyInc - deduction), credit = Math.min(tax, side.credit);
    return { ...side, deduction, credit, tax: tax - credit };
  };
  const curFedMortInt = curMortInt * (curLoan > 0 ? Math.min(1, mortIntDeductLimit / curLoan) : 1);
  const stateSide = stateSideFor(schedATax, schedAMortInt * stateDeductibleLoanPct, fedMortInt);
  const curStateSide = stateSideFor(curYearlyTax, curStateMortInt, curFedMortInt);
  const statePropTax = stateSide.propTax;
  const stateMortInt = stateSide.mortInt;
  const stateItemized = afterAddback(stInfo, married, yearlyInc, stateSide.itemized + stateSide.extra);
  const curStateItemized = afterAddback(stInfo, married, yearlyInc, curStateSide.itemized + curStateSide.extra);
  const stateDeductionBefore = curStateSide.deduction;
  const stateDeductionAfter = stateSide.deduction;
  const stateTaxBefore = curStateSide.tax;
  const stateTaxAfter = stateSide.tax;
  const stateSavings = stateTaxBefore - stateTaxAfter;
  // The whole property tax bill lowers the state's tax: no cap, no income limit.
  const statePropFull = stateSide.itemizes && statePropTax >= schedATax && stateSide.itemized + 1 >= statePropTax + stateSide.ownTax + stateMortInt;
  // ── Federal SALT bucket: property tax + state income tax, capped as one ──
  // DO NOT REMOVE THE MIN. At moderate incomes the cap doesn't bind so it looks
  // redundant; at $550K single it snaps a $60K+ bucket down to $26,900.
  const stateIncomeTax = Math.max(0, stateTaxRenting);
  const saltUncapped = schedATax + stateIncomeTax;
  const fedSalt = Math.min(saltUncapped, saltCap);
  // State income tax fills the bucket first; property tax gets whatever room is
  // left. fedPropTax is therefore the property-tax share that actually counts.
  const fedStateIncomeTax = Math.min(stateIncomeTax, saltCap);
  const fedPropTax = Math.max(0, fedSalt - fedStateIncomeTax);
  const fedItemized = fedSalt + fedMortInt;
  // "Best Deduction (Renting)": a renter with big state income tax may already
  // itemize, so the before-owning side is not automatically the standard deduction.
  // With a home owned today, its property tax shares the same capped bucket
  // and its interest is prorated to the federal debt limit on its own balance.
  const curSaltUncapped = curYearlyTax + stateIncomeTax;
  const curFedSalt = Math.min(curSaltUncapped, saltCap);
  const curFedPropTax = Math.max(0, curFedSalt - fedStateIncomeTax);
  const curFedItemized = curFedSalt + curFedMortInt;
  const fedDeductionBefore = Math.max(fedStdDeduction, curFedItemized);
  const fedDeductionAfter = Math.max(fedStdDeduction, fedItemized);
  const fedTaxableIncome = yearlyInc - fedDeductionAfter;
  const fedTaxBefore = progressiveTax(yearlyInc - fedDeductionBefore, fedBrackets);
  const fedTaxAfter = progressiveTax(fedTaxableIncome, fedBrackets);
  const fedSavings = fedTaxBefore - fedTaxAfter;
  // Federal value of the property tax after the SALT cap: owning-side tax with
  // the property tax in the bucket vs. without it (exact bracket walk, not a
  // single marginal rate). Reads $0 when state income tax alone fills the cap.
  const fedTaxNoPropTax = progressiveTax(yearlyInc - Math.max(fedStdDeduction, fedStateIncomeTax + fedMortInt), fedBrackets);
  const propTaxFedValue = Math.max(0, fedTaxNoPropTax - fedTaxAfter);
  const propTaxFedValueMonthly = propTaxFedValue / 12;
  // Against renting, owning can only add write-offs, so each side is floored at
  // $0. Against a home owned today the change is real either way: a smaller
  // loan or tax bill means more tax, and the figure goes negative.
  const totalTaxSavings = hasCurrentHome ? fedSavings + stateSavings : Math.max(0, fedSavings) + Math.max(0, stateSavings);
  // ── Delta Analysis (Chris's CPA explanation) ──
  const fedDelta = Math.max(0, fedItemized - fedDeductionBefore);
  const fedItemizes = fedItemized > fedStdDeduction;
  const stateDelta = Math.max(0, stateDeductionAfter - stateDeductionBefore);
  const stateItemizes = stateSide.itemizes && stateDeductionAfter > stStdDeduction;
  // Bracket waterfall — show which brackets the delta comes off of, top-down
  const bracketWaterfall = (income, delta, brackets) => {
   if (delta <= 0 || income <= 0) return [];
   const taxableBeforeDelta = income; // income after std deduction already applied
   const result = [];
   let remaining = delta;
   // Walk brackets from top down
   for (let i = brackets.length - 1; i >= 0 && remaining > 0; i--) {
    const b = brackets[i];
    const bMax = b.max === Infinity || b.max === null ? taxableBeforeDelta : Math.min(b.max, taxableBeforeDelta);
    if (taxableBeforeDelta <= b.min) continue;
    const incomeInBracket = bMax - b.min;
    const taxableInThisBracket = Math.min(remaining, Math.max(0, taxableBeforeDelta - b.min), incomeInBracket);
    if (taxableInThisBracket <= 0) continue;
    result.push({ rate: b.rate, amount: taxableInThisBracket, savings: taxableInThisBracket * b.rate });
    remaining -= taxableInThisBracket;
   }
   return result;
  };
  const fedTaxableBeforeDelta = Math.max(0, yearlyInc - fedDeductionBefore);
  const fedWaterfall = bracketWaterfall(fedTaxableBeforeDelta, fedDelta, fedBrackets);
  const stTaxableBeforeDelta = Math.max(0, yearlyInc - stateDeductionBefore);
  const stWaterfall = stInfo.type === "progressive" ? bracketWaterfall(stTaxableBeforeDelta, stateDelta, stBrackets) : [];
  // Top marginal rate (for the plain-English explanation)
  const fedTopRate = fedWaterfall.length > 0 ? fedWaterfall[0].rate : 0;
  const stTopRate = stWaterfall.length > 0 ? stWaterfall[0].rate : (stInfo.type === "flat" ? stFlatRate : 0);
  const combinedTopRate = fedTopRate + stTopRate;
  return {
   fedStdDeduction, stStdDeduction, fedPropTax, saltCap, mortIntDeductLimit,
   totalMortInt, deductibleLoanPct, fedMortInt, fedItemized, stateMortInt, stateItemized,
   schedATax, schedAMortInt, schedAShare: share,
   // SALT breakout + renting-side deduction (sheet parity, 2026-08-13)
   stateIncomeTax, fedStateIncomeTax, saltUncapped, fedSalt, fedDeductionBefore, fedDeductionAfter,
   propTaxFedValue, propTaxFedValueMonthly, stMortIntLimit, stateDeductibleLoanPct,
   stateTaxYear: stInfo.year || null, statePropTax, stateNoItemize: homeRule.itemize === false, stateSide, statePropFull, stateDeductionAfter, stateCreditBefore: curStateSide.credit, stateCreditAfter: stateSide.credit, stateAddbackOver: stInfo.dedAddback && yearlyInc > stInfo.dedAddback.over ? stInfo.dedAddback.over : null,
   fedTaxYear: fedTable.year, fedTaxSource: fedTable.source, saltTaxYear: Math.max(FIRST_FED_YEAR, Math.floor(Number(taxYear)) || LATEST_FED_YEAR), fedBrackets, saltBase, saltPhaseoutStart, saltFloor,
   // The home owned today (zeros when renting)
   hasCurrentHome, curYearlyTax, curMortInt, curLoan, curSaltUncapped, curFedSalt, curFedPropTax,
   curFedMortInt, curFedItemized, curStateMortInt, curStateItemized, stateDeductionBefore,
   fedTaxBefore, fedTaxAfter, fedSavings, stateTaxBefore, stateTaxAfter, stateSavings,
   totalTaxSavings, fedDelta, fedItemizes, stateDelta, stateItemizes,
   fedWaterfall, stWaterfall, fedTopRate, stTopRate, combinedTopRate,
   fedTaxableBeforeDelta, stTaxableBeforeDelta,
  };
}

/**
 * Year-1 tax effect of the rented side of an owner-occupied 2–4 unit or ADU.
 *
 * computeTaxSavings models only Schedule A (the occupied share). The rented
 * share runs through Schedule E, whose net result lands in AGI on the owning
 * side: a profit is taxed, a loss (after §469) lowers tax. This prices that by
 * running the same engine twice, with and without the Schedule E figure added
 * to income, so brackets, the SALT-cap phase-out and state tax all move with
 * it. The renting side never had the rental, so only the owning-side tax is
 * compared.
 *
 * @param {object} p  computeTaxSavings inputs, plus
 * @param {number} p.schedEIncome  net Schedule E $/yr counted this year: the
 *   profit, or minus the loss deductible now (suspended losses excluded)
 * @returns {{ rentalTaxEffect: number, fedEffect: number, stateEffect: number }}
 *   positive = tax saved, negative = extra tax owed
 */
export function computeRentalTaxEffect({ schedEIncome = 0, ...base }) {
  const e = Number(schedEIncome) || 0;
  if (e === 0) return { rentalTaxEffect: 0, fedEffect: 0, stateEffect: 0 };
  const without = computeTaxSavings(base);
  const withE = computeTaxSavings({ ...base, yearlyInc: (Number(base.yearlyInc) || 0) + e });
  const fedEffect = without.fedTaxAfter - withE.fedTaxAfter;
  const stateEffect = without.stateTaxAfter - withE.stateTaxAfter;
  return { rentalTaxEffect: fedEffect + stateEffect, fedEffect, stateEffect };
}

// ─────────────────────────────────────────────────────────────────────────────
// AMORTIZATION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Full amortization schedule, with and without extra payments. Carries full
 * floating-point precision through the running balance (rounding is
 * display-only), caps the final principal at the remaining balance, and
 * floors at 0 — the schedule zeroes out exactly.
 *
 * @param {object} p
 * @param {number} p.loan      total loan amount ($)
 * @param {number} p.mr        monthly rate as a fraction
 * @param {number} p.np        number of payments
 * @param {number} p.pi        monthly P&I payment ($)
 * @param {number} p.extra     extra principal per month ($, 0 if none)
 * @param {Date}   p.closeDate closing date (first payment = 2 months after)
 * @param {Date}   [p.now]     unused, kept for call-site compatibility (lastPayDate now anchors on firstPayDate)
 * @returns {{amortSchedule:object[], amortStandard:object[], totalIntWithExtra:number,
 *  totalIntStandard:number, yearlyData:object[], intSaved:number, monthsSaved:number,
 *  lastPayDate:Date|null, firstPayDate:Date}}
 */
/**
 * Interest in the first twelve payments of the standard schedule: the same
 * month-by-month math as buildAmortization, without the extra payment. For
 * an interest-only payment (flip, All In One) it is exactly loan x rate.
 */
export function firstYearInterest({ loan, mr, pi, months = 12 }) {
  let bal = Number(loan) || 0, sum = 0;
  if (!(bal > 0) || !(mr >= 0) || !(pi > 0)) return 0;
  for (let m = 1; m <= months && bal > 0.01; m++) {
    const int = bal * mr;
    sum += int;
    bal = Math.max(0, bal - Math.min(bal, pi - int));
  }
  return sum;
}

export function buildAmortization({ loan, mr, np, pi, extra, closeDate, now: _now }) {
  const amortSchedule = [], amortStandard = [];
  let bal = loan, stdBal = loan;
  let totalIntWithExtra = 0, totalIntStandard = 0;
  const yearlyData = [];
  let yrInt = 0, yrPrin = 0, yrStdInt = 0, yrStdPrin = 0;
  for (let m = 1; m <= np; m++) {
   if (bal > 0.01) { const intPmt = bal * mr; const prinPmt = Math.min(bal, pi - intPmt); const extraPmt = Math.min(bal - prinPmt, extra); const newBal = Math.max(0, bal - prinPmt - extraPmt); totalIntWithExtra += intPmt; yrInt += intPmt; yrPrin += prinPmt + extraPmt; amortSchedule.push({ m, int: intPmt, prin: prinPmt, extra: extraPmt, bal: newBal, pmt: pi }); bal = newBal; }
   if (stdBal > 0.01) { const si = stdBal * mr; const sp = Math.min(stdBal, pi - si); totalIntStandard += si; yrStdInt += si; yrStdPrin += sp; amortStandard.push({ m, int: si, prin: sp, bal: Math.max(0, stdBal - sp) }); stdBal = Math.max(0, stdBal - sp); }
   if (m % 12 === 0 || m === np || (bal <= 0.01 && amortSchedule.length === m)) { yearlyData.push({ year: Math.ceil(m / 12), int: yrInt, prin: yrPrin, stdInt: yrStdInt, stdPrin: yrStdPrin, bal, stdBal }); yrInt = 0; yrPrin = 0; yrStdInt = 0; yrStdPrin = 0; }
  }
  const intSaved = totalIntStandard - totalIntWithExtra;
  const monthsSaved = amortStandard.length - amortSchedule.length;
  // Last payment = first payment month + (payments - 1). Anchoring on "today"
  // drifted the payoff date by however far closing sits from the current month.
  const firstPayDate = new Date(closeDate.getFullYear(), closeDate.getMonth() + 2, 1);
  const lastPayDate = amortSchedule.length > 0 ? new Date(firstPayDate.getFullYear(), firstPayDate.getMonth() + amortSchedule.length - 1, 1) : null;
  return { amortSchedule, amortStandard, totalIntWithExtra, totalIntStandard, yearlyData, intSaved, monthsSaved, lastPayDate, firstPayDate };
}

// ─────────────────────────────────────────────────────────────────────────────
// CALIFORNIA PROP 19
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Prop 19 base-value transfer: equal-or-lesser replacement keeps the old
 * Prop 13 taxable base; greater value adds only the price DIFFERENCE to the
 * old base. Compares against full reassessment and emits eligibility warnings.
 *
 * @param {object} p
 * @param {number} p.replacementPrice subject property price ($)
 * @param {number} p.autoCountyRate   auto-derived county tax rate (fraction)
 * @param {number} p.rateOverridePct  manual county rate override in PERCENT (0 = none)
 * @param {number} p.oldTaxableValue  original home's current taxable value ($)
 * @param {number} p.oldSalePrice     original home's sale price ($)
 * @param {boolean} p.isPrimary       replacement is primary residence ($7k exemption)
 * @param {number} p.fixedAssessments annual fixed assessments ($)
 * @param {number} p.transfersUsed    Prop 19 transfers already used (max 3)
 * @param {string} p.saleDate         original home sale date (YYYY-MM-DD)
 * @param {string} p.purchaseDate     replacement purchase date (YYYY-MM-DD)
 * @param {boolean} p.isCalifornia    replacement home is in California
 * @returns {object} taxable values, annual/monthly taxes, savings, warnings[]
 */
export function computeProp19({ replacementPrice, autoCountyRate, rateOverridePct, oldTaxableValue, oldSalePrice, isPrimary, fixedAssessments, transfersUsed, saleDate, purchaseDate, isCalifornia }) {
  const countyRate = rateOverridePct > 0 ? rateOverridePct / 100 : autoCountyRate;
  const oldTV = Math.max(0, oldTaxableValue);
  const oldSP = Math.max(0, oldSalePrice);
  const sameOrLower = replacementPrice <= oldSP;
  const newTaxableValue = sameOrLower
   ? oldTV
   : oldTV + (replacementPrice - oldSP);
  // CA homeowner's exemption ($7,000) applies on primary residence.
  const exemption = isPrimary ? 7000 : 0;
  const netTaxable = Math.max(0, newTaxableValue - exemption);
  const fixedAssess = fixedAssessments || 0;
  const prop19BaseTax = netTaxable * countyRate;
  const prop19Annual = prop19BaseTax + fixedAssess;
  const prop19Monthly = prop19Annual / 12;
  // Compare vs. full reassessment (what they'd pay without Prop 19)
  const fullReassessNet = Math.max(0, replacementPrice - exemption);
  const fullReassessBaseTax = fullReassessNet * countyRate;
  const fullReassessAnnual = fullReassessBaseTax + fixedAssess;
  const fullReassessMonthly = fullReassessAnnual / 12;
  const annualSavings = fullReassessAnnual - prop19Annual;
  const monthlySavings = annualSavings / 12;
  const tenYearSavings = annualSavings * 10;
  const thirtyYearSavings = annualSavings * 30;
  // Eligibility sanity checks (informational — not gating)
  const warnings = [];
  if (replacementPrice <= 0) warnings.push("Enter a replacement home price in Setup.");
  if (oldTV <= 0) warnings.push("Enter your original home's current taxable value.");
  if (oldSP <= 0) warnings.push("Enter your original home's sale price.");
  if (transfersUsed >= 3) warnings.push("Prop 19 allows a maximum of 3 transfers. You've used 3 already.");
  if (!isCalifornia) warnings.push("Prop 19 transfers only apply to California replacement homes.");
  if (saleDate && purchaseDate) {
   // CIO audit L-6 fix: append T00:00:00 so bare YYYY-MM-DD parses as LOCAL
   // midnight (consistent with the rest of the app) instead of UTC — without
   // this, PST users see dates shifted a day at the 730-day boundary.
   const sd = new Date(saleDate.includes("T") ? saleDate : saleDate + "T00:00:00");
   const pd = new Date(purchaseDate.includes("T") ? purchaseDate : purchaseDate + "T00:00:00");
   const diffDays = Math.abs(pd - sd) / (1000 * 60 * 60 * 24);
   if (diffDays > 730) warnings.push("Sale and purchase must be within 2 years (730 days) of each other. You're at " + Math.round(diffDays) + " days.");
  }
  return {
   replacementPrice, oldTV, oldSP, sameOrLower,
   newTaxableValue, netTaxable, countyRate, exemption,
   prop19BaseTax, prop19Annual, prop19Monthly,
   fullReassessBaseTax, fullReassessAnnual, fullReassessMonthly,
   fixedAssessments: fixedAssess,
   annualSavings, monthlySavings, tenYearSavings, thirtyYearSavings,
   warnings,
  };
}

/**
 * §469(i) passive activity loss allowance for rental real estate.
 *
 * Rental activity is passive by default (§469(c)(2)). The special allowance
 * lets an ACTIVELY participating owner deduct up to $25,000 of rental loss
 * against ordinary income — but it phases out at 50¢ per dollar of MAGI above
 * a threshold, reaching zero $50,000 later. Disallowed losses are NOT lost:
 * they suspend and carry forward indefinitely, releasing against future
 * passive income or on a fully taxable disposition of the activity.
 *
 * Married-filing-separately is halved and starts phasing out at half the
 * income — and is zero outright for a couple who lived together at any point
 * in the year, which we cannot detect, so callers get the living-apart figure
 * and the UI says to confirm it.
 *
 * DELIBERATELY NOT MODELLED — real-estate-professional status (§469(c)(7)).
 * It would take rentals out of the passive rules entirely, but it turns on
 * 750+ hours and more than half of personal services in real property trades
 * or businesses, plus material participation. That is a facts-and-circumstances
 * test that gets audited, and a toggle in a calculator invites people to flip
 * it optimistically. Christo confirmed 2026-07-21: do not add it. Note also
 * that being a loan officer does not qualify — mortgage lending is not a real
 * property trade or business for this purpose.
 *
 * @param {object} p
 * @param {number} p.magi  modified AGI (approximate is fine — see caller)
 * @param {number} p.loss  the Schedule E loss as a POSITIVE number
 * @param {"Single"|"MFJ"|"MFS"|"HOH"} [p.married] filing status
 * @returns {{allowance:number, deductibleNow:number, suspended:number, phaseOutStart:number, phaseOutEnd:number, maxAllowance:number}}
 */
export function computePassiveLossAllowance({ magi, loss, married = "Single" }) {
  const isMFS = married === "MFS";
  const maxAllowance = isMFS ? 12500 : 25000;
  const phaseOutStart = isMFS ? 50000 : 100000;
  // The allowance burns off at 50 cents per dollar, so the band is always
  // twice the allowance wide.
  const phaseOutEnd = phaseOutStart + maxAllowance * 2;
  const m = Math.max(0, Number(magi) || 0);
  const l = Math.max(0, Number(loss) || 0);
  const allowance = Math.max(0, Math.min(maxAllowance, maxAllowance - 0.5 * Math.max(0, m - phaseOutStart)));
  const deductibleNow = Math.min(l, allowance);
  return {
    allowance,
    deductibleNow,
    suspended: Math.max(0, l - deductibleNow),
    phaseOutStart,
    phaseOutEnd,
    maxAllowance,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// RATE & POINTS BREAKEVEN LADDER (2026-09-11)
// ─────────────────────────────────────────────────────────────────────────────
//
// Port of Christo's breakeven-matrix sheet, with three corrections the sheet
// can't make on its own:
//   1. Tax basis and the deductible share of the loan come from the tax
//      engine (fed + state marginal, itemizing, $750k cap) instead of a typed
//      bracket. Points paid on a PURCHASE deduct in year one; a lender credit
//      has no tax effect; refi points amortize so they get no upfront offset.
//   2. Real rate-sheet pricing is not monotonic — a rung can be dominated by
//      a lower rate that costs less (6.750% @ 1.309 vs 6.625% @ 1.222). The
//      sheet prints a −7 month breakeven there; we flag the rung "skip" and
//      compute the marginal step against the previous NON-dominated rung.
//   3. Breakeven is cash-only (the sheet's number, what a borrower repeats
//      back). The extra principal a lower rate pays down by the hold horizon
//      is reported separately, never folded into the headline.
//   4. The lost mortgage-interest write-off is RECURRING, not one-time
//      (Christo, 2026-09-20). A lower rate means less interest every month,
//      so an itemizer's deduction shrinks every month. The sheet added one
//      year of it to the upfront cost; the engine now takes it out of the
//      monthly savings instead, which is why the after-tax breakeven runs
//      longer than the sheet's (65 → 78 months on the reference row).
//
// Sheet parity (pre-tax pieces): monthly delta = P&I(base) − P&I(rung);
// cost = loan × Δpts; write-off lost = loan × deductible share × Δrate × tax
// (year-1 interest, per year). Engine: netDelta = delta − writeOffLost ÷ 12;
// netCost = post-tax cost; breakeven = netCost ÷ netDelta;
// ROI at N months = (N·netDelta − netCost) ÷ netCost.

/** Rule-of-thumb bands from the sheet's Breakeven Key. */
export function breakevenBand(months) {
  if (months === null || months === undefined || !isFinite(months)) return { key: "none", label: "No payback" };
  if (months <= 0) return { key: "free", label: "Free money" };
  if (months < 24) return { key: "nobrainer", label: "No-brainer" };
  if (months <= 36) return { key: "sense", label: "Makes sense" };
  if (months <= 48) return { key: "situational", label: "Situational" };
  return { key: "hold", label: "Long-term hold" };
}

/**
 * One pairwise comparison: choosing rung `to` instead of rung `from`.
 * Positive `delta` = `to` has the lower payment; positive `cost` = `to`
 * costs more at closing. A credit rung (negative cost, negative delta) reads
 * as "credit lasts N months" — the months until the higher payment eats it.
 */
export function compareRungs(from, to, { loan, termYears = 30, taxRate = 0, deductPct = 1, pointsDeductible = true, holdMonths = 60 }) {
  const delta = calcPI(loan, from.rate, termYears) - calcPI(loan, to.rate, termYears);
  const cost = loan * (to.pts - from.pts) / 100;
  // Only points actually PAID deduct. Stepping off a lender credit toward par
  // gives up money but pays no points, so that slice gets no tax offset —
  // the sheet's "* no tax savings w/ lender credit" (Christo 2026-09-24).
  const paidPtsDelta = Math.max(0, to.pts) - Math.max(0, from.pts);
  // Points on debt above the $750K cap don't deduct — same deductPct scaling
  // as the forfeited interest write-off below.
  const pointsDeduction = (cost > 0 && pointsDeductible) ? loan * deductPct * paidPtsDelta / 100 * taxRate : 0;
  const postTaxCost = cost - pointsDeduction;
  // Per YEAR: the deduction a lower rate forfeits (year-1 interest basis).
  const writeOffLost = loan * deductPct * (from.rate - to.rate) / 100 * taxRate;
  const writeOffMonthly = writeOffLost / 12;
  // After-tax monthly savings. For a credit rung (higher rate) writeOffLost is
  // negative, so the bigger deduction softens the higher payment the same way.
  const netDelta = delta - writeOffMonthly;
  const netCost = postTaxCost;
  let breakeven = null;
  if (netCost > 0 && netDelta > 0) breakeven = netCost / netDelta;        // buy-down: months to recoup
  else if (netCost < 0 && netDelta < 0) breakeven = netCost / netDelta;   // credit: months until it's spent
  else if (netCost <= 0 && netDelta >= 0) breakeven = 0;                  // cheaper AND lower payment
  const cumAtHold = holdMonths * netDelta - netCost;
  const equityAtHold = calcBalance(loan, from.rate, termYears, holdMonths) - calcBalance(loan, to.rate, termYears, holdMonths);
  const roiAtHold = netCost > 0 ? cumAtHold / netCost : null;
  return { delta, netDelta, cost, postTaxCost, writeOffLost, writeOffMonthly, netCost, breakeven, cumAtHold, equityAtHold, roiAtHold, band: breakevenBand(breakeven) };
}

/**
 * The full ladder. `rungs` = [{ rate, pts }] in any order (pts negative = lender
 * credit). Rows come back sorted high→low rate. `baseIdx` indexes the SORTED
 * rows. Sweet spot = the lowest rate below the baseline whose breakeven vs the
 * baseline AND whose marginal step both land inside the hold.
 */
export function computeRateLadder({ loan, termYears = 30, rungs = [], baseIdx = 0, holdMonths = 60, taxRate = 0, deductPct = 1, pointsDeductible = true }) {
  const sorted = (rungs || [])
    .filter(r => r && isFinite(+r.rate) && isFinite(+r.pts) && +r.rate > 0)
    .map(r => ({ rate: +r.rate, pts: +r.pts }))
    .sort((a, b) => b.rate - a.rate || a.pts - b.pts);
  if (!sorted.length || !(loan > 0)) return { rows: [], base: null, spot: null, creditPick: null, bestAtHold: null, holdMonths };
  const bi = Math.min(Math.max(0, baseIdx | 0), sorted.length - 1);
  const base = sorted[bi];
  const opts = { loan, termYears, taxRate, deductPct, pointsDeductible, holdMonths };
  const rows = sorted.map((r, i) => {
    const dominator = sorted.find(o => o.rate < r.rate && o.pts <= r.pts) || null;
    const v = i === bi
      ? { delta: 0, netDelta: 0, cost: 0, postTaxCost: 0, writeOffLost: 0, writeOffMonthly: 0, netCost: 0, breakeven: null, cumAtHold: 0, equityAtHold: 0, roiAtHold: null, band: breakevenBand(null) }
      : compareRungs(base, r, opts);
    return { idx: i, rate: r.rate, pts: r.pts, pi: calcPI(loan, r.rate, termYears), isBase: i === bi, dominated: !!dominator, dominatedBy: dominator ? dominator.rate : null, ...v, step: null };
  });
  // Marginal step, top to bottom like Chris's sheet (Chris 2026-12-15):
  // every rung compares to the previous non-dominated rung ABOVE it, par or
  // not. The top rung is where the walk starts and has no step. Above par
  // that reads as "give up this much credit for this much lower payment",
  // so every breakeven on the matrix means the same thing: shorter is better.
  let prev = null;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (prev) { row.step = compareRungs(prev, row, opts); row.stepFrom = prev.rate; row.stepDir = "down"; }
    if (!row.dominated || !prev) prev = row;
  }
  // The credit pick still asks, for each rung above the base, whether the
  // step up to it from the rung below outlasts the hold (internal only).
  const upStep = {};
  let up = rows[bi];
  for (let i = bi - 1; i >= 0; i--) {
    upStep[i] = compareRungs(up, rows[i], opts);
    if (!rows[i].dominated) up = rows[i];
  }
  const below = rows.filter(r => !r.isBase && !r.dominated && r.rate < base.rate);
  const eligible = below.filter(r => r.breakeven !== null && r.breakeven <= holdMonths && (!r.step || r.step.breakeven === null || r.step.breakeven <= holdMonths));
  const spot = eligible.length ? eligible.reduce((a, b) => (b.rate < a.rate ? b : a)) : null;
  const bestAtHold = below.length ? below.reduce((a, b) => (b.cumAtHold > a.cumAtHold ? b : a)) : null;
  // Best credit: the highest rate above the base whose credit (and every
  // step up to it) outlasts the hold — cash in hand beats the lower payment.
  const above = rows.filter(r => !r.isBase && !r.dominated && r.rate > base.rate && r.cost < 0);
  const creditOk = above.filter(r => { const st = upStep[r.idx]; return r.breakeven !== null && r.breakeven >= holdMonths && (!st || st.breakeven === null || st.breakeven >= holdMonths); });
  const creditPick = creditOk.length ? creditOk.reduce((a, b) => (b.rate > a.rate ? b : a)) : null;
  return { rows, base: rows[bi], spot, creditPick, bestAtHold, holdMonths };
}

/**
 * Scaffold a ladder around a par rate when no rate-sheet pricing has been
 * entered yet. Eighth-point rungs; the cost per eighth is a rule-of-thumb
 * (real pricing curves bend), so callers must label the result "estimated".
 */
export function scaffoldRateLadder(parRate, { stepsDown = 3, stepsUp = 3, costPerEighth = 0.45, creditPerEighth = 0.40 } = {}) {
  const par = Math.round((+parRate || 6.5) * 8) / 8;
  const out = [];
  for (let i = stepsUp; i >= 1; i--) out.push({ rate: +(par + i * 0.125).toFixed(3), pts: +(-(i * creditPerEighth)).toFixed(3) });
  out.push({ rate: par, pts: 0 });
  for (let i = 1; i <= stepsDown; i++) out.push({ rate: +(par - i * 0.125).toFixed(3), pts: +(i * costPerEighth).toFixed(3) });
  return out;
}
