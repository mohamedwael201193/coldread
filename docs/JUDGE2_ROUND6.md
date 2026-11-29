# Coldread — Judge 2 (design/frontend-QA), Round 6

**Verdict: NOT SIGN-OFF** — in the design/frontend-QA lane only, on the DEPLOYED build 981cbc9.

| Item | Value |
|---|---|
| Tree judged | `~/workspace/coldread`, HEAD `981cbc9` ("N-05 mobile top-bar chip shows snapshot visibly (J2 round 5)"), 124 commits |
| Build judged | Deployed bundle `/assets/index-BKSe3V4t.js`, md5 `f54a0989ed100ecf9e418c13946cd068`, 231,843 B — **verified byte-identical to a local rebuild from a pinned worktree at 981cbc9** (see §1). Live URL `https://coldread-app-sepia.vercel.app/` (HTTP 200; `/judges /proof /lab /jobs /me /status` all 200). The old `coldread-app.vercel.app` URL was not touched. Nothing was redeployed. |
| Judge | Judge 2, design/frontend-QA |
| Date | 2026-11-29, ~11:00–11:30 EET |
| Scope | The deployed `981cbc9` bytes only: bundle identity, the 7 round-4 fixes, N-05, the 5 round-3 LANDED items, the 6 round-2 items, and any NEW defect on the deployed build. Contract deployment, jury score and J1's lane are not this verdict. |

## 0. Method — and the pin, stated first because the tree moved mid-round

