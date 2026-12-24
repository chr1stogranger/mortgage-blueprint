---
name: verify
description: Check that a change to Mortgage Blueprint, PricePoint or Markets really works before calling it done - run the tests and build, open the app in a browser at desktop and phone width, look at the screenshots, and (after a merge to main) confirm the live site. Use after any code change in this repo, before every commit, and whenever asked to "verify", "test it", "check it works" or "make sure it's right".
---

# Verify a change to Mortgage Blueprint

Do every step that applies, in this order. Stop and fix at the first failure.
Report what you ran and what you saw; if a step could not be run, say so.

## 1. Tests and build (about 80 seconds)

```bash
npx vitest run        # 115 files, about 20s. All must pass.
npm run build         # about 60s (app, then the SEO pages). Must pass before any commit.
```

- Math lives in `src/lib/*.js` with a test beside it. A changed rule needs its test changed or added in the same commit; the figures in a test are the spec.
- An estimate (Compare's `calcQuickMetrics`) must equal the opened scenario's figure: change one, check both.
- A changed settlement rule: also run `npx vitest run scripts/settlement`.

## 2. Open it and look (signed out, no share link)

The calculator works signed out, so it runs in a cloud session. Calls to Ops
(`ops.realstack.app`) are refused here; `look.mjs` lists them as "not reachable" and does not count them.

```bash
npx vite --port 5174 --strictPort &          # stop it when done: kill %1
node .claude/skills/verify/look.mjs "http://localhost:5174/" /tmp/verify --click="Get started"
```

`look.mjs` opens the page at 1440 x 900 and 375 x 812, saves `desktop.png` and
`phone.png`, and prints console errors, a blank page and sideways scroll. It exits 1 on any of those.
**Read both screenshots.** A passing exit code only says nothing crashed.

- `--click="words"` clicks a button, link or text after the page loads (the first visit shows a welcome card: "Get started" closes it). `--wait=ms` changes the 4 second settle time.
- Dev-only previews, no sign-in needed: `/?quick=1` (the three-step quick start), `/?settle=1` and `/?settle=all` (the settlement statement strip and review, reading the test fixture), `/?guest=realtor` (a realtor guest's sections and tabs). Dark mode has no link (`?theme=` is ignored since 2026-12-01): pick it in Settings, Appearance, or in a Playwright script set `localStorage.bp_theme_mode = 'dark'` (with `bp_theme_light_default_v1 = '1'`) before the page loads.
- To see a scenario with numbers in it, write a short Playwright script (copy the launch and screenshot lines from `look.mjs`): type a price and ZIP into Quick Start, then screenshot the section you changed. Click with `el.evaluate(n => n.click())` when a simulated click times out on an animating element.

What cannot be seen from here: anything behind a sign-in or a share link (a loan officer's tools, My Pipeline, the Pricing tab, Changes, a borrower's shared Blueprint), live follow and presenting (needs two people), the iOS app, and anything that reads Ops. For those, the tests are the check here; say plainly that the screen itself was not seen.

## 3. What to look for

- The change itself does what was asked, with numbers in it, on a purchase and (when it applies) a refinance.
- Phone width (375): nothing cut off, overlapping or scrolling sideways; a title is never cut short.
- Both brands when a color or surface changed (Settings, Appearance, Background: Blueprint and Plaid), light and dark.
- No made-up figure where nothing was entered: a blank reads "--" or asks for the input.
- A figure shown in two places reads the same in both (top bar, the section, Compare, the PDF).
- `prefers-reduced-motion` gets the finished frame for any new motion.

## 4. After it is on main (code changes only)

`main` deploys to https://blueprint.realstack.app by itself. Follow "Verifying a deploy" in `CLAUDE.md`: wait for Vercel, reload with a cache-buster (a black screen is a stale service worker), confirm the bundle hash changed, console clean, spot-check the change, then again at phone width.

`blueprint.realstack.app` is reachable from a cloud session, so the signed-out half of this can be done with `look.mjs "https://blueprint.realstack.app/?_cb=<timestamp>"`. Signed-in screens still need a person.

Shipped SQL does not apply itself: name every new file in `migrations/` or `sql/` in the final message so it gets pasted into Supabase.

## 5. Say what happened

List each step as passed, failed (with the output) or not run (with the reason). Never write "verified" for a step that was not run.
