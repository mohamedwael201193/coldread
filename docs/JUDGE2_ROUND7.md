# Coldread — Judge 2 (design/frontend-QA), Round 7

**Verdict: SIGN-OFF** — in the design/frontend-QA lane only, on the DEPLOYED build f097876.

| Item | Value |
|---|---|
| Tree judged | Pinned worktree `/tmp/r7/pin-f097876`, HEAD `f09787614559820e377c2dfc640014c476c8ca04` ("fix: homepage counts acknowledge local LAB applications (J2 R6 N-08)"), verified by `git rev-parse`. The shared tree `~/workspace/coldread` was at the same HEAD and was not used for any measurement. |
| Build judged | Deployed bundle `/assets/index-CSB9K-3n.js`, md5 `e9e67d5433d52b90e99cd1587fd11136`, 234,300 B — **verified byte-identical to a local rebuild from the pinned worktree at f097876** (see §1). Live URL `https://coldread-app-sepia.vercel.app/` (HTTP 200; `/judges /proof /lab /jobs /me /status` all 200). The old `coldread-app.vercel.app` URL was not touched. Nothing was redeployed. |
| Judge | Judge 2, design/frontend-QA |
| Date | 2026-11-29, ~12:05–12:35 EET |
| Scope | The deployed `f097876` bytes only: bundle identity, the 5 R6 findings (MAJOR N-07 + MINORs N-06/N-08/N-09/N-10), the flap discrepancy (§5 of R6), the 7 round-4 fixes, N-05, the 5 round-3 LANDED items, the 6 round-2 items, and any NEW defect the fix round introduced. Contract deployment, jury score and J1's lane are not this verdict. |

## 0. Method