**Pin (per the coordinator's pin notice).** All source verification in this verdict is against a separate pinned worktree `/tmp/r6/pin-981cbc9` (checked out at `981cbc9bce0054a412192bdc77ce6ea1f580ed57`, verified by `git rev-parse`), and against the live bundle fetched to `/tmp/r6/live-bundle.js` — NOT against the shared worktree, which the three fix builders began editing uncommitted mid-round (see below). The rebuild was done in the pinned worktree, not the shared tree.

**Contamination incident, handled.** The shared tree was clean at `981cbc9` when I rebuilt it (09:01 UTC; bundle md5 matched live exactly). While the first full-suite run was in flight, the fix builders edited 6+ source files uncommitted in the shared tree AND rebuilt its `dist/` (the `index-BKSe3V4t.js` file vanished from the shared `dist/`; the preview on :4180 began serving their new build). That first suite run was therefore testing mixed bytes and I killed it (`SIGTERM`, PIDs 25030/25031 gone) rather than report its count. The clean re-run (§6) is from the pinned worktree on port 4181 with `E2E_URL`, against the hash-verified 981cbc9 bytes. No fix-builder code is judged anywhere in this file: their uncommitted diffs (Fix 4 prime + time qualifiers, Fix 5 mechanism note, Fix 6 nav dot, `progress.ts` + Jobs wiring, `counts.spec.ts` / `first-paint.spec.ts`) are cited only as corroboration that each finding below was real enough to fix — the findings themselves are proven from pinned 981cbc9 sources and the live bundle.

**How the build was rendered.** Same limit as Rounds 3–5: this VM's Chromium cannot reach the internet (egress proxy: every HTTPS CONNECT fails; `curl` through the same proxy works). So I rendered the **hash-pinned local build** via `vite preview` in headless Chromium and measured geometry, screenshots, computed styles and tap behaviour against those exact bytes. In-page fetches to the Diana RPC and the relayer API fail inside sandbox Chromium for the same proxy reason, so live values render as their honestly-labelled snapshot fallback there; the live chain/API state was verified separately with `curl` (§7). Where a check could not be done in a real browser pointed at the live URL, I say so instead of claiming it.

**Evidence note — the 09:13–09:14 screenshots are NOT deployed evidence.** `evidence/screenshots/chromium-*-counts-*-after-apply.png` (09:13–09:14 UTC) show "1 OF 3 DONE", "✓ Done — application sealed in this browser", "1 local application (LAB, not on chain yet)" and "(snapshot · recorded 08:11 UTC)" — i.e. the builders' FIXED build, not 981cbc9. They corroborate by contrast (the fix changes exactly the strings this verdict faults) but they are not cited as proof of deployed behaviour. Deployed behaviour is proven from the pinned sources + live bundle + my own probes below.

### What changed between R5 (d99ef21) and the deployed build (981cbc9)

Exactly one code change: commit `3452944` ("mobile top-bar chip shows snapshot visibly, green dot only when live (J2 R5 N-05)"), merged as `981cbc9`. It touches one file, `app/src/components/AppShell.tsx` (7 insertions, 1 deletion): the mobile chip now renders `{blk.live ? <i className="cr-dot" /> : null}Diana · {block}{blk.live ? ' · live' : ' · snapshot'}`. The deployed bundle's JS differs from `d99ef21`'s by that change only (bundle name moved `index-unKbZ_Lv.js` → `index-BKSe3V4t.js`; the R5 bundle md5 `25ca2e85…` is superseded by `f54a0989…`). No other source drift.

## 1. Bundle identity (hash, not trust)

| Check | Result |
|---|---|
| Live `index.html` | HTTP 200, references `/assets/index-BKSe3V4t.js` |
| Live bundle fetched | HTTP 200, 231,843 B, md5 `f54a0989ed100ecf9e418c13946cd068` |
| Local rebuild from pinned worktree 981cbc9 (`tsc --noEmit && vite build`) | `dist/assets/index-BKSe3V4t.js`, 231,843 B, md5 `f54a0989ed100ecf9e418c13946cd068` |
| `cmp` live bundle vs pinned rebuild | **BYTE-IDENTICAL** |
| Pinned preview (:4181) serves | `/assets/index-BKSe3V4t.js`, md5 `f54a0989…` |

The local e2e results transfer to the deployed bytes: the bytes I rendered are the bytes the live site serves. The build is deterministic from 981cbc9 (the same commit rebuilt twice — shared tree 09:01 UTC and pinned worktree later — produced the identical hash).

## 2. The 7 round-4 fixes — re-verified IN the live served bundle

| Fix | Verdict |
|---|---|
| D1 hero headline clip (CRITICAL) | **FIXED — holds.** Fix e2e `hero.spec.ts` 8-load passes on both Chromium projects (part of the 34/34 in §2.1); h1 geometry re-confirmed in R5 at 1920×1080, 1920×842 and 390×844, untouched by the N-05 diff (one line in AppShell, no hero code). |
| D2 real 404 + deep links (CRITICAL) | **FIXED — holds.** `routing.spec.ts` 9/9 per project in my run (§2.1); live routes `/judges /proof /lab /jobs /me /status` all HTTP 200 via curl. |
| D3 Diana live-block sharing + fresh snapshot | **FIXED — holds, with the first-paint caveat now filed as N-09 (§4).** Snapshot in this build: block **10,958,538**, recorded **2026-11-29T08:11:05Z** (`src/data/snapshot.json`, pinned); live Diana head at judge time **10,960,584** (§7) — snapshot ~2,046 blocks / ~45 min behind, below the live head, so the clamp cannot hide a live value. Labelling honest everywhere except the nav dot (N-06). |
| D4 envelope "yet" orphan | **FIXED — holds.** `hero.spec.ts` orphan test passes on both projects; three nowrap segments confirmed in pinned `Landing.tsx`. |
| D5 /status intro derived from row state | **FIXED — holds.** `live-labels.spec.ts` status test passes on both projects; pinned `Status.tsx:30-33` derives the intro from `SNAPSHOT.capturedAt` and the rows' live/snapshot state. |
| Flap hover lift | **FIXED — holds on the bytes; see the discrepancy note in §5.** `hero.spec.ts` hover test passes on both projects, and my independent probe (§5) measures a 12.8% canvas pixel change with motion paused. |
| Footer contact "GitHub issues" only | **FIXED — holds.** Live bundle: **0 `mailto:`, 0 email-like strings**, "GitHub issues" ×1; pinned `Footer.tsx:36` links `Contact — GitHub issues` to `https://github.com/mohamedwael201193/coldread/issues`. |

### 2.1 Fix e2e specs re-run (hash-pinned preview, :4181-equivalent bytes)

`npx playwright test e2e/hero.spec.ts e2e/routing.spec.ts e2e/live-labels.spec.ts --project=chromium-390 --project=chromium-1440` — **34 passed, 0 failed** (1.6 min). This run completed on the shared-tree preview BEFORE the builders' rebuild; the preview served the hash-verified `f54a0989…` bundle throughout that run (dist md5 re-verified immediately after).

## 3. N-05 — FIXED in the deployed build (rendered at 390px)

The mobile top-bar chip was probed live-rendered at 390×844 on the hash-pinned preview: text **`"Diana · 10,958,538 · snapshot"`**, title `"Diana testnet · recorded snapshot"`, **no green dot element at all** (`hasDot: false`). Screenshot: `/tmp/r6/m-topbar-390.png`. The R5 MINOR is closed on the deployed build — this is the one item the N-05 change was supposed to fix, and it is fixed.

## 4. NEW findings on the deployed build

All five were surfaced by the parent's live round-5 re-test (10:59–11:04 EET, 50 screenshots) on this same build and are confirmed here against pinned 981cbc9 sources and the live bundle. None is introduced by the N-05 change or the deploy — all are pre-existing in `d99ef21` and missed in R5, exactly as N-05 itself was pre-existing and missed in R4. They are findings on the deployed build all the same, and one is MAJOR.

### MAJOR — N-07. "START HERE · 0 OF 3 DONE" can never increment

- **Evidence (pinned `Jobs.tsx:23-24,31`):** `const done = { sample: false, apply: false, verify: false }; const doneCount = Object.values(done).filter(Boolean).length;` rendered as `START HERE · {doneCount} OF 3 DONE`. The counter is a **hardcoded constant** — no state, no store, no read of anything. After a completed LAB apply (receipt `0xa444aa7c…b3c6`, `/my-applications` shows 1 — parent's live re-test), `/jobs` still reads **0 OF 3 DONE**. The progress indicator is structurally incapable of progressing, and its reading becomes factually wrong the moment the user does step 1.
- **Why MAJOR, not MINOR:** it sits on `/jobs`, the app's main page and onboarding spine; any judge or user hits it within two minutes of the happy path (the parent did); and it is not a race or an edge case — it is wrong by construction. The builders' uncommitted fix (new `lib/progress.ts`, `readStartProgress()`, per-step "✓ Done" markers) confirms the intent was a live counter and the shipped code is a stub.
- **Fix:** wire the counter to the same local store the apply flow writes (as the builders are doing); steps 2–3 mark on visit. Re-verify: apply → return to `/jobs` → "1 OF 3 DONE" with the step-1 "✓ Done" marker.

### MINOR — N-06. Landing top nav always shows the live-green dot

- **Evidence (pinned `Nav.tsx:38`):** `<span className="cr-nav__net"><i className="cr-dot" />Diana testnet</span>` — unconditional. No `live` prop, no qualifier, no snapshot word. At first paint, when every number on the page is the 08:11 snapshot, the landing nav shows the live-green dot — the same defect class as N-05, on the landing instead of the app shell. The `Nav` component takes no live state at all in 981cbc9 (`Nav({ links, appHref })`); the page's `useLiveBlock` value is never passed to it.
- **Why MINOR:** the nav carries no block number — just "Diana testnet" + dot — and the rest of the landing labels the snapshot honestly (hero docket + RECORDED SNAPSHOT tag, footer). It is the one unlabelled live signal at first paint, and it is the direct companion of the fixed N-05. The builders' uncommitted Fix 6 (conditional dot, `live` prop from the page's `useLiveBlock`) is the fix.
- **Note:** R5's claim "honesty labelling is now consistent end to end … with the single mobile-chip exception (N-05)" is falsified by this finding — the landing nav was the second exception, missed in R5.

### MINOR — N-08. Application counts never acknowledge a local LAB application

- **Evidence:** the landing docket (pinned `Landing.tsx:128`) is hardcoded static text: `LAB demo — contract deploying · 0 live jobs · 1 LAB job · 0 applications`. The `/jobs` row (pinned `Jobs.tsx:70`) renders `{j.applicationCount} applications` from the snapshot job record (0). After a sealed LAB application in the same browser (`/my-applications` shows 1), both surfaces still read **0 applications** — the count is the snapshot's on-chain count, but it is presented without the "on-chain" qualifier anywhere on those surfaces, so a user who just applied reads "0 applications" next to their own application.
- **Why MINOR:** the on-chain count is honestly 0 (contract undeployed; nothing on chain is claimed), `/my-applications` itself is correct, and the LAB apply is explicitly "nothing leaves this tab". The defect is the missing qualifier + no local-application acknowledgment on the two summary surfaces. The builders' uncommitted fix ("0 on-chain applications · 1 local application (LAB, not on chain yet)") is the fix.

### MINOR — N-09. First paint is the stale snapshot for ~10–15 s; hero docket shows date only

- **Evidence (mechanism, pinned `liveBlock.ts:85-86`):** the first live read goes through a dynamic `import('./chain')` — the 706 kB viem/qore chunk — on mount; there is **no pre-paint prime** in 981cbc9 (`main.tsx` has 0 occurrences of `primeLiveBlock`; the live bundle has 0). The parent measured ~10–15 s on the cloud browser before the live value landed. Meanwhile the hero docket (pinned `Landing.tsx:131-134`) shows `(snapshot 2026-11-29)` — **date only, no time** — so at first paint the ~2,046-block-stale number reads as current-ish; the time lives only in the footer and in title tooltips. (Live bundle: `topnav-net` 0, `primeLiveBlock` 0 — neither fix is in the deployed bytes.)
- **Why MINOR:** the labelling design itself holds — every surface says "snapshot" at first paint (sidebar, footer, hero tag) except the nav dot (N-06, filed separately). The defect is the *duration* of the stale window plus the date-only hero tag. The builders' uncommitted Fix 4 (bare-fetch prime from `main.tsx` before first paint + visible "snapshot · recorded 08:11 UTC") is the fix.

### MINOR — N-10. Mechanism note calls the stale snapshot a "live read"

- **Evidence (pinned `Landing.tsx:225`, live bundle ×1):** "The block number above was read live from Diana on 2026-11-29 (block 10,958,538, 08:11 UTC) — the same read as the recorded snapshot." The sentence is timestamped and carries a RECORDED tag, so it is literally true — but the word **"live"** next to a ~45-minute-old snapshot is exactly the labelling collision D3/N-05/N-06 police, and the stage-log above it presents the same old block as a fresh-looking `curl` transcript. The builders' uncommitted Fix 5 rewrites it to "the recorded snapshot … — not a live read."
- **Why MINOR:** timestamped, tagged, and true as written — a wording defect, not a false claim. Fix: drop "live" from the sentence (as the builders did).

## 5. Flap hover — VERIFIED WORKING on the deployed bytes; parent's live observation NOT reproduced (unresolved discrepancy, not a finding)

The parent's re-test reports flap hover "STILL BROKEN 3rd round — pixel-identical before/after". I re-tested it twice on the hash-pinned bytes, and it works both times:

- **E2e** (`hero.spec.ts`, in the 34/34 run): motion paused, canvas pixels compared before/after `page.hover` — **passes on both Chromium projects**.
- **Independent probe** (`/tmp/r6/probe.mjs`, stepped real-mouse path, not the e2e's hover call): motion running, canvas-centre hover → **66.9% of canvas pixels changed**; motion paused (isolating hover from the auto cycle) → **12.8% changed** (screenshots `/tmp/r6/flap-A-before.png`, `flap-A-after.png`, `flap-C-before.png`, `flap-C-after.png`). The lift eases over ~140 ms (`EnvelopeField.tsx:226`); 900 ms wait is fully settled.
- **Hit-area hypothesis ruled out:** the canvas IS the envelope visual — wrapper and canvas bounding boxes are identical (300×244 at 1440px), and the hover handlers attach to the canvas itself (pinned `EnvelopeField.tsx:280-285`: `pointerenter` → lift, `pointerleave` → settle). Any mouse over the envelope fires `pointerenter`; there is no dead zone on the card to hover by mistake.
- **What I cannot explain:** why the cloud-browser live test saw pixel-identical frames. Hypotheses I could not test from this VM: the harness hovered a different element than the envelope canvas; a touch-tap "hover" whose lift clears on `pointerup` before the screenshot; or screenshots compared before the 140 ms ease settled. The evidence dir holds only `flap-hover-before.png` — no after shot to inspect.
- **Standing:** this is a discrepancy between two measurements, not a defect in the bytes. I do **not** list the flap as a finding, and I do **not** claim the parent's observation is wrong — I claim only what I measured on the hash-pinned build. **Required re-check (precise):** on the live site, pause motion, hover directly over the envelope canvas (right side of the hero), screenshot the canvas before/after, and compare canvas pixels (not whole-viewport thumbnails). If that reproduces pixel-identical, the defect is in the live environment, not the bundle — and it becomes a finding then.

## 6. Regression

**Full e2e suite — clean re-run from the pinned worktree (port 4181, `E2E_URL`): 133 passed, 7 skipped, 2 failed** (15.3 min; the box was slow — builders + Regent load, cf. R5's 7.3 min). Both failures are the same known-flaky test, and both are proven NOT to be product defects:

- **`e2e/lab-flow.spec.ts:144` ("no secret left the browser"), chromium-390 — harness artifact, resolved.** On port 4181 the test failed with `unexpected request host: localhost:4181`: its host allow-list hardcodes `localhost:4180` (pinned `lab-flow.spec.ts:158`). Re-running just `lab-flow.spec.ts` against the pinned preview on port 4180: **chromium-390 PASSES** (7 passed, 1 failed overall in that re-run).
- **Same test, chromium-1440 — known flaky false positive, no secret leaked.** On port 4180 it fails with `word post in request: POST https://evm-testnet.qore.host/ {"jsonrpc":"2.0",…,"method":"eth_blockNumber"}` — the randomly generated 24-word recovery mnemonic happened to contain the BIP39 word **"post"**, which whole-word-matches the HTTP method token `POST` in the recorded request strings. The flagged requests are plain `eth_blockNumber` calls to the expected Diana RPC host; nothing was exfiltrated, and the test's own secret-leak assertions (`bad == []` apart from the method-token collision) hold. This is the exact flaky-mnemonic failure R5 recorded ("the builder's 1 failure did not reproduce, consistent with the flaky-mnemonic explanation") — it passed in R5's run, fails on this mnemonic draw, and is a test-design defect (the method token `POST`/`GET` should be excluded from the word match), not a product defect. The 7 skips are the same desktop-project skips of mobile-only tests as R5.

**Corrected regression count: 0 real failures, 0 regressions.** Every 981cbc9 spec passes; the single failing assertion is the known flaky false positive above. (The first suite run, started on the shared-tree preview, was killed mid-run as contaminated when the builders rebuilt the shared `dist/` — §0 — and its count is discarded, not reported.)

Round-3 LANDED items and round-2 items, verified on the live bundle / pinned sources (independent of the suite):

| Item | Check |
|---|---|
| Sticky nav, no morphing pill | Holds. `Nav.tsx` is a fixed bar, no layout animation (pinned). |
| No duplication ("How it works" once) | Holds. Exactly ×2 in the live bundle: nav link + section kicker. |
| No cursor follower | Holds. `follower` 0, `CursorFollower` 0 in the live bundle. |
| Honest Lab headline | Holds. "Planned — LAB job pending" ×22 in the live bundle. |
| No-loading tab switches | Holds. Full suite (incl. click-matrix) passes on the pinned build (§6); R5 measured 130 ms / 112 ms warm. |
| R2-01 mobile menu CTA | Holds. "Open the app" pill in `Nav.tsx:39` (pinned). |
| R2-02 mobile landing CLS | **Carried from R4/R5, not re-measured this round.** Nothing in the N-05 diff touches the CLS mechanism. |
| R2-03 mobile envelope (tap) | Holds. Tap handlers on the canvas (pinned `EnvelopeField.tsx:256-260`). |
| R2-05 footer on app pages | Holds. `AppShell` renders `<Footer>` (pinned `:120`); footer present in the mobile-chip probe render. |
| R2-09 Diana block on mobile | Holds as N-05 fixed (§3); frozen `10,973,698` occurs **0** times in the live bundle. |
| F-10 release page | Holds from R3, not re-opened. Untouched by the N-05 diff and by the builders' uncommitted files. |
| N-02 og:image host / N-04 og qualifier | Hold. `index.html:14,20` point at `https://coldread-app-sepia.vercel.app/og.png`; `og.png` md5 `28fbc2ca…` unchanged from R5. |

No NEW defect from the N-05 change itself: the diff touches one chip in one file, and the chip renders correctly at 390px (§3).

## 7. Live-state checks via curl

| Check | Result |
|---|---|
| Diana RPC head (`evm-testnet.qore.host`, `eth_blockNumber`) | `0xa73ec8` = **10,960,584** |
| API health (`coldread-api.vercel.app/api/health`) | HTTP 200, `rpcOk:true`, `lastBlock` **10,959,582**, `contract:""`, `chainId:9800` — API 2 blocks behind the RPC head; fresh |
| Snapshot in build vs live head | Snapshot **10,958,538** (08:11 UTC) is 2,046 blocks / ~45 min behind the live head and below it — the clamp cannot hide a live value; the snapshot is honestly labelled wherever it appears (except the nav dot, N-06) |
| Frozen block `10,973,698` in live bundle | **0 occurrences** |
| Live routes | `/judges /proof /lab /jobs /me /status` all HTTP 200 |

Noted, not judged (J1's lane): `/api/health` returns `contract:""` and `ok:false` — the contract is still undeployed. That, the jury score, the employer/panel gaps and the mined attack lab are J1's lane and do not enter this verdict except where a design claim touches them (counts honesty, labelling).

## 8. What must happen next (ordered)

1. **Fix N-07 (MAJOR):** wire "START HERE · 0 OF 3 DONE" to real progress (the builders' uncommitted `progress.ts` approach). Re-verify on the deployed build: complete the LAB apply, return to `/jobs`, the counter must read "1 OF 3 DONE" with the step-1 "✓ Done" marker. This is the sign-off blocker.
2. **Fix N-06, N-08, N-09, N-10 (MINORs):** conditional nav dot (Fix 6), qualified counts ("0 on-chain applications · 1 local application…"), pre-paint live prime + visible snapshot time on the hero docket (Fix 4), and the Mechanism wording (Fix 5). The builders' uncommitted diffs already implement all four — they need review, commit, deploy, and a Judge 2 re-verification of the NEW deployed bundle hash (this verdict does not cover them).
3. **Resolve the flap discrepancy (§5)** with the precise re-check: paused motion, hover directly over the envelope canvas, compare canvas pixels. If it reproduces pixel-identical on the live site, it becomes a finding against the live environment, not the bundle.
4. **Live-tick re-check from the user's Chrome** once the next build deploys (§1.3 of R5, still open): open `/jobs`, wait 40 s, the block number must advance past the snapshot — the one check this VM cannot perform.
5. **Do not re-claim the R5 sign-off for the deployed build.** R5 signed off `d99ef21` as built bytes with N-05 outstanding; the deployed `981cbc9` closes N-05 but carries N-07 (MAJOR) + N-06/N-08/N-09/N-10 (MINOR). The next sign-off decision belongs to a re-judge of the next deployed bundle.

## 9. Judge's note on scope

This NOT SIGN-OFF covers **design/frontend-QA only** on the deployed `981cbc9` bytes: the seven round-4 fixes, N-05, the round-2/round-3 items, the LANDED items, and the five new findings above — all proven against the live bundle (md5 `f54a0989…`), the pinned-worktree rebuild (byte-identical), the pinned sources, and my own renders/probes. It does not sign off, or un-sign, J1's lane: the contract is still undeployed (`/api/health` `contract:""`), and the jury score, employer/panel gaps and mined attack lab remain J1's. I changed no code. Probe scripts, screenshots and the fetched live bundle are in `/tmp/r6/` (ephemeral; `live-bundle.js`, `live-index.html`, `probe.mjs`, `flap-A/C-before/after.png`, `m-topbar-390.png`, pinned worktree `pin-981cbc9/`). The shared tree's `dist/` no longer contains the 981cbc9 build (rebuilt by the fix builders mid-round) — the pinned worktree is the surviving 981cbc9 build source, and its preview is still serving the hash-verified bundle on port 4181; port 4180 was restored to the builders' current build (`index-CSB9K-3n.js`) after my checks.
