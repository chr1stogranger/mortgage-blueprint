// scripts/settlement/compare.mjs: the pure half of settlement-compare.mjs.
// Nothing here reads a file or decides what the app does: it lines up what a
// statement says with what the app's own code (src/lib/settlement.js and the
// closing math run by engine.mjs) made of it. Tests use made-up figures only.

export const cents = (v) => Math.round((Number(v) || 0) * 100) / 100 || 0;
const add = (list, f) => cents(list.reduce((t, x) => t + (f(x) || 0), 0));
/** What a line adds to the cash the borrower needs: a charge up, a credit down. */
export const signed = (l) => cents((Number(l.debit) || 0) - (Number(l.credit) || 0));

// ── Readings ────────────────────────────────────────────────────────────────

/** truth.json (the careful read) in the shape the app's reader answers in. */
const KINDS = ["settlement_statement", "closing_disclosure", "seller_only", "not_a_statement"];
export function truthToReading(t) {
  return {
    kind: KINDS.includes(t.kind) ? t.kind : "settlement_statement", // a truth file names the layout (buyer, combined_alta)
    estimated: typeof t.estimated === "boolean" ? t.estimated : typeof t.final === "boolean" ? !t.final : null,
    property_address: t.property_address ?? t.address ?? null,
    settlement_date: t.settlement_date ?? null,
    disbursement_date: t.disbursement_date ?? null,
    date_issued: t.date_issued ?? null,
    sale_price: t.sale_price ?? null,
    loan_amount: t.loan_amount ?? null,
    lines: (t.lines || []).map((l) => ({ section: l.section || "", description: l.description || "", ...(l.side ? { side: l.side } : {}), debit: l.debit ?? null, credit: l.credit ?? null })),
    ...Object.fromEntries(["summary_lines", "escrow_account", "tax_in_escrow", "insurance_in_escrow", "monthly_taxes_insurance", "insurance_paid_outside"].filter((k) => t[k] != null).map((k) => [k, t[k]])),
    subtotal_debit: t.subtotal_debit ?? null,
    subtotal_credit: t.subtotal_credit ?? null,
    due_from_buyer: t.due_from_borrower ?? t.due_from_buyer ?? null,
    due_to_buyer: t.due_to_borrower ?? t.due_to_buyer ?? null,
  };
}

/** A saved reading.json: the model's raw answer, or the route's { ok, statement }. */
export function savedToReading(j) {
  if (Array.isArray(j?.lines)) return truthToReading(j);
  const s = j?.statement;
  if (!s) return null;
  const said = (v) => (v === true ? "yes" : v === false ? "no" : null);
  return truthToReading({
    kind: s.kind, estimated: s.estimated, property_address: s.address, settlement_date: s.date || null,
    sale_price: s.price || null, loan_amount: s.loan || null,
    // A figure the reader had in parentheses goes back to the column it was in.
    lines: s.lines.map((l) => (l.moved && !(l.debit && l.credit) ? { ...l, debit: l.credit ? -l.credit : null, credit: l.debit ? -l.debit : null } : l)),
    escrow_account: said(s.escrow?.account), tax_in_escrow: said(s.escrow?.tax), insurance_in_escrow: said(s.escrow?.ins), monthly_taxes_insurance: s.escrow?.monthly ?? null, insurance_paid_outside: s.outside,
    subtotal_debit: s.printedDebit, subtotal_credit: s.printedCredit, due_from_buyer: s.dueFrom || null, due_to_buyer: s.dueTo || null,
  });
}

export const isRefiTruth = (t) => /refi/i.test(String(t?.transaction || ""));

// ── What a line really is ───────────────────────────────────────────────────

