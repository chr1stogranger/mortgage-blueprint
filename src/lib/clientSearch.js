// Finding a client by what someone types (Chris 2026-12-16: William Foster was
// on My Pipeline and not in "Find or add client"). One rule for every client
// search: the sidebar bar, My Pipeline and Create New Client.
//
// Each word typed has to be somewhere in the name, emails or phone, in any
// order: "william foster" finds "Foster, William".
import { clientStage } from "./clientStage.js";

const plain = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const wordsOf = (q) => plain(q).replace(/,/g, " ").split(/\s+/).filter(Boolean);
const digitsOf = (s) => String(s || "").replace(/\D/g, "");
const PHONE = /^[\d\s().+-]+$/;

/** Every word of `q` is in one of the parts. Nothing typed matches nothing. */
export function matchesWords(q, ...parts) {
  const words = wordsOf(q);
  if (!words.length) return false;
  const hay = parts.map(plain).join(" \n ");
  return words.every((w) => hay.includes(w));
}

/** One client against the search. A typed phone matches however it was saved. */
export function matchesClient(q, c) {
  if (!c) return false;
  if (matchesWords(q, c.name, c.email, c.coborrower_email, c.phone)) return true;
  if (!PHONE.test(String(q || "").trim())) return false;
  const typed = digitsOf(q).replace(/^1(?=\d{10}$)/, "");
  return typed.length >= 3 && digitsOf(c.phone).includes(typed);
}

/** Matching clients: names that start with the words first, then the order given. */
export function searchClients(clients, q) {
  const words = wordsOf(q);
  const rank = (c) => {
    const names = wordsOf(c.name);
    if (words.every((w) => names.some((n) => n.startsWith(w)))) return 0;
    return matchesWords(q, c.name) ? 1 : 2;
  };
  return (clients || [])
    .filter((c) => matchesClient(q, c))
    .map((c, i) => [c, rank(c), i])
    .sort((a, b) => (a[1] - b[1]) || (a[2] - b[2]))
    .map((x) => x[0]);
}

/** The clients already loaded in full first, then the rest of the book, each once. */
export function mergeBook(loaded, book) {
  const seen = new Set((loaded || []).map((c) => String(c.id)));
  return [...(loaded || []), ...(book || []).filter((c) => c?.id && !seen.has(String(c.id)))];
}

// "Doe-Smith, Jane" / "Jane M. Doe-Smith" → "jane doe-smith".
export const nameKey = (raw) => {
  let s = String(raw || '').trim().toLowerCase();
  if (s.includes(',')) { const [last, ...rest] = s.split(',').map(x => x.trim()).filter(Boolean); s = `${rest.join(' ')} ${last || ''}`; }
  const words = s.replace(/[^a-z\s-]/g, ' ').split(/\s+/).filter(Boolean);
  return words.length > 1 ? `${words[0]} ${words[words.length - 1]}` : (words[0] || '');
};

/**
 * My Pipeline's answer, indexed once for the search list.
 *   stageOf(client)  the badge the sidebar shows for them
 *   unfiled          Arive files with no Blueprint client yet, one per person
 */
export function indexPipeline(pipeline, clients) {
  const rows = [...(pipeline?.loans || []), ...(Array.isArray(pipeline?.leads) ? pipeline.leads : [])].filter(Boolean);
  const byId = new Map();
  const byName = new Map();
  for (const r of rows) {
    const id = String(r.bpClientId || "");
    const key = nameKey(r.borrower);
    if (id) { if (!byId.has(id)) byId.set(id, r); }
    else if (key && key !== "unknown" && !byName.has(key)) byName.set(key, r);
  }
  const named = new Set((clients || []).map((c) => nameKey(c.name)));
  return {
    stageOf: (c) => clientStage(byId.get(String(c.id)) || byName.get(nameKey(c.name)) || null, c.status, { answered: !!pipeline }),
    unfiled: [...byName].filter(([key]) => !named.has(key)).map(([, r]) => r),
  };
}
