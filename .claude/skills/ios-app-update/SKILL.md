---
name: ios-app-update
description: Update the Mortgage Blueprint iPhone app on the App Store — build the latest main into the iOS binary, upload it to App Store Connect, submit it for review, and confirm it. Use when asked to "update the iPhone app", "ship the iOS app", "push a new App Store build", "release the app", or when the weekly Monday iOS release task fires. Not for web deploys (those go out automatically from main via Vercel).
---

# Update the iPhone app (Mortgage Blueprint)

The iOS app carries its own copy of the web code (Capacitor `webDir: "dist"`),
so a Vercel deploy never reaches App Store users. Getting it there takes a new
binary: build → archive → upload → submit for review → Apple approves (usually
24–48 h) → it's on the App Store automatically.

`scripts/ios-release.sh` builds and uploads; `scripts/asc.mjs` submits for review
through the App Store Connect API. No browser or Apple sign-in is needed.

Facts you need:
- App Store Connect app id `6773117288`, bundle `com.xperthome.mortgageblueprint`, team `L8MLCV6TV3`.
- Public listing: https://apps.apple.com/us/app/mortgage-blueprint/id6773117288
- Version = what users see (1.4 → 1.5). Build must always go up (7 → 8). The script picks both.
- `xcode-select` points at Command Line Tools; the script sets `DEVELOPER_DIR` to
  `/Applications/Xcode.app` itself — don't run `sudo xcode-select`.
- Logs: `~/Library/Logs/mortgage-blueprint-ios-release/`. Archives show up in Xcode → Window → Organizer.

---

## Step 1 — Is there anything to ship?

```bash
cd ~/Desktop/Projects/mortgage-blueprint && scripts/ios-release.sh --check
```

Read the last line (`RESULT: …`):

| RESULT | Meaning | What to do |
|---|---|---|
| `ready 1.5 build 8 (N changes)` | New code is waiting | Go to Step 1b. Keep the change list; it's your What's New source. |
| `nothing-to-ship` | No app changes since the last release | Stop. Report "nothing new, App Store is current at X". |
| `pending 1.5 not live yet` | Last upload is still in review, waiting for release, or rejected | Don't build. Run `node scripts/asc.mjs status` and report it. If it's been rejected, tell the user the reason; don't resubmit unasked. |
| `failed …` | Preflight broke | See Troubleshooting. |

## Step 1b — Smoke-test the real iPhone app first (5 min)

The web and the native shell run the same code but not the same way. Two bugs
that only existed in the iPhone app were caught here on 2026-10-18 (PricePoint
For Sale spun forever on "Finding active listings…"; the clock was white on
white). Never upload without this check.

```bash
cd ~/Desktop/Projects/mortgage-blueprint && scripts/ios-release.sh --sim
```

`RESULT: sim-ready …` means main is running in the iPhone 17 Pro Max simulator
on the newest iOS installed, and was still running 12 seconds after launch.
**It has to be the newest iOS** (App Review tests on it): 1.14 build 20 launched
on an iOS 26.2 simulator and was stopped at launch on iOS 27 (an app built with
the iOS 27 SDK must use the scene life cycle: `SceneDelegate.swift` and the
`UIApplicationSceneManifest` in Info.plist; never remove them). After an Xcode
update, add an iPhone 17 Pro Max simulator on the new iOS before releasing:
`xcrun simctl create "iPhone 17 Pro Max" "iPhone 17 Pro Max" <newest runtime id>`.
With the iOS Simulator tool (`attach`, then `screenshot`/`tap`), confirm:
1. Overview loads with numbers in the donut, and the clock/battery are visible at the top.
2. Tap the center **PricePoint** tab: a For Sale home card appears within ~10 s.
3. Tap **Blueprint** (center) to go back. No blank or black screens.