export const COMPONENTS = [
  ["price", "Sale price"], ["loan", "New loan"], ["payoff", "Payoffs"],
  ["points", "Points"], ["fees", "Fees"], ["transferTax", "Transfer tax"], ["commission", "Commission"],
  ["interest", "Prepaid interest"], ["premium", "Insurance premium"], ["impounds", "Impounds"], ["taxInstallment", "Property tax paid at closing"],
  ["fundingFee", "MI / funding fee"], ["proration", "Prorations"], ["credits", "Credits"], ["deposits", "Deposits and funds in"],
];
const NAME = Object.fromEntries(COMPONENTS);
export const componentName = (c) => NAME[c] || "Nothing";

/**
 * Which part of the ledger a line belongs to. Deliberately separate from the
 * app's classifyLine: where the two disagree is a finding, not a bug here.
 */
export function componentOf(line) {
  const d = String(line.description || "").toLowerCase();
  const s = String(line.section || "").toLowerCase();
  const credit = Number(line.credit) > 0 && !(Number(line.debit) > 0);
  const impoundish = /impound|reserve|initial escrow|escrow account/.test(s) || /aggregate (accounting )?adj/.test(d);
  const cost = /^[abc]\. /.test(s); // a disclosure's loan costs: services, never taxes
  // "3.000 Months at $90.00 per Month" is reserves; "Premium 12 months" is a policy's term.
  const perMonth = /(months?|\bmos?\b\.?|mo\(s\))\s*(at|@)|(\/|per )\s*mo/.test(d);
  const taxLine = !cost && /\btax(es)?\b|\bsupplemental\b/.test(d) && !/tax (service|cert)|transfer|documentary/.test(d);
  const debtLine = /consumer debt|revolving|auto loan|^(bank of america|jpmcb|syncb)/.test(d);
  const insLine = /insurance|hazard/.test(d) && !/title|mortgage insurance|disclos/.test(d);

  if (/sales? price|sale of property|contract price|purchase price/.test(d)) return "price";
  if (/transfer tax|documentary|tax\/stamps/.test(d)) return "transferTax";
  if (impoundish) return "impounds";
  // Escrow prints deposits and credits under "Prorations/Adjustments" too.
  const dated = /\d{1,2}\/\d{1,2}(\/\d{2,4})?\s*(to|through|-)\s*\d{1,2}\/\d{1,2}/.test(d);
  const named = credit && !dated && /deposit|credit|funds/.test(d);
  if ((/prorat|adjustment/.test(s) && !named) || /prorat/.test(d) || (/summar|^[kl]\./.test(s) && dated)) return "proration";
  if (/prepaid interest|per diem|interest from|^interest, \d/.test(d) && !/payoff/.test(d + s)) return "interest";
  if (/funding fee|guarantee fee|upfront m|\bmip\b|mortgage insurance/.test(d)) return perMonth ? "impounds" : "fundingFee";
  if (credit) {
    if (/credit|concession|paid outside clos/.test(d)) return "credits";
    if (/deposit|earnest|funds|gift|wire|proceeds from (buyer|borrower)/.test(d)) return "deposits";
    if (/loan|principal amount|deed of trust|^(1st|2nd|new)\b.* from/.test(d)) return "loan";
    return "credits";
  }
  if (debtLine || /payoff/.test(d + s) || /principal (balance|reduction)|additional payment|pay ?down/.test(d)) return "payoff";
  if ((/commission|broker compensation/.test(d) && !/lender|loan/.test(s)) || (/^commissions?$/.test(s.trim()) && /broker/.test(d)) || /^compensation$/.test(s.trim())) return "commission";
  // The same words mean reserves under the lender's charges and a bill anywhere else.
  if ((taxLine || insLine) && (perMonth || (/loan charge|lender/.test(s) && !/premium/.test(d)))) return "impounds";
  if (insLine) return "premium";
  if (taxLine) return "taxInstallment";
  if (/\bpoints?\b|\bdiscount\b|% of loan/.test(d)) return "points";
  return "fees";
}

// Where the app's roles land in the same ledger.
const ROLE_COMPONENT = { fee: "fees", points: "points", credit: "credits", price: "price", deposit: "deposits", loan: "loan", interest: "interest", impound: "impounds", premium: "premium", mi: "fundingFee", proration: "proration", transferTax: "transferTax", commission: "commission", payoff: "payoff", taxInstallment: "taxInstallment", other: "credits" };

