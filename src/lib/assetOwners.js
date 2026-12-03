// Whose name an asset account is in (Chris 2026-12-03, after a run-through
// with Gina): the Owner menu lists the Team tab's borrowers by name, never
// "Borrower" / "Co-Borrower". The stored values stay the old ones, so saved
// files, the Arive prefill and the Fannie 3.4 import keep working:
//   "Borrower" = borrower 1, "Co-Borrower" = borrower 2, "Borrower 3"... ,
//   "Joint" = all of them together, "Trust" = held in a trust (a.trustName).
// People on the statement who are not on the loan go in a.otherHolders.

const SLOT_VALUE = (n) => (n === 1 ? "Borrower" : n === 2 ? "Co-Borrower" : `Borrower ${n}`);

export function ownerSlot(value) {
  if (value === "Borrower") return 1;
  if (value === "Co-Borrower") return 2;
  const m = /^Borrower (\d+)$/.exec(String(value || ""));
  return m ? Number(m[1]) : 0;
}

/** "Doe-Smith, Jane" → "Jane Doe-Smith"; anything else trimmed. */
export function firstLast(name) {
  const s = String(name || "").trim();
  if (!s.includes(",")) return s;
  const [last, ...rest] = s.split(",").map((x) => x.trim()).filter(Boolean);
  return rest.length ? `${rest.join(" ")} ${last}` : (last || "");
}

/**
 * The people on the loan, by borrower number, from the Team tab's Borrowers
 * (Chris 2026-12-03): borrower 1 is the client record, borrower 2 the Team
 * tab's Co-Borrower. A name typed on the Income tab fills in only where the
 * Team tab has none (and for a third or fourth borrower).
 */
export function loanPeople({ borrowerNames = {}, numBorrowers = 1, clientName = "", coBorrowerName = "" } = {}) {
  const typed = (n) => String(borrowerNames?.[n] || "").trim();
  const team = { 1: firstLast(clientName), 2: String(coBorrowerName || "").trim() };
  let count = Math.max(1, Number(numBorrowers) || 1);
  if (team[2]) count = Math.max(count, 2);
  for (const k of Object.keys(borrowerNames || {})) if (typed(Number(k))) count = Math.max(count, Number(k));
  const out = [];
  for (let n = 1; n <= count; n++) {
    const name = team[n] || typed(n);
    out.push({ n, name: name || `Borrower ${n} (no name yet)`, named: !!name });
  }
  return out;
}

const firstName = (p) => (p.named ? p.name.split(/\s+/)[0] : `Borrower ${p.n}`);

/** Owner menu options for an asset row, by name. Keeps a saved value the roster no longer has. */
export function ownerOptions(people, current = "") {
  const opts = people.map((p) => ({ value: SLOT_VALUE(p.n), label: p.name }));
  if (people.length >= 2) opts.push({ value: "Joint", label: `Joint: ${people.map(firstName).join(" & ")}` });
  else opts.push({ value: "Joint", label: "Joint account" });
  opts.push({ value: "Trust", label: "A trust" });
  if (current && !opts.some((o) => o.value === current)) {
    const n = ownerSlot(current);
    opts.push({ value: current, label: n ? `Borrower ${n} (not on this loan)` : current });
  }
  return [{ value: "", label: "—" }, ...opts];
}

/**
 * Owner menu for a debt, by name (Chris 2026-12-03). Debts store "Joint",
 * "Borrower 1", "Borrower 2"... (the Fannie 3.4 import writes the same), so
 * only the labels change. Keeps a saved value the roster no longer has.
 */
export function debtOwnerOptions(people, current = "") {
  const opts = [
    { value: "Joint", label: people.length >= 2 ? `Joint: ${people.map(firstName).join(" & ")}` : "Joint" },
    ...people.map((p) => ({ value: `Borrower ${p.n}`, label: p.name })),
  ];
  if (current && !opts.some((o) => o.value === current)) opts.push({ value: current, label: `${current} (not on this loan)` });
  return opts;
}

/** The account's owner in words, for notes. */
export function ownerLabel(asset, people) {
  const v = asset?.owner || "";
  if (v === "Trust") return String(asset?.trustName || "").trim() || "a trust";
  if (v === "Joint") return people.length >= 2 ? people.map(firstName).join(" & ") : "joint";
  const p = people.find((x) => x.n === ownerSlot(v));
  return p ? p.name : "";
}

/** Accounts that need a word with the lender: a trust, or someone on it who isn't on the loan. */
export function assetFlags(assets) {
  const out = [];
  for (const a of assets || []) {
    const others = String(a?.otherHolders || "").trim();
    const trust = a?.owner === "Trust";
    if (!others && !trust) continue;
    out.push({ id: a.id, bank: String(a.bank || "").trim() || "An account", others, trust, trustName: String(a.trustName || "").trim() });
  }
  return out;
}