**Pin.** All source verification is against the separate pinned worktree `/tmp/r7/pin-f097876` (detached HEAD f097876) and the live bundle fetched to `/tmp/r7/live-bundle.js` — never the shared tree, which other agents work in. The rebuild was done in the pinned worktree (node_modules symlinked from the shared tree's install; same lockfile, same HEAD — the build output proves the equivalence, §1).

**How the build was rendered.** Same limit as Rounds 3–6: this VM's Chromium cannot reach the internet (egress proxy: every HTTPS CONNECT fails; `curl` through the same proxy works). So I rendered the **hash-pinned local build** via `vite preview` on port 4182 in headless Chromium and measured geometry, screenshots, computed styles and pointer behaviour against those exact bytes. In-page fetches to the Diana RPC and the relayer API fail inside sandbox Chromium for the same proxy reason, so live values render as their honestly-labelled snapshot fallback there; the live chain/API state was verified separately with `curl` (§7). Where a check could not be done in a real browser pointed at the live URL, I say so instead of claiming it.

**Mid-round incident, handled.** The first pinned preview (port 4182, plain background `&`) died silently mid-round — no error in its log; the box was under heavy load (load 7.55, other agents' builds) — and my first full-suite run against it was killed with it (`SIGTERM`) and its partial count discarded, not reported. The preview was restarted with `setsid nohup` and re-verified (serves `index-CSB9K-3n.js`, md5 `e9e67d54…`) before the clean full-suite run (§6). My first independent flap probe also produced a false 0.000% (§5) because I used a `reducedMotion: 'reduce'` context, which freezes the envelope loop entirely; the corrected probe (§5, v2) uses the in-app "Pause motion" button like the e2e test. Both artefacts are mine, owned here, and neither affects the verdict — the corrected measurements are the ones reported.

**What changed between R6 (981cbc9) and the deployed build (f097876).** Exactly 4 commits: `df926be` (first-paint live-block honesty: pre-paint prime, time-labelled snapshot, nav dot only when live), `638e7c7` (flap: pointermove sets hovering), `98ea6f2` (START HERE progress + LAB counts read the local application store, new `lib/progress.ts` + `e2e/counts.spec.ts`), `f097876` (homepage counts acknowledge local LAB applications). Bundle moved `index-BKSe3V4t.js` (231,843 B) → `index-CSB9K-3n.js` (234,300 B). No other source drift.

## 1. Bundle identity (hash, not trust)

| Check | Result |
|---|---|
| Live `index.html` | HTTP 200, 2,016 B, references `/assets/index-CSB9K-3n.js`; **byte-identical to pinned `dist/index.html`** (md5 `0cebd88f21ebd0ebc6dfb0ca8093f1da` both) |
| Live bundle fetched | HTTP 200, 234,300 B, md5 `e9e67d5433d52b90e99cd1587fd11136` |
| Local rebuild from pinned worktree f097876 (`tsc --noEmit` clean, then `vite build`) | `dist/assets/index-CSB9K-3n.js`, 234,300 B, md5 `e9e67d5433d52b90e99cd1587fd11136` |
| `cmp` live bundle vs pinned rebuild | **BYTE-IDENTICAL** |
| Pinned preview (:4182) serves | `/assets/index-CSB9K-3n.js`, md5 `e9e67d54…` (re-verified after the restart) |
| Live-bundle markers | `pointermove` ×2 (add + remove listener on the envelope canvas — the coordinator's "1" counted the add only), `cr.my-applications.v1` ×1, `cr.start-here.v1` ×1, frozen block `10,973,698` ×0, `primeLiveBlock` ×0 (expected — the function name is minified away; the pre-paint prime is verified by behaviour + source, §4) |

The local e2e results transfer to the deployed bytes: the bytes I rendered are the bytes the live site serves. The build is deterministic from f097876.

## 2. The 5 R6 findings — all FIXED on the deployed build

| Finding | Verdict |
|---|---|
| **MAJOR N-07** — "START HERE · 0 OF 3 DONE" hardcoded, could never increment | **FIXED.** `e2e/counts.spec.ts` passes on both Chromium projects: fresh browser reads `0 OF 3 DONE`; after a sealed LAB apply, `/jobs` reads `1 OF 3 DONE` with the step-1 marker "✓ Done — application sealed in this browser"; visiting `/proof/lab-1` → `2 OF 3 DONE`; visiting `/judges` → `3 OF 3 DONE`. Source: the counter is now `readStartProgress()` (`lib/progress.ts`), step 1 derived live from `cr.my-applications.v1` (the store the apply flow writes), steps 2–3 from visit flags in `cr.start-here.v1`. My independent render confirms the fresh state: `START HERE · 0 OF 3 DONE` with the three steps unmarked. The MAJOR sign-off blocker is closed. |
| **MINOR N-06** — landing top nav always showed the live-green dot | **FIXED.** `Nav` now takes a `live` prop (`Nav.tsx:11,42`): the dot renders only when the live read has landed; in the snapshot branch there is no dot at all. `e2e/first-paint.spec.ts` asserts dot count 0 in the snapshot branch on both projects. My independent render: nav dot count **0** while the hero shows the snapshot. |
| **MINOR N-08** — counts never acknowledged a local LAB application | **FIXED.** Fresh browser: hero docket reads `0 local applications (LAB, not on chain yet)`, LAB card reads `0 on-chain applications · 0 local applications (LAB, not on chain yet)`, strip reads `no live applications`. After a sealed apply: hero `1 local application (LAB, not on chain yet)`, card `0 on-chain applications · 1 local application (LAB, not on chain yet)`, strip `You have 1 local application sealed in this browser — LAB, not on chain yet`. All asserted by `counts.spec.ts` on both projects and confirmed in my independent renders. The on-chain number is never folded into the local one. |
| **MINOR N-09** — first paint was the stale snapshot for ~10–15 s; hero docket showed date only | **FIXED (snapshot branch).** `primeLiveBlock()` is called from `main.tsx:24` before `createRoot` — a bare `eth_blockNumber` fetch, no viem chunk wait (`liveBlock.ts:44-45,100`). The hero docket now carries its time visibly: `Diana block 10,958,538 (snapshot · recorded 08:11 UTC)` + `RECORDED SNAPSHOT` tag; the sidebar carries `snapshot 08:11 UTC` + `· snapshot`; the footer carries the full timestamp. `e2e/first-paint.spec.ts` asserts all of this on both projects. **Unverifiable from this VM:** that the live value actually lands *with* first paint on a networked browser — sandbox Chromium cannot reach the RPC at all, so only the snapshot branch is exercisable here. The live-branch timing still needs the parent's Chrome check (see §8.3). |
| **MINOR N-10** — Mechanism note called the stale snapshot a "live read" | **FIXED.** The note now reads: "The block number above is the recorded snapshot from Diana (block 10,958,538, read 2026-11-29 08:11 UTC) — **not a live read**. The reverify lines are the LAB run — no chain data invented." Asserted by `first-paint.spec.ts` (contains `recorded snapshot`, `not a live read`; does not contain `read live`) on both projects, and confirmed in my independent render. Live bundle: `not a live read` ×1. |

### 2.1 Fix e2e specs re-run (hash-pinned preview, :4182)

`npx playwright test e2e/counts.spec.ts e2e/first-paint.spec.ts e2e/hero.spec.ts e2e/routing.spec.ts e2e/live-labels.spec.ts --project=chromium-390 --project=chromium-1440` — **44 passed, 0 failed** (2.2 min). This is the R6 set (34) plus the 10 new assertions: counts 2 tests × 2 projects, first-paint 2 × 2, hero pointermove-only 1 × 2.

## 3. N-05 — FIXED, holds

The mobile top-bar chip at 390×844 renders **`"Diana · 10,958,538 · snapshot"`** with **no green dot** (`hasDot: false`), asserted by `first-paint.spec.ts` on chromium-390 and confirmed in my independent 390 px render. The R5 MINOR stays closed.

## 4. The 7 round-4 fixes — re-verified on the deployed build

| Fix | Verdict |
|---|---|
| D1 hero headline clip (CRITICAL) | **FIXED — holds.** `hero.spec.ts` 8-load passes on both Chromium projects (part of the 44/44 in §2.1). |
| D2 real 404 + deep links (CRITICAL) | **FIXED — holds.** `routing.spec.ts` 9/9 per project; live routes `/judges /proof /lab /jobs /me /status` all HTTP 200 via curl. |
| D3 Diana live-block sharing + fresh snapshot | **FIXED — holds.** Snapshot in this build: block **10,958,538**, recorded **2026-11-29T08:11:05Z**; live Diana head at judge time **10,963,330** (§7) — snapshot ~4,792 blocks / ~2 h behind, below the live head, so the clamp cannot hide a live value. Labelling honest everywhere (see §2). |
| D4 envelope "yet" orphan | **FIXED — holds.** `hero.spec.ts` orphan test passes on both projects. |
| D5 /status intro derived from row state | **FIXED — holds.** `live-labels.spec.ts` status test passes on both projects. |
| Flap hover lift | **FIXED — holds on the bytes; discrepancy RESOLVED, see §5.** |
| Footer contact "GitHub issues" only | **FIXED — holds.** Live bundle: **0 `mailto:`**, **0 email-like strings**, "GitHub issues" present; pinned `Footer.tsx` links `Contact — GitHub issues` to the repo issues page. |

## 5. Flap discrepancy — RESOLVED (not a finding)

The R6 §5 standing item is closed by new evidence on the pinned f097876 bytes. Builder 1's diagnosis was that `hovering` was set only by `pointerenter`, which never fires when the pointer is already over the canvas when the listeners attach (page load under a parked mouse); every later `pointermove` then eased the lift toward 0. The fix (`638e7c7`) makes `pointermove` itself set `hovering = true`. Live bundle: `pointermove` ×2 — `addEventListener("pointermove",…)` and the matching `removeEventListener`, on the envelope canvas.

My independent re-check (§5 procedure, corrected — see §0 for the v1 artefact):

- **Motion running, stepped real-mouse path** (enter from outside the canvas, 8 small moves to centre, 900 ms settle): **73.93% of canvas pixels changed**.
- **Motion paused (in-app "Pause motion" button), pointermove with NO preceding pointerenter** (dispatched directly at canvas centre): **13.107% of canvas pixels changed**; the wax seal rose **12 px** (paused top 125 → hovered top 113; the e2e threshold is ≥ 10 px); the byte label proves the pointermove arrived (`byte #1,125 · 0xa4`). Screenshot: `/tmp/r7/flap-r7-paused-after.png`.
- **E2e:** the new `hero.spec.ts:156` pointermove-only test passes on both Chromium projects, and the standard hover test passes on both (part of the 44/44).

The R6-era parent observation (pixel-identical before/after on the live site at 10:59–11:04 EET) is explained, not re-litigated: the parent tested while sepia served the pre-fix build (`664b4f8` until 10:58 EET) and the failure mode the fix addresses — a parked mouse at page load, so no `pointerenter` ever fires — is exactly the re-test posture. The discrepancy is resolved on the deployed bytes. The parent's live observation stands as a true report of the old build; it is not a defect in f097876.

## 6. Regression

**Full e2e suite — clean re-run from the pinned worktree (port 4182, `E2E_URL`): 143 passed, 7 skipped, 2 failed** (8.2 min). The count reconciles with R6 (133 passed + 10 new fix-spec assertions = 143). The 7 skips are the same desktop-project skips of mobile-only tests as R5/R6. Both failures are the same test and are proven NOT to be product defects:

- **`e2e/lab-flow.spec.ts:144` ("no secret left the browser"), chromium-390 and chromium-1440 — harness artefact, proven.** Both fail with `unexpected request host: localhost:4182` at line 161. The test's host allow-list hardcodes `localhost:4180` (line 158: `new Set(['localhost:4180', 'coldread-api.vercel.app', 'evm-testnet.qore.host'])`) — the preview ran on 4182 because 4180 is occupied by the shared tree's preview and 4181 by R6's leftover preview. The secret-leak assertion (`bad == []`, line 157) runs **before** the host check and **passed on both projects** — no recovery word appeared in any request. A targeted re-run of `lab-flow.spec.ts` alone reproduces exactly the same two failures with the same message, and the other 6 tests in the file pass. This is the same artefact class as R6's port-4181 failure; the test needs its allow-list to accept the preview port (or `E2E_URL`'s host). Not a product defect, not a regression.

**Corrected regression count: 0 real failures, 0 regressions.**

Unit tests (pinned worktree): **vitest 110 passed, 15 files, 0 failed** (includes `test/progress.test.ts`, 6 tests for the new progress module).

Round-3 LANDED items and round-2 items, verified on the live bundle / pinned sources:

| Item | Check |
|---|---|
| Sticky nav, no morphing pill | Holds. `Nav.tsx` is a fixed bar, no layout animation; "Open the app" ×3 in the live bundle. |
| No duplication ("How it works" once) | Holds. Exactly ×2 in the live bundle: nav link + section kicker. |
| No cursor follower | Holds. `follower` 0, `CursorFollower` 0 in the live bundle. |
| Honest Lab headline | Holds. "Planned — LAB job pending" ×22 in the live bundle. |
| No-loading tab switches | Holds. Full suite (incl. click-matrix) passes on the pinned build (§6); R5 measured 130 ms / 112 ms warm. |
| R2-01 mobile menu CTA | Holds. "Open the app" pill in `Nav.tsx`. |
| R2-02 mobile landing CLS | **Carried from R4/R5, not re-measured this round.** Nothing in the 4-commit diff touches the CLS mechanism (h1 first-paint final state); the docket text changes are static text. |
| R2-03 mobile envelope (tap) | Holds. Tap handlers on the canvas (pinned `EnvelopeField.tsx`); flap lift verified in §5. |
| R2-05 footer on app pages | Holds. `AppShell` renders `<Footer>`; footer present in the mobile-chip probe render. |
| R2-09 Diana block on mobile | Holds as N-05 fixed (§3); frozen `10,973,698` occurs **0** times in the live bundle. |
| F-10 release page | Holds from R3, not re-opened. Untouched by the 4-commit diff. |
| N-02 og:image host / N-04 og qualifier | Hold. `dist/index.html` `og:image` and `twitter:image` both point at `https://coldread-app-sepia.vercel.app/og.png`; `og.png` md5 `28fbc2ca…` unchanged from R5. |

No NEW defect from the fix round: the 4 commits touch Landing/Jobs/Judges/Proof/AppShell/Nav/liveBlock/main/progress/EnvelopeField only, and every surface they touch is asserted by the passing fix specs and my independent renders. The only console errors in my renders were `ERR_TUNNEL_CONNECTION_FAILED` — the sandbox proxy artefact (RPC/relayer unreachable from VM Chromium), same as R5/R6, not a site defect.

## 7. Live-state checks via curl

| Check | Result |
|---|---|
| Diana RPC head (`evm-testnet.qore.host`, `eth_blockNumber`) | `0xa74982` = **10,963,330** |
| API health (`coldread-api.vercel.app/api/health`) | HTTP 200, `rpcOk:true`, `lastBlock` **10,963,332**, `contract:""`, `chainId:9800` — API 2 blocks ahead of my RPC read (different moments); fresh |
| Snapshot in build vs live head | Snapshot **10,958,538** (08:11 UTC) is 4,792 blocks / ~2 h behind the live head and below it — the clamp cannot hide a live value; the snapshot is honestly labelled wherever it appears |
| Frozen block `10,973,698` in live bundle | **0 occurrences** |
| Live routes | `/judges /proof /lab /jobs /me /status` all HTTP 200 |
| Live `index.html` | Byte-identical to pinned `dist/index.html` (§1) |

Noted, not judged (J1's lane): `/api/health` returns `contract:""` and `ok:false` — the contract is still undeployed. That, the jury score, the employer/panel gaps and the mined attack lab are J1's lane and do not enter this verdict except where a design claim touches them (counts honesty, labelling).

**Observation, not a finding:** the snapshot is now ~2 h old at judge time (08:11 UTC → ~10:10 UTC), where it was ~45 min old at R6. That is time passing on a deployed build, not a defect in the build — the labelling design handles it, and the pre-paint prime gives networked browsers the live value. A snapshot refresh at the next deploy would reset the clock; it is not a sign-off condition.

## 8. What must happen next (ordered)

1. **Live-tick re-check from the user's Chrome** (open since R5, still open): open `/jobs`, wait 40 s — the block number must advance past the 08:11 snapshot via the pre-paint prime. This is the one check this VM cannot perform, and it is the only remaining unverified piece of N-09 (the live branch of the prime).
2. **Parent's live flap confirmation** on the deployed site (paused motion, hover directly over the envelope canvas) — expected to pass given §5; if it reproduces pixel-identical on the live site, it becomes a finding against the live environment, not the bundle.
3. **Test-harness fix (not a product fix):** `lab-flow.spec.ts:158` should accept the preview host from `E2E_URL` instead of hardcoding `localhost:4180` — it has now failed artefactually on two different ports (4181 in R6, 4182 here). Also still open from R6: the flaky-mnemonic false positive (`POST`/`GET` method tokens matching BIP39 words) in the same test.
4. No further Judge 2 round is needed for the R6 findings on this build. The next design-lane work is the parent's live checks above.

## 9. Judge's note on scope

This SIGN-OFF covers **design/frontend-QA only** on the deployed `f097876` bytes: the five R6 findings (all fixed), the flap discrepancy (resolved), N-05, the seven round-4 fixes, the round-2/round-3 items, and new defects (none found) — all proven against the live bundle (md5 `e9e67d54…`), the pinned-worktree rebuild (byte-identical), the pinned sources, the 44/44 fix specs, the 143-pass full suite, and my own renders/probes. It does not sign off, or un-sign, J1's lane: the contract is still undeployed (`/api/health` `contract:""`), and the jury score, employer/panel gaps and mined attack lab remain J1's. I changed no code. Probe scripts, screenshots and the fetched live bundle are in `/tmp/r7/` (ephemeral; `live-bundle.js`, `live-index.html`, `probe.mjs`, `probe2.mjs`, `flap-r7-paused-after.png`, pinned worktree `pin-f097876/`); the pinned preview is still serving the hash-verified bundle on port 4182. The shared tree was not modified by this round (the e2e screenshots landed in the pinned worktree's `evidence/screenshots/`, not the shared tree).