// ── Line by line: where the app put it ──────────────────────────────────────

/**
 * status: written (a field the patch sets) | matched (the statement's own
 * figure, held in `settled`) | own_math (an estimate: shown beside the
 * Blueprint's own figure, never written) | dropped (nowhere at all).
 */
export function landings(statement, { labels, sections, hoa = 0, plan = null }) {
  const locked = !!plan?.settled;
  return statement.lines.map((l) => {
    const component = componentOf(l);
    const as = ROLE_COMPONENT[l.role] ?? null;
    let status = locked ? "matched" : "own_math"; let where = locked ? "the statement's own figure" : "the Blueprint's own math";
    const row = (plan?.custom || []).find((f) => f.label === l.label);
    if (l.role === "fee") {
      status = "written";
      if (l.key === "hoaTransferFee") where = hoa > 0 ? "HOA transfer fee" : "own row (no HOA dues on the scenario)";
      else where = l.key ? `${sections[l.key]} · ${labels[l.key]} (${l.key})` : `own row in ${l.sec}`;
    } else if (l.role === "points") { status = "written"; where = "A · Discount Points"; }
    else if (l.role === "credit") { status = "written"; where = l.key; }
    else if (l.role === "proration") { status = "written"; where = l.credit > l.debit ? "own row in Credits" : "own row in Other"; }
    else if (l.role === "mi" && plan?.custom.some((f) => f.part === "mi")) { status = "written"; where = "own row in B"; }
    else if (l.role === "other") { status = row ? "written" : "dropped"; where = row ? "own row in Credits" : "DROPPED: no field for it"; }
    return { section: l.section, description: l.description, debit: l.debit, credit: l.credit, role: l.role, component, status, where, misread: as !== component ? (as || "nothing") : null };
  });
}

// ── The ledger ──────────────────────────────────────────────────────────────

/** The statement's side, by component. The row that balances the columns is not one of its lines. */
export function statementLedger(reading) {
  const lines = (reading.lines || []).filter((l) => (Number(l.debit) || Number(l.credit)) && !/^(proceeds payable|funds to close \(est\)|(balance )?due (to|from)|(\d\d )?closing costs paid at closing)\b/i.test(l.description));
  // A price the reader gave as a field and not as a line.
  if (Number(reading.sale_price) > 0 && !lines.some((l) => componentOf(l) === "price")) lines.push({ section: "", description: "Sale Price", debit: reading.sale_price, credit: null });
  const by = Object.fromEntries(COMPONENTS.map(([k]) => [k, 0]));
  lines.forEach((l) => { const c = componentOf(l); by[c] = cents(by[c] + signed(l)); });
  const debit = add(lines, (l) => Number(l.debit)); const credit = add(lines, (l) => Number(l.credit));
  const printed = cents((Number(reading.due_from_buyer) || 0) - (Number(reading.due_to_buyer) || 0));
  const hasDue = reading.due_from_buyer != null || reading.due_to_buyer != null;
  return { by, debit, credit, linesDue: cents(debit - credit), printedDue: hasDue ? printed : null };
}

/**
 * The Blueprint's side in the same components, off the live engine's own
 * figures. `rest` is whatever its bottom line holds that no component does:
 * it must be zero, or this function has missed a part of the app's math.
 */
