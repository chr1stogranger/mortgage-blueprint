// What a sheet on the Pricing tab was read from (Chris 2026-12-22: "we should
// be able to see the screenshot its pulling from"): the lender's screenshot,
// shrunk here, or the pasted text. Kept through Ops beside the file's pricing
// book (`_route=lender-sheet&borrower_id=&shot=<sheet id>`, loan officers of
// the book only) and fetched only when someone asks to see it. It shows the
// lender's price: never on a scenario, never to a client.

import { authFetch } from "../api.js";

const URL = "/api/pipeline-data?_route=lender-sheet";
export const SHOT_MAX = 880_000; // base64 characters Ops will take (it allows 900,000)

/** Canvas sizes to try, largest first: a rate table stays readable at each. */
export const SHOT_STEPS = [[1800, 0.8], [1500, 0.7], [1200, 0.62], [1000, 0.55]];

const b64 = (blob) => new Promise((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(String(r.result).split(",")[1] || "");
  r.onerror = fail;
  r.readAsDataURL(blob);
});

/** The screenshot as a JPEG small enough to keep, or null when it can't be. */
export async function imageToKeep(file) {
  try {
    const img = await createImageBitmap(file);
    for (const [side, q] of SHOT_STEPS) {
      const k = Math.min(1, side / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); // a see-through PNG would turn black
      g.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((done) => c.toBlob(done, "image/jpeg", q));
      const data = blob ? await b64(blob) : "";
      if (data && data.length <= SHOT_MAX) return { kind: "image", type: "image/jpeg", data };
    }
  } catch { /* not a picture this browser can draw */ }
  return null;
}

export const textToKeep = (text) => { const t = String(text || "").slice(0, 20000); return t.trim() ? { kind: "text", text: t } : null; };

export const saveShot = (borrowerId, sheetId, source) => authFetch(URL, { method: "PUT", body: { borrower_id: borrowerId, shot: sheetId, source } });
export const loadShot = async (borrowerId, sheetId) => (await authFetch(`${URL}&borrower_id=${borrowerId}&shot=${encodeURIComponent(sheetId)}`)).shot || null;
