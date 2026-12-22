// src/lib/compareSort.js
//
// The order the Compare tab lists its options in (Chris 2026-12-21: "biggest
// down payment to lowest, lowest payment to highest, lowest cash to close to
// highest"). Pure: the tab hands in its columns and how to read each figure.
//
// "saved" is the order the options were saved in. Every other key sorts on one
// figure; the first tap goes the way people ask for it (most down first, the
// lowest payment / cash / cost first) and a second tap on the same key flips it.

export const SORT_KEYS = [
  { key: "saved", label: "Saved order" },
  { key: "down", label: "Down payment", first: "desc" },
  { key: "net", label: "Payment", first: "asc" },
  { key: "cash", label: "Cash to close", first: "asc" },
  { key: "price", label: "Price", first: "asc" },
  { key: "rate", label: "Rate", first: "asc" },
  { key: "cost5", label: "5-yr cost", first: "asc" },
];

// Refinances compare different figures.
export const REFI_SORT_KEYS = [
  { key: "saved", label: "Saved order" },
  { key: "savings", label: "Savings", first: "desc" },
  { key: "pay", label: "Payment", first: "asc" },
  { key: "breakeven", label: "Breakeven", first: "asc" },
  { key: "closing", label: "Closing costs", first: "asc" },
  { key: "rate", label: "Rate", first: "asc" },
];

export const DEFAULT_SORT = { key: "saved", dir: "asc" };

const firstDir = (keys, key) => (keys.find(k => k.key === key) || {}).first || "asc";

// What a tap on a sort key does: a new key starts in its own direction, the
// key already in use flips. "saved" has no direction.
export function nextSort(cur, key, keys = SORT_KEYS) {
  if (key === "saved") return DEFAULT_SORT;
  if (cur && cur.key === key) return { key, dir: cur.dir === "asc" ? "desc" : "asc" };
  return { key, dir: firstDir(keys, key) };
}

// A saved pick ("net:asc") back into a sort; anything unreadable is the saved order.
export function parseSort(text, keys = SORT_KEYS) {
  const [key, dir] = String(text || "").split(":");
  if (!keys.some(k => k.key === key) || key === "saved") return DEFAULT_SORT;
  return { key, dir: dir === "desc" ? "desc" : "asc" };
}
export const sortText = s => `${s.key}:${s.dir}`;

// items in the sort's order. `getters[key](item)` reads the figure. Ties and
// "saved" keep the order handed in; an item with no figure goes last either way.
export function sortItems(items, sort, getters) {
  const get = sort && sort.key !== "saved" ? getters[sort.key] : null;
  if (!get) return items.slice();
  const sign = sort.dir === "desc" ? -1 : 1;
  const num = it => { const v = get(it); return v == null || !isFinite(v) ? null : Number(v); };
  return items.map((it, i) => ({ it, i, v: num(it) })).sort((a, b) => {
    if (a.v == null || b.v == null) return a.v == null && b.v == null ? a.i - b.i : a.v == null ? 1 : -1;
    return a.v === b.v ? a.i - b.i : sign * (a.v - b.v);
  }).map(x => x.it);
}

// "Lowest first" / "Most first": the words beside the arrow.
export function sortWord(sort) {
  if (!sort || sort.key === "saved") return "";
  return sort.dir === "asc" ? "lowest first" : "highest first";
}