export function blueprintLedger(calc, plan, { isRefi, salesPrice }) {
  const prorated = plan.custom.filter((f) => f.proration);
  const prorCharge = add(prorated.filter((f) => f.section !== "CR"), (f) => f.amount);
  const prorCredit = add(prorated.filter((f) => f.section === "CR"), (f) => f.amount);
  const transfer = calc.buyerCityTT + calc.buyerCountyTT;
  const financed = isRefi ? 0 : calc.fhaUp + calc.vaFundingFee + calc.usdaFee;
  const miRow = add(plan.custom.filter((f) => f.part === "mi"), (f) => f.amount);
  const emd = calc.emdCredit || 0;
  const raw = {
    price: isRefi ? 0 : salesPrice,
    loan: isRefi ? -calc.refiNetNewLoan : -(salesPrice - calc.dp + financed),
    payoff: isRefi ? calc.refiNetPayoff : calc.payoffAtClosing,
    points: calc.pointsCost,
    fees: calc.totalClosingCosts - calc.pointsCost - transfer - calc.buyerCommAmt - prorCharge - miRow,
    transferTax: transfer, commission: calc.buyerCommAmt,
    interest: calc.prepaidInt, premium: calc.prepaidIns, impounds: calc.initialEscrow,
    taxInstallment: calc.taxAtClosing, fundingFee: financed + miRow,
    proration: prorCharge - prorCredit,
    credits: -(calc.totalCredits - emd - prorCredit), deposits: -(emd + calc.fundsIn),
  };
  const bottom = calc.balanceDue;
  const rest = bottom - Object.values(raw).reduce((t, v) => t + v, 0);
  // Charges the engine adds on its own that no statement line put there.
  const phantom = [
    calc.hoaCert > 0 && ["HOA certification (every condo and townhouse)", calc.hoaCert],
    calc.hoaTransferActual > 0 && plan.hoaTransferFee == null && !isRefi && ["HOA transfer fee (one month's dues)", calc.hoaTransferActual],
  ].filter(Boolean).map(([label, amount]) => ({ label, amount: cents(amount) }));
  return { by: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, cents(v)])), due: cents(bottom), rest: cents(rest), phantom };
}

/**
 * A scenario as it really is before a statement arrives: near it, not on it.
 * The price a little off, the loan $40 short, the closing nine days early, old
 * credits and earnest money still on the sheet.
 */
export function nudged(state, { isRefi }) {
  const s = { ...state };
  if (isRefi) s.refiNewLoanAmtOverride = (s.refiNewLoanAmtOverride || 0) - 40;
  else {
    const loan = s.salesPrice * (1 - s.downPct / 100) - 40;
    s.salesPrice += 5000; s.downPct = Math.round(((s.salesPrice - loan) / s.salesPrice) * 10000) / 100;
    Object.assign(s, { emdPaid: true, emdPct: 3, realtorCredit: 750, buyerPaysComm: true, buyerCommPct: 2.5 });
  }
  const d = new Date(s.closingYear, s.closingMonth - 1, s.closingDay - 9);
  if (s.closingYear) Object.assign(s, { closingYear: d.getFullYear(), closingMonth: d.getMonth() + 1, closingDay: d.getDate() });
  s.customFees = [{ id: 7, section: "CR", label: "Old credit", amount: 125 }, { id: 8, section: "C", label: "Old fee", amount: 60 }];
  return s;
}

/** Both sides, the difference per component, and the verdict. Positive = the Blueprint asks for more cash. */
export function reconcile(st, bp, lines = []) {
  const rows = COMPONENTS.map(([k, name]) => ({ key: k, name, statement: st.by[k], blueprint: bp.by[k] ?? 0, diff: cents((bp.by[k] ?? 0) - st.by[k]) }))
    .filter((r) => r.statement || r.blueprint);
  if (bp.rest) rows.push({ key: "rest", name: "Not accounted for", statement: 0, blueprint: bp.rest, diff: bp.rest });
  const due = st.printedDue ?? st.linesDue;
  const dep = (l) => l.by.deposits || 0;
  const out = {
    rows, statementDue: due, blueprintDue: bp.due, diff: cents(bp.due - due),
    statementNeed: cents(due - dep(st)), blueprintNeed: cents(bp.due - dep(bp)),
    linesAddUp: st.printedDue === null ? null : cents(st.linesDue - st.printedDue) === 0,
    dropped: lines.filter((l) => l.status === "dropped").length,
  };
  out.needDiff = cents(out.blueprintNeed - out.statementNeed);
  // Two errors that cancel are not a match.
  out.match = out.diff === 0 && rows.every((r) => r.diff === 0) && !out.dropped && out.linesAddUp !== false;
  return out;
}