Anything broken → stop, fix it on main (it's a real bug for users), rerun `--sim`.

**Scheduled (unattended) runs:** the iOS Simulator tool isn't available there.
Use `xcrun simctl io <udid> screenshot` instead: check 1 from a screenshot
~15 s after launch (a fresh simulator shows the welcome card over the Overview,
which also passes). The Overview no longer has a PricePoint card (removed
2026-12-02), so for For Sale check that
`curl -s -H "Origin: https://localhost" "https://blueprint.realstack.app/api/pricepoint?city=Oakland&_cb=$RANDOM"`
answers with `access-control-allow-origin: https://localhost` and active
listings. Say in the report that the tap checks were skipped.
If the simulator tool says Xcode isn't selected, the user runs
`sudo xcode-select -s /Applications/Xcode.app/Contents/Developer` once.

## Step 2 — Build and upload (10–20 min)

```bash
cd ~/Desktop/Projects/mortgage-blueprint && scripts/ios-release.sh
```

Run it in the background (it's long) and judge it by the final `RESULT:` line, not the exit code. It:
1. makes a clean copy of `origin/main` in `.claude/worktrees/ios-release` (your
   main checkout is never touched),
2. runs `npm ci`, `npm test`, `npm run build`, `npx cap sync ios`,
3. checks the Supabase keys got baked into the bundle,
4. bumps version + build, archives with Xcode, checks the archive's numbers,
5. uploads to App Store Connect,
6. commits `iOS release X (build N)` to main and pushes it.

Success = `RESULT: uploaded 1.5 build 8 …`. Anything else: Troubleshooting.
A dry run that stops before uploading: `scripts/ios-release.sh --build-only`.

## Step 3 — Submit for review (App Store Connect API, no browser)

Apple processes the upload for 5–30 min first. Everything here goes through
`scripts/asc.mjs` with the API key, so no Chrome and no Apple sign-in. (Chrome
sessions kept expiring on 2026-10-19; don't go back to the website unless the
API is down.)

1. Write the **What's New** text to a scratch file: 3–5 short bullets in plain
   words for borrowers/agents, written from the `--check` change list. Lead with
   the biggest user-facing features, skip internal/SEO/a11y plumbing, end with
   "Performance and polish fixes throughout." No emojis.
2. `node scripts/asc.mjs prepare <version> <build> <notes.txt>` creates the
   version (or reuses it), attaches the build, sets What's New, and sets
   "release automatically after approval". If it says the build isn't VALID
   yet, it's still processing: wait 5 min and rerun (up to ~45 min).
3. Only when the screenshots were refreshed (see below):
   `node scripts/asc.mjs screenshots <version> app-store-screenshots/screenshot-*.png`
   (it replaces the iPhone 6.9" set in that order).
4. `node scripts/asc.mjs submit <version>`.

**After a rejection** (`status` shows `REJECTED`): Apple's reason is only on the
App Review page in App Store Connect (the API has no review messages), so read
it there in the user's Chrome. Fix it on main, upload the next build under the
same version (`scripts/ios-release.sh --sim --force --version <version>`, then
without `--sim`), `prepare <version> <new build> <notes.txt>`, then `submit
<version>`: it finds the rejected submission, marks its item resolved and sends
that same submission again. No withdraw is needed.

Description, keywords, privacy answers and screenshots carry over from the last
version, so don't touch them.

**Screenshots:** refresh them only when the app's look or headline features
changed a lot (last refresh: 1.15, 2027-01-01). Show the user the new set next to
the old one before uploading. The set lives in `app-store-screenshots/`
(1290×2796, captions in `scripts/app-store-shots.py`, real simulator captures in
`app-store-screenshots/raw/`). To refresh: capture with
`xcrun simctl io <udid> screenshot` from the `--sim` build (hide the "On this
page" pill first: tap it → Hide), drop them into `raw/`, run
`python3 scripts/app-store-shots.py`. Keep a single iPhone set (6.9"); Apple
scales it to smaller iPhones. An older 6.5" set would override it on those.

## Replacing a build that's already waiting for review

When a fix has to go into the version that is still in Apple's queue (2026-12-01:
1.10 build 15 was waiting for review with a bug that dropped people out of the
live room), don't stack a new version on it. Swap the build:

1. `scripts/ios-release.sh --sim --force --version <same version>`, smoke-test as in Step 1b.
2. `scripts/ios-release.sh --force --version <same version>` uploads the next build
   number under the same version. The submission is untouched so far.
3. Wait until the new build is VALID, so the old one keeps its place until the
   replacement is ready.
4. `node scripts/asc.mjs withdraw <version>` pulls the version out of review
   (it shows `DEVELOPER_REJECTED`, which is Apple's name for "withdrawn by you").
   **Christo runs this one himself or approves it first**: it gives up the
   version's place in the queue, and Claude's permission system refuses it.
5. `prepare <version> <new build> <notes.txt>` then `submit <version>`, and Step 4.

Before telling anyone "the app has this bug", check which version is actually
live: `--check` prints live vs. in-review.

## Step 4 — Confirm it's updated

Confirm each, and report what you actually saw:
- `node scripts/asc.mjs status` shows the new version as `WAITING_FOR_REVIEW`
  (or `IN_REVIEW`). That's "submitted", so you're done for today.
- `git log -1 origin/main` is the `iOS release X (build N)` commit.
- After Apple approves (1–2 days), the public App Store shows it:
  ```bash
  curl -s "https://itunes.apple.com/lookup?bundleId=com.xperthome.mortgageblueprint&country=us&_cb=$RANDOM" | python3 -c "import json,sys;r=json.load(sys.stdin)['results'][0];print(r['version'],r['currentVersionReleaseDate'])"
  ```
  The next `--check` also reports `pending` until this flips, then `ready`/`nothing-to-ship`.

Final report: version + build, what's in it (the What's New bullets), status in
App Store Connect, and anything that needs the user (rejection, sign-in, etc.).

---

## Troubleshooting

- **`.env.production.local missing`** — the app would ship without sync/maps.
  Christo pulls it from Vercel; don't build without it.
- **`npm test failed`** — main is broken; don't ship. Report the failing test.
- **`xcodebuild archive failed` with signing / "No Account"** — Xcode → Settings →
  Accounts: the Apple ID must be signed in (user does this). Then rerun.
- **`upload failed` with "PLA Update available"** (often alongside `No signing
  certificate "iOS Distribution" found`) — Apple updated the Developer Program
  License Agreement and blocks uploads, new versions and cert creation until
  it's accepted. Same cause as an "Agreement Update" pop-up in App Store
  Connect. The account holder (Christo) accepts it at
  https://developer.apple.com/account — never click Agree on his behalf. Then
  rerun Step 2 (nothing was committed, so it rebuilds the same version).
- **`You do not have required contracts`** right after accepting a new agreement —
  App Store Connect lags the developer site (its yellow banner stays up); it took
  over an hour on 2026-10-18. Wait and retry; nothing to click.
- **`Failed to Use Accounts`** — Xcode's Apple ID session expired (signing out of
  Apple sites can do it). User: Xcode → Settings → Accounts → sign in again.
- **`upload failed` "bundle version must be higher" / redundant binary** — that build
  number was already uploaded (e.g. an earlier run uploaded but didn't push its
  commit). Rerun with the next build: edit `CURRENT_PROJECT_VERSION` on main, or
  pass `--force` after bumping.
- **Version-bump commit didn't push** — upload is fine; push from
  `.claude/worktrees/ios-release` (`git push origin HEAD:main`).
- **Build missing in App Store Connect after 45 min** — check the user's email for
  an Apple "ITMS-…" rejection of the binary; report it.
- **App on the phone still looks old after approval** — delete the app, reinstall
  from the App Store (WKWebView caches hard).

## Doing it by hand (Christo, no Claude)

1. Open **Terminal**, paste, press Return, wait for the `RESULT:` line:
   `cd ~/Desktop/Projects/mortgage-blueprint && scripts/ios-release.sh`
2. Wait ~15 min for Apple's processing email.
3. appstoreconnect.apple.com → My Apps → Mortgage Blueprint → Step 3 above.
