// Whose book this is (Chris 2026-12-11).
//
// An assistant or processor can work for more than one loan officer: Gina works
// in Chris's book and Kim's, and either of her sign-ins opens both. A "book" is
// an Ops workspace. Ops decides who may open one (tenant_members) and answers
// every call for the book named in X-Tenant-Id, or the person's own when none
// is named or they do not belong to it. Nothing here grants access.
//
// - The pick is PER TAB (sessionStorage), so Kim's book in one tab never turns
//   another tab into it. The last book picked by hand is where a new tab starts.
// - Switching always reloads the page: no client, scenario or save of one book
//   is in memory when the other opens.
// - What this device remembers about a book (last client, recents, pins, the
//   loan officer on the numbers) is kept apart per book (`bookKey`).
// - Books the person only has support access to (role `manager`) are not offered.

export const LEGACY_BOOK_ID = "784a8ac9-23ca-4cf5-916a-35d9eee05563"; // Chris's book: the plain device keys are its
const TAB_KEY = "bp_book";
const LAST_KEY = "bp_book_last";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SUPPORT_ROLES = ["loa", "processor"];

export const cleanBookId = (v) => (UUID.test(String(v || "").trim()) ? String(v).trim().toLowerCase() : "");

const store = (area) => ({
  get: (k) => { try { return area().getItem(k) || ""; } catch { return ""; } },
  set: (k, v) => { try { v ? area().setItem(k, v) : area().removeItem(k); } catch { /* private mode */ } },
});
const tab = store(() => sessionStorage);
const device = store(() => localStorage);

/** The book this tab has open, '' = the person's own default. */
export const pickedBook = () => cleanBookId(tab.get(TAB_KEY));

/** Remember the pick. `byHand` also makes it where new tabs start. */
export function pickBook(id, { byHand = false } = {}) {
  const clean = cleanBookId(id);
  tab.set(TAB_KEY, clean);
  if (byHand || !clean) device.set(LAST_KEY, clean);
  return pickedBook() === clean;
}

/** At startup: ?book=<id> on the link wins, then this tab's pick, then the last one. */
export function startBook() {
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.has("book")) {
      const id = cleanBookId(u.searchParams.get("book"));
      u.searchParams.delete("book");
      window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
      if (id) { pickBook(id); return; }
    }
  } catch { /* no window */ }
  if (!pickedBook()) tab.set(TAB_KEY, cleanBookId(device.get(LAST_KEY)));
}

/** The header that names the book, for every Ops call about its clients. */
export function bookHeader() {
  const id = pickedBook();
  return id ? { "X-Tenant-Id": id } : {};
}

/** A device key for the open book. Chris's book and one-book people keep the plain key. */
export function bookKey(key, id = pickedBook()) {
  return id && id !== LEGACY_BOOK_ID ? `${key}:${id}` : key;
}

/** True while the open book is not the one the built-in contact belongs to. */
export const inOtherBook = () => { const id = pickedBook(); return !!id && id !== LEGACY_BOOK_ID; };

const firstName = (n) => String(n || "").trim().split(/\s+/)[0] || "";
const possessive = (n) => (n ? `${n}'s book` : "");

/** Pure: Ops' workspaces answer → the books this person works in, named by their loan officer. */
export function booksFrom(answer) {
  const working = (answer?.workspaces || []).filter((w) => w?.id && w.role !== "manager");
  const nameOf = (w) => w.owner?.name || String(w.name || "").split(" — ")[0].trim();
  const firsts = working.map((w) => firstName(nameOf(w)).toLowerCase());
  return working.map((w, i) => {
    const full = nameOf(w);
    const clash = firsts.filter((f) => f === firsts[i]).length > 1;
    return {
      id: w.id, role: w.role || "", active: w.id === answer.active,
      name: full, lo: String(w.owner?.lo || "").toLowerCase(),
      label: w.role === "owner" ? "My book" : possessive(clash ? full : firstName(full)) || "This book",
    };
  });
}

/**
 * Pure: what to do once Ops has said which book it is answering for.
 *   keep   nothing to do
 *   reset  the pick is not a book they work in: forget it and reload
 *   pin    two books and none picked: hold the one Ops chose (reload only when
 *          its device keys differ from the plain ones already read)
 */
export function settleBook(answer, picked) {
  const books = booksFrom(answer);
  const active = books.find((b) => b.active) || null;
  if (picked) {
    if (!active || active.id !== picked) return { action: "reset" };
    return { action: "keep" };
  }
  if (books.length > 1 && active) return { action: "pin", id: active.id, reload: active.id !== LEGACY_BOOK_ID };
  return { action: "keep" };
}

/**
 * Pure: whose name goes on the numbers. An assistant or processor is never the
 * loan officer of a file, so the book's officer is. Anyone else is themselves.
 */
export function loanOfficerOf(book) {
  if (!book || !SUPPORT_ROLES.includes(book.role) || !book.lo) return null;
  return { name: book.name, email: book.lo };
}

/** Where a switch lands: the app's front page, plus whatever the caller needs opened. */
export function bookUrl(params = {}) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
  const s = q.toString();
  return s ? `/?${s}` : "/";
}

startBook();