// ── The reader against the careful read ─────────────────────────────────────

const words = (d) => new Set(String(d || "").toLowerCase().replace(/[^a-z0-9%. ]/g, " ").split(/\s+/).filter((w) => w.length > 1));
function alike(a, b) {
  const x = words(a); const y = words(b);
  const both = [...x].filter((w) => y.has(w)).length;
  return both / Math.max(1, Math.min(x.size, y.size));
}
const same = (a, b) => cents(a) === cents(b);

/** Lines the model missed, made up, misread, or put in the wrong column. */
export function readerCheck(truth, reading) {
  const keep = (r) => (r.lines || []).filter((l) => Number(l.debit) || Number(l.credit)).map((l) => ({ ...l, debit: cents(l.debit), credit: cents(l.credit) }));
  let T = keep(truth); let R = keep(reading);
  const out = { matched: 0, amount: [], column: [], missing: [], extra: [], fields: [] };
  const pass = (score, on) => {
    const pairs = [];
    T.forEach((t) => R.forEach((r) => { const v = score(t, r); if (v > 0) pairs.push([v, t, r]); }));
    pairs.sort((a, b) => b[0] - a[0]);
    const gone = new Set();
    pairs.forEach(([, t, r]) => { if (gone.has(t) || gone.has(r)) return; gone.add(t); gone.add(r); on(t, r); });
    T = T.filter((t) => !gone.has(t)); R = R.filter((r) => !gone.has(r));
  };
  pass((t, r) => (same(t.debit, r.debit) && same(t.credit, r.credit) ? 1 + alike(t.description, r.description) : 0), () => { out.matched += 1; });
  pass((t, r) => (same(t.debit, r.credit) && same(t.credit, r.debit) ? 1 + alike(t.description, r.description) : 0), (t, r) => out.column.push({ truth: t, reading: r }));
  pass((t, r) => { const a = alike(t.description, r.description); return a >= 0.6 ? a : 0; }, (t, r) => out.amount.push({ truth: t, reading: r }));
  out.missing = T; out.extra = R;
  ["sale_price", "loan_amount", "settlement_date", "subtotal_debit", "subtotal_credit", "due_from_buyer", "due_to_buyer"].forEach((k) => {
    const a = truth[k] || null; const b = reading[k] || null;
    if (a !== b && !(typeof a === "number" && typeof b === "number" && same(a, b))) out.fields.push({ field: k, truth: a, reading: b });
  });
  out.ok = !out.amount.length && !out.column.length && !out.missing.length && !out.extra.length && !out.fields.length;
  return out;
}

// ── A scenario when there is no saved one ───────────────────────────────────

const STATES = { CA: "California", OR: "Oregon", WA: "Washington", NV: "Nevada", AZ: "Arizona", CO: "Colorado", TX: "Texas", FL: "Florida", ID: "Idaho", HI: "Hawaii" };
const dollars = (re, text) => { const m = re.exec(text); return m ? Number(m[1].replace(/,/g, "")) : null; };

/**
 * The least a scenario needs, read off the statement. Every figure not printed
 * as such is listed in `notes`: a synthetic state tells you about the mapping
 * and the conventions, never about what the client's own Blueprint shows.
 */
