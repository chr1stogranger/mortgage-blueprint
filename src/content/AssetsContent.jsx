import { FONT } from "../lib/fonts.js";
import React from "react";
import { devCheckProps } from "../lib/devPropCheck.js";
import AddLinkRow from "../components/AddLinkRow.jsx";
import { loanPeople, ownerOptions, assetFlags } from "../lib/assetOwners.js";

export default function AssetsContent(props) {
  // Dev-only guard for curated-props drift (see src/lib/devPropCheck.js).
  if (import.meta.env.DEV) devCheckProps("AssetsContent", props, ["T", "isDesktop", "calc", "fmt", "assets", "addAsset", "updateAsset", "removeAsset", "Hero", "Card", "Progress", "Sec", "TextInp", "Inp", "Sel", "Note", "RESERVE_FACTORS", "ASSET_TYPES", "getReserveFactor", "loanType", "guideField", "isPulse", "markTouched", "GuidedNextButton", "ClusterContinue", "openMismoImport", "borrowerNames", "numBorrowers", "assetClientName", "teamCoBorrower", "setAllAssetsClosing"]);
  const {
  T, isDesktop, calc, fmt, assets, addAsset, updateAsset, removeAsset,
  Hero, Card, Progress, Sec, TextInp, Inp, Sel, Note,
  RESERVE_FACTORS, ASSET_TYPES, getReserveFactor, loanType,
  guideField, isPulse, markTouched, GuidedNextButton, ClusterContinue,
  openMismoImport, borrowerNames, numBorrowers, assetClientName, teamCoBorrower, setAllAssetsClosing,
} = props;

  // The Owner menu names the people on the loan (Chris 2026-12-03).
  const people = loanPeople({ borrowerNames, numBorrowers, clientName: assetClientName, coBorrowerName: teamCoBorrower });
  const flags = assetFlags(assets);
  // One column set for the header, rows and totals; every box fills its
  // column so the boxes line up the same size (Chris 2026-12-03).
  const ASSET_COLS = "1.3fr 1.25fr 1fr 1.1fr 1.1fr 0.6fr 0.9fr 32px";
  // "Use all": the account's whole balance goes to closing.
  const allClosing = assets.length > 0 && assets.every(a => a.closingAll);
  const useAllBox = (checked, onChange, label = "Use all", title = "Put this account's whole balance toward closing") => (
    <label title={title} style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer", fontSize: 11, fontWeight: 600, color: checked ? T.blue : T.textTertiary, fontFamily: FONT, letterSpacing: 0, textTransform: "none", whiteSpace: "nowrap" }}>
      <input type="checkbox" checked={!!checked} onChange={e => onChange(e.target.checked)} style={{ margin: 0, accentColor: T.blue, width: 13, height: 13 }} />
      {label}
    </label>
  );
  const [extraOpen, setExtraOpen] = React.useState({});
  // Trust name and people on the statement who aren't on the loan: a small
  // line under the row, open when either is set or the quiet link is used.
  const extrasShown = (a) => a.owner === "Trust" || !!String(a.otherHolders || "").trim() || !!extraOpen[a.id];
  const tinyLink = { background: "none", border: "none", padding: 0, cursor: "pointer", color: T.textTertiary, fontSize: 11, fontWeight: 500, fontFamily: FONT, textAlign: "left" };
  const extrasLine = (a) => {
    const plain = { background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 8, padding: "5px 9px", fontSize: 12.5, color: T.text, fontFamily: FONT, outline: "none", minWidth: 0, boxSizing: "border-box" };
    const others = String(a.otherHolders || "").trim();
    return (
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 14px", fontSize: 11.5, color: T.textSecondary, fontFamily: FONT }}>
        {a.owner === "Trust" && (
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: "1 1 220px", minWidth: 0 }}>
            <span style={{ whiteSpace: "nowrap" }}>Trust name</span>
            <input value={a.trustName || ""} onChange={e => updateAsset(a.id, "trustName", e.target.value)} placeholder="e.g. Doe Family Trust" aria-label="Trust name" style={{ ...plain, flex: 1 }} />
          </label>
        )}
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: "1 1 260px", minWidth: 0 }}>
          <span style={{ whiteSpace: "nowrap", color: others ? T.orange : T.textSecondary, fontWeight: others ? 600 : 500 }}>Also on the statement, not on the loan</span>
          <input value={a.otherHolders || ""} onChange={e => updateAsset(a.id, "otherHolders", e.target.value)} placeholder="Name(s), or leave blank" aria-label="People on the statement who are not on the loan"
            style={{ ...plain, flex: 1, borderColor: others ? `${T.orange}88` : T.inputBorder }} />
        </label>
      </div>
    );
  };
  const extrasToggle = (a) => !extrasShown(a) && (
    <button type="button" onClick={() => setExtraOpen(o => ({ ...o, [a.id]: true }))} style={tinyLink} title="Someone on the statement who isn't on the loan">
      + not on loan
    </button>
  );

  // Fannie 3.4 (MISMO XML) import — LO-only; null for borrowers / read-only.
  const importLink = openMismoImport ? (
    <button onClick={openMismoImport} title="Fills Assets, Debts, and REO from the 1003 exported out of Arive"
      style={{ display: "block", margin: "10px auto 0", background: "none", border: "none", color: T.blue, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>
      Import from a Fannie Mae 3.4 file
    </button>
  ) : null;

  // Defensive default — if AssetsContent renders before getReserveFactor wires through,
  // fall back to the static factors so the math still works.
  const rf = (type) => typeof getReserveFactor === "function"
    ? getReserveFactor(type, loanType)
    : (RESERVE_FACTORS[type] ?? 1);

  // Net proceeds from a property sale (from the Seller Net tab) become liquid cash toward
  // the new purchase. Surfaced as a read-only, fully-allocated-to-closing asset row.
  const saleProceeds = calc.saleProceedsAsset || 0;
  const totalValue = assets.reduce((s, a) => s + (a.value || 0), 0) + saleProceeds;
  const totalForClosing = assets.reduce((s, a) => s + (a.forClosing || 0), 0) + saleProceeds;
  const totalReserves = assets.reduce((s, a) => {
    const remaining = Math.max(0, (a.value || 0) - (a.forClosing || 0));
    return s + remaining * rf(a.type);
  }, 0);

  const closingDiff = totalForClosing - calc.cashToClose;
  const reservesDiff = totalReserves - calc.reservesReq;

  const onAdd = () => {
    addAsset();
    setTimeout(() => {
      const cards = document.querySelectorAll('[data-asset-row]');
      if (cards.length) cards[cards.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  return (<>
    <div data-field="assets-section" style={{ marginTop: 20 }} />
    {ClusterContinue && <ClusterContinue stepId="assets-section" />}

    {/* ─── DESKTOP: tabular with blue banner header (consistent with Debts / Income) ─── */}
    {isDesktop ? (
      <div style={{
        border: `1px solid ${T.cardBorder}`,
        borderRadius: 14,
        overflow: "hidden",
        background: T.card,
        marginBottom: 16,
      }}>
        {/* Blue banner header — soft tint matching Payment Breakdown header style */}
        <div style={{
          background: T.subHead,
          color: T.subHeadText,
          borderBottom: `1px solid ${T.subHeadBorder}`,
          padding: "10px 16px",
          fontSize: 12, fontWeight: 700, letterSpacing: "0.08em",
          textTransform: "uppercase", fontFamily: FONT,
          display: "flex", alignItems: "center", justifyContent: "space-between",
        }}>
          <span>Assets</span>
          <span style={{ fontSize: 11, opacity: 0.85, fontFamily: FONT, letterSpacing: 0.5 }}>
            {assets.length === 0 ? "No accounts" : `${fmt(totalValue)} total`}
          </span>
        </div>
        <div style={{ padding: "12px 16px" }}>
          {/* Header row */}
          <div style={{
            display: "grid",
            gridTemplateColumns: ASSET_COLS,
            gap: 8,
            paddingBottom: 8,
            borderBottom: `1px solid ${T.separator}`,
            fontSize: 10, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase",
            color: T.textTertiary, fontWeight: 700,
          }}>
            <span>Bank Name</span>
            <span>Owner</span>
            <span>Type</span>
            <span>Current Value</span>
            <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>For Closing
              {assets.length > 1 && setAllAssetsClosing && useAllBox(allClosing, setAllAssetsClosing, "All", "Put every account's whole balance toward closing")}
            </span>
            <span>Factor</span>
            <span>For Reserves</span>
            <span></span>
          </div>

          {/* Rows */}
          {assets.length === 0 && saleProceeds === 0 ? (
            <div data-field="add-asset" className={isPulse("add-asset")} style={{ padding: "20px 0", textAlign: "center" }}>
              <button onClick={onAdd} style={{ background: "none", border: `2px dashed ${T.separator}`, color: T.blue, fontSize: 14, fontWeight: 600, cursor: "pointer", padding: "16px 24px", borderRadius: 12, fontFamily: FONT }}>
                + Add Asset Account
              </button>
              {importLink}
            </div>
          ) : (<>
            {assets.map((a, aIdx) => {
              const factor = rf(a.type);
              const factorPct = (factor * 100).toFixed(0) + "%";
              const remaining = Math.max(0, (a.value || 0) - (a.forClosing || 0));
              const reserveAmt = remaining * factor;
              const isGift = a.type === "Gift" || a.type === "Gift of Equity";
              return (
                <div key={a.id} data-asset-row data-field={aIdx === 0 ? (guideField === "asset-closing" ? "asset-closing" : "asset-value") : undefined} className={aIdx === 0 ? (isPulse("asset-value") || isPulse("asset-closing")) : ""}
                  style={{
                    display: "grid",
                    gridTemplateColumns: ASSET_COLS,
                    gap: 8,
                    padding: "10px 0",
                    borderBottom: `1px solid ${T.separator}`,
                    alignItems: "center",
                    transition: "all 0.3s",
                  }}>
                  <div style={{ minWidth: 0 }}>
                    <TextInp value={a.bank} onChange={v => updateAsset(a.id, "bank", v)} sm placeholder="e.g. Chase" />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <Sel value={a.owner || ""} onChange={v => updateAsset(a.id, "owner", v)} options={ownerOptions(people, a.owner || "")} sm />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <Sel value={a.type} onChange={v => updateAsset(a.id, "type", v)} options={ASSET_TYPES.map(t => ({ value: t, label: t }))} sm />
                  </div>
                  <div style={{ minWidth: 0 }} onBlur={() => { if (aIdx === 0 && a.value > 0) markTouched && markTouched("asset-value"); }}>
                    <Inp value={a.value} onChange={v => updateAsset(a.id, "value", v)} sm />
                  </div>
                  <div style={{ minWidth: 0 }} onBlur={() => { if (aIdx === 0 && a.forClosing > 0) markTouched && markTouched("asset-closing"); }}>
                    <Inp value={a.forClosing} onChange={v => updateAsset(a.id, "forClosing", v)} sm />
                  </div>
                  <div style={{ textAlign: "left", fontSize: 13, fontWeight: 600, fontFamily: FONT, color: isGift ? T.orange : T.text }}>
                    {factorPct}
                  </div>
                  <div style={{ textAlign: "left", fontSize: 13, fontWeight: 600, fontFamily: FONT, color: reserveAmt > 0 ? T.green : T.textTertiary }}>
                    {fmt(reserveAmt)}
                  </div>
                  <button onClick={() => removeAsset(a.id)} aria-label="Remove" style={{ background: "none", border: "none", color: T.textTertiary, fontSize: 16, cursor: "pointer", padding: 4, borderRadius: 4, lineHeight: 1 }}>×</button>
                  {/* One quiet line under the boxes: + not on loan under Owner,
                      Use all under For Closing, so the boxes stay level. */}
                  <div style={{ gridColumn: "2 / 3", marginTop: -4, minHeight: 16, display: "flex", alignItems: "center" }}>{extrasToggle(a)}</div>
                  <div style={{ gridColumn: "5 / 6", marginTop: -4, minHeight: 16, display: "flex", alignItems: "center" }}>{useAllBox(a.closingAll, v => updateAsset(a.id, "closingAll", v))}</div>
                  {extrasShown(a) && <div style={{ gridColumn: "1 / -1", marginTop: -2 }}>{extrasLine(a)}</div>}
                </div>
              );
            })}
            {saleProceeds > 0 && (
              <div data-asset-row style={{
                display: "grid",
                gridTemplateColumns: ASSET_COLS,
                gap: 8,
                padding: "10px 0",
                borderBottom: `1px solid ${T.separator}`,
                alignItems: "center",
                background: `${T.blue}08`,
              }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: T.text, fontFamily: FONT, display: "flex", alignItems: "center", gap: 6 }}>
                  Net Proceeds from Sale
                  <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.5, color: T.blue, border: `1px solid ${T.blue}55`, borderRadius: 4, padding: "1px 4px" }}>AUTO</span>
                </span>
                <span style={{ fontSize: 13, color: T.textTertiary, fontFamily: FONT }}>—</span>
                <span style={{ fontSize: 13, color: T.textSecondary, fontFamily: FONT }}>Sale Proceeds</span>
                <span style={{ textAlign: "left", fontSize: 13, fontWeight: 600, fontFamily: FONT, color: T.text }}>{fmt(saleProceeds)}</span>
                <span style={{ textAlign: "left", fontSize: 13, fontWeight: 600, fontFamily: FONT, color: T.text }}>{fmt(saleProceeds)}</span>
                <span style={{ textAlign: "left", fontSize: 13, color: T.textTertiary, fontFamily: FONT }}>—</span>
                <span style={{ textAlign: "left", fontSize: 13, color: T.textTertiary, fontFamily: FONT }}>{fmt(0)}</span>
                <span></span>
              </div>
            )}
          </>)}

          {/* Totals row */}
          {(assets.length > 0 || saleProceeds > 0) && (
            <div style={{
              display: "grid",
              gridTemplateColumns: ASSET_COLS,
              gap: 8,
              padding: "12px 0 4px",
              fontSize: 13,
              fontWeight: 700,
              color: T.text,
              borderTop: `2px solid ${T.separator}`,
            }}>
              <span style={{ gridColumn: "1 / 4", color: T.textSecondary, fontWeight: 600 }}>Total Funds</span>
              <span style={{ textAlign: "left", fontFamily: FONT }}>{fmt(totalValue)}</span>
              <span style={{ textAlign: "left", fontFamily: FONT }}>{fmt(totalForClosing)}</span>
              <span></span>
              <span style={{ textAlign: "left", fontFamily: FONT, color: T.green }}>{fmt(totalReserves)}</span>
              <span></span>
            </div>
          )}

        </div>
        {/* A quiet link row like Income's "+ Add employer" (Chris 2026-12-02):
            accounts get added now and then, so no full-width bar. */}
        {(assets.length > 0 || saleProceeds > 0) && (
          <AddLinkRow T={T} onClick={onAdd} label="Add account" hint="checking, savings, retirement, a gift…" onImport={openMismoImport} />
        )}
      </div>
    ) : (
      /* ─── MOBILE: card-per-account (preserve previous responsive UX) ─── */
      <Sec title="Accounts" action="+ Add" onAction={onAdd}>
        {assets.map((a, aIdx) => {
          const factor = rf(a.type);
          const factorPct = (factor * 100).toFixed(0) + "%";
          const remaining = Math.max(0, (a.value || 0) - (a.forClosing || 0));
          const reserveAmt = remaining * factor;
          return (
            <div key={a.id} data-asset-row data-field={aIdx === 0 ? (guideField === "asset-closing" ? "asset-closing" : "asset-value") : undefined} className={aIdx === 0 ? (isPulse("asset-value") || isPulse("asset-closing")) : ""} style={{ borderRadius: 18, transition: "all 0.3s" }}>
              <Card>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: T.textSecondary }}>Asset Account</span>
                  <button onClick={() => removeAsset(a.id)} style={{ background: "none", border: "none", color: T.red, fontSize: 13, cursor: "pointer" }}>Remove</button>
                </div>
                <TextInp label="Bank / Institution" value={a.bank} onChange={v => updateAsset(a.id, "bank", v)} sm />
                <Sel label="Owner" value={a.owner || ""} onChange={v => updateAsset(a.id, "owner", v)} options={ownerOptions(people, a.owner || "")} sm tip="Whose name the account is in." />
                <div style={{ margin: "-4px 0 10px" }}>{extrasShown(a) ? extrasLine(a) : extrasToggle(a)}</div>
                <Sel label="Account Type" value={a.type} onChange={v => updateAsset(a.id, "type", v)} options={ASSET_TYPES.map(t => ({ value: t, label: t }))} sm req tip="Where the funds are held. Different account types have different liquidity factors for reserve calculations on Jumbo loans." />
                <div onBlur={() => { if (aIdx === 0 && a.value > 0) markTouched && markTouched("asset-value"); }}>
                  <Inp label="Current Value" value={a.value} onChange={v => updateAsset(a.id, "value", v)} sm req />
                </div>
                <div onBlur={() => { if (aIdx === 0 && a.forClosing > 0) markTouched && markTouched("asset-closing"); }}>
                  <Inp label="Funds Used for Closing" value={a.forClosing} onChange={v => updateAsset(a.id, "forClosing", v)} sm tip="How much from this account you'll use for down payment and closing costs. Must be sourced and seasoned (in the account for 2+ months)." />
                  <div style={{ margin: "-4px 0 8px" }}>{useAllBox(a.closingAll, v => updateAsset(a.id, "closingAll", v))}</div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 13 }}>
                  <span style={{ color: T.textSecondary }}>Reserves Factor</span>
                  <span style={{ fontWeight: 600 }}>{factorPct}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 13 }}>
                  <span style={{ color: T.textSecondary }}>Funds for Reserves</span>
                  <span style={{ fontWeight: 600, fontFamily: FONT, color: reserveAmt > 0 ? T.green : T.textTertiary }}>{fmt(reserveAmt)}</span>
                </div>
              </Card>
            </div>
          );
        })}
        {saleProceeds > 0 && (
          <div data-asset-row style={{ borderRadius: 18 }}>
            <Card style={{ background: `${T.blue}08` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: T.text, display: "flex", alignItems: "center", gap: 6 }}>
                  Net Proceeds from Sale
                  <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.5, color: T.blue, border: `1px solid ${T.blue}55`, borderRadius: 4, padding: "1px 4px" }}>AUTO</span>
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 13 }}>
                <span style={{ color: T.textSecondary }}>From Seller Net tab</span>
                <span style={{ fontWeight: 600, fontFamily: FONT, color: T.text }}>{fmt(saleProceeds)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 13 }}>
                <span style={{ color: T.textSecondary }}>Available for Closing</span>
                <span style={{ fontWeight: 600, fontFamily: FONT, color: T.green }}>{fmt(saleProceeds)}</span>
              </div>
            </Card>
          </div>
        )}
        {assets.length === 0 && saleProceeds === 0 && (
          <div data-field="add-asset" className={isPulse("add-asset")} style={{ borderRadius: 14, transition: "all 0.3s" }}>
            <Card style={{ border: `2px dashed ${T.separator}`, background: "transparent", boxShadow: "none", textAlign: "center", padding: 24 }}>
              <button onClick={onAdd} style={{ background: "none", border: "none", color: T.blue, fontSize: 15, fontWeight: 600, cursor: "pointer" }}>+ Add Asset Account</button>
              {importLink}
            </Card>
          </div>
        )}
        {/* The section header's "+ Add" covers more accounts (Chris 2026-12-02). */}
        {assets.length > 0 && importLink}
      </Sec>
    )}

    {/* ─── BOTTOM SUMMARY: Total Assets hero + Cash to Close + Reserves progress ─── */}
    {assets.length > 0 && (
      <div style={{ marginTop: 20 }}>
        {/* Total Assets — amber summary number, matches Income / Debts / REO pattern */}
        <Card plaid pad={16}>
          <div style={{ fontSize: 11, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", color: T.sumLab, fontWeight: 700 }}>Total Assets</div>
          <div style={{ fontSize: 22, fontWeight: 800, fontFamily: FONT, color: T.sumNum, letterSpacing: "-0.02em", marginTop: 2 }}>
            {fmt(calc.totalAssetValue)}
          </div>
          <div style={{ fontSize: 11, color: T.sumLab, marginTop: 2 }}>
            {assets.length} {assets.length === 1 ? "account" : "accounts"} verified
          </div>
        </Card>
        <div style={{ display: "grid", gridTemplateColumns: isDesktop ? "1fr 1fr" : "1fr", gap: 12, marginBottom: 12 }}>
          {/* Cash to Close */}
          <Card pastel pad={16}>
            <div style={{ fontSize: 11, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", color: T.textTertiary, fontWeight: 700, marginBottom: 8 }}>Cash to Close</div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 13 }}>
              <span style={{ color: T.textSecondary }}>Total Allocated</span>
              <span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(totalForClosing)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 13 }}>
              <span style={{ color: T.textSecondary }}>Funds Need for Transaction</span>
              <span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(calc.cashToClose)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0 12px", fontSize: 14, borderTop: `1px solid ${T.separator}`, marginTop: 4 }}>
              <span style={{ color: T.text, fontWeight: 700 }}>Difference</span>
              <span style={{ fontFamily: FONT, fontWeight: 700, color: closingDiff >= 0 ? T.green : T.red }}>
                {closingDiff >= 0 ? fmt(closingDiff) : `−${fmt(Math.abs(closingDiff))}`}
              </span>
            </div>
            <Progress value={totalForClosing} max={calc.cashToClose} color={totalForClosing >= calc.cashToClose ? T.green : T.orange} height={10} />
            <div style={{ fontSize: 11, color: closingDiff >= 0 ? T.green : T.orange, fontWeight: 500, marginTop: 6 }}>
              {closingDiff >= 0 ? `✓ Funded: ${fmt(closingDiff)} surplus` : `Need ${fmt(Math.abs(closingDiff))} more`}
            </div>
          </Card>

          {/* Reserves */}
          <Card pastel pad={16}>
            <div style={{ fontSize: 11, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", color: T.textTertiary, fontWeight: 700, marginBottom: 8 }}>Reserves</div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 13 }}>
              <span style={{ color: T.textSecondary }}>Total Eligible</span>
              <span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(totalReserves)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 13 }}>
              <span style={{ color: T.textSecondary }}>Reserves Required ({calc.reserveMonths} mo)</span>
              <span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(calc.reservesReq)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0 12px", fontSize: 14, borderTop: `1px solid ${T.separator}`, marginTop: 4 }}>
              <span style={{ color: T.text, fontWeight: 700 }}>Difference</span>
              <span style={{ fontFamily: FONT, fontWeight: 700, color: reservesDiff >= 0 ? T.green : T.red }}>
                {reservesDiff >= 0 ? fmt(reservesDiff) : `−${fmt(Math.abs(reservesDiff))}`}
              </span>
            </div>
            <Progress value={totalReserves} max={calc.reservesReq} color={totalReserves >= calc.reservesReq ? T.green : T.orange} height={10} />
            <div style={{ fontSize: 11, color: reservesDiff >= 0 ? T.green : T.orange, fontWeight: 500, marginTop: 6 }}>
              {reservesDiff >= 0 ? `✓ Funded: ${fmt(reservesDiff)} surplus` : `Need ${fmt(Math.abs(reservesDiff))} more`}
            </div>
          </Card>
        </div>

        {flags.length > 0 && (
          <Note color={T.orange}>
            {flags.map((f, i) => (
              <div key={f.id} style={i > 0 ? { marginTop: 6 } : undefined}>
                {f.trust && <><strong>{f.bank}</strong> is held in {f.trustName || "a trust (name not entered)"}: the lender will want the trust documents showing the borrower can draw on it. </>}
                {f.others && <><strong>{f.bank}</strong> also lists {f.others}, who is not on the loan. Expect an access letter from them; asset-qualifier and asset-depletion programs may count only the borrower's share.</>}
              </div>
            ))}
          </Note>
        )}
        <Note color={T.blue}>
          {loanType === "Jumbo"
            ? "Jumbo: Reserves factor varies by account type. Checking/Saving 100%, Stocks/Bonds 70%, Retirement 60%, Gift 0%."
            : `${loanType}: All qualifying assets count at 100% toward reserves (Gift excluded).`}
        </Note>
        <div style={{ textAlign: "center", marginTop: 8, marginBottom: 4 }}>
          <span style={{ fontSize: 11, color: T.green, fontWeight: 500 }}>✓ All changes auto-saved</span>
        </div>
      </div>
    )}

    <GuidedNextButton />
  </>);
}
