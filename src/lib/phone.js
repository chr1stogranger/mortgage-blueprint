// A US phone number the way people read it: (415) 987-8489. Anything that is
// not ten digits (or eleven with a leading 1), or that has words in it
// ("415 555 0100 ext 4", "415 555 0100 · sam@x.com"), comes back as typed.
export function fmtPhone(p) {
  const raw = String(p || "");
  if (/[^\d\s().+-]/.test(raw)) return raw;
  const d = raw.replace(/\D/g, "");
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  if (d.length === 11 && d[0] === "1") return `(${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
  return raw;
}

/** (415) 555-2671 as it is typed; anything that is not a US number is left alone. */
export function typePhone(v) {
  const raw = String(v || "");
  if (/[^\d\s().+-]/.test(raw)) return raw.slice(0, 30);
  let d = raw.replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  if (d.length > 10) return raw.slice(0, 30);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

// The typed text formatted, and where the caret goes so it stays after the
// same digit when a bracket or dash lands in front of it.
export function phoneEdit(input, caret = String(input ?? "").length) {
  const raw = String(input ?? "");
  const text = typePhone(raw);
  if (text === raw) return { text, caret };
  if (caret >= raw.length) return { text, caret: text.length };
  const count = (s) => s.replace(/\D/g, "").length;
  const dropped = count(raw) - count(text);   // a leading 1
  const keep = Math.max(0, count(raw.slice(0, caret)) - dropped);
  let pos = 0, seen = 0;
  while (pos < text.length && seen < keep) { if (/\d/.test(text[pos])) seen++; pos++; }
  return { text, caret: pos };
}

/** For a phone <input onChange> event: the formatted text and caret (see restoreCaret in liveComma.js). */
export function livePhone(e) {
  const el = e.target;
  return phoneEdit(el.value, el.selectionStart ?? el.value.length);
}
