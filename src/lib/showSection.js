// Jump to an Overview section from inside the page (a "Work it out" link):
// open it if folded (the bp:show-section event OverviewTab listens for), then
// scroll it into view. The section may mount a frame later, so it retries.
export function showSection(id) {
  try { window.dispatchEvent(new CustomEvent("bp:show-section", { detail: { id } })); } catch { /* old browser */ }
  const go = (n) => {
    const el = document.getElementById(id);
    if (el) { el.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (n > 0) setTimeout(() => go(n - 1), 80);
  };
  setTimeout(() => go(10), 30);
}