export function syntheticState(reading, truth, { isRefi }) {
  const notes = [];
  const lines = reading.lines || [];
  const of = (c) => lines.filter((l) => componentOf(l) === c);
  const price = Number(reading.sale_price) || 0;
  const loan = Number(reading.loan_amount) || 0;
  const s = { isRefi, propTaxMode: "auto" };
  const [y, m, d] = String(reading.settlement_date || "").split("-").map(Number);
  if (d) Object.assign(s, { closingYear: y, closingMonth: m, closingDay: d }); else notes.push("no settlement date: closing date left at 30 days from today");
  const st = /,\s*([A-Z]{2})\b\s*\d{0,5}/.exec(reading.property_address || "");
  if (st && STATES[st[1]]) s.propertyState = STATES[st[1]]; else notes.push("property state not read: left at the app's default");
  const at = String(reading.property_address || "").split(",").map((x) => x.trim());
  if (at.length >= 3) {
    s.city = at[at.length - 2]; s.transferTaxCity = s.city;
    s.propertyZip = (/\b\d{5}\b/.exec(at[at.length - 1]) || [""])[0];
    notes.push(`city ${s.city}; who pays transfer tax left at the app's default for it`);
  }
  const fee = of("fundingFee").reduce((t, l) => t + signed(l), 0);
  s.loanType = truth?.loan_type || (lines.some((l) => /va funding/i.test(l.description)) ? "VA" : "Conventional");
  notes.push(`loan type ${s.loanType} (${truth?.loan_type ? "from truth.json" : "assumed"})`);

  let rate = Number(truth?.rate) || null;
  if (!rate && loan) {
    const perDay = of("interest").map((l) => dollars(/\$([\d,.]+)\s*(?:\/|per )\s*day/i, l.description) || dollars(/\bdays? @ \$([\d,.]+)/i, l.description)).find(Boolean);
    [365, 360].some((year) => {
      const r = perDay ? (perDay * year * 100) / loan : 0;
      const eighth = Math.round(r * 8) / 8;
      if (!r || Math.abs(r - eighth) >= 0.004) return false;
      rate = eighth; notes.push(`rate ${rate}% worked back from the per-day interest (the lender uses a ${year}-day year)`);
      return true;
    });
  }
  if (rate) s.rate = rate; else notes.push("rate unknown: the app's default rate, so prepaid interest will not compare");

  const imp = of("impounds");
  const perMo = (re) => imp.filter((l) => re.test(l.description)).map((l) => dollars(/\$([\d,.]+)\s*(?:\/|per )\s*mo/i, l.description)).find(Boolean);
  const insMo = perMo(/insur|hazard/i); const taxMo = perMo(/tax/i);
  const prem = of("premium").reduce((t, l) => t + signed(l), 0);
  const annualIns = insMo ? cents(insMo * 12) : prem;
  if (annualIns > 0) { s.annualIns = annualIns; s.annualInsAuto = false; s.refiAnnualIns = annualIns; notes.push(`annual insurance ${annualIns} from the statement's ${insMo ? "monthly impound" : "premium"}`); }
  if (taxMo) {
    s.refiAnnualTax = cents(taxMo * 12); notes.push(`annual property tax ${s.refiAnnualTax} from the statement's monthly impound`);
    if (price > 7000) Object.assign(s, { taxBaseRateOverride: (taxMo * 1200) / (price - 7000), taxRateLocked: false, fixedAssessments: 0, fixedAssessmentsAuto: false });
  }
  if (!imp.length) { Object.assign(s, { includeEscrow: false, refiNewEscrowTax: false, refiNewEscrowIns: false }); notes.push("no impounds on the statement: escrow waived"); }

  if (isRefi) {
    s.refiNewLoanAmtOverride = loan; s.refiPurpose = truth?.purpose || "Rate/Term";
    if (price) { s.salesPrice = price; s.refiHomeValue = price; }
    notes.push("no current loan on the scenario: the Blueprint's payoff is zero");
  } else if (price) {
    s.salesPrice = price;
    // A financed funding fee is inside the statement's loan and outside the Blueprint's down payment.
    const base = s.loanType === "VA" ? loan - fee : loan;
    s.downPct = ((price - base) / price) * 100;
    if (s.loanType === "VA" && fee) Object.assign(s, { vaFundingFeeLocked: false, vaFundingFeeOverride: fee });
    Object.assign(s, { emdPaid: false, emd: 0 });
    notes.push("earnest money not marked paid");
  }
  return { state: s, notes };
}
