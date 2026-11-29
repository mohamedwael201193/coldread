# Coldread — Judge 2 (design/frontend-QA), Round 8

**Verdict: SIGN-OFF** — in the design/frontend-QA lane only, on the DEPLOYED build 89928e6.

| Item | Value |
|---|---|
| Tree judged | Pinned worktree `/tmp/r8/pin-89928e6`, HEAD `89928e65c01f4681a31abda1c8c5cfbd9ed600cf` ("docs: judge verdicts R1-R7 + ignore .vercel"), verified by `git rev-parse`. The shared tree `~/workspace/coldread` was at the same HEAD and was not used for any measurement. |
| Build judged | Deployed bundle `/assets/index-qxp8eYVm.js`, md5 `fb26ea1db59711b7eb26f13914872dbb`, sha256 `7a7de632dd8750135e7054812a19d830fe6e70022b4e649886e26dfcbb7e47d8`, 234,384 B — **verified byte-identical to a local rebuild from the pinned worktree at 89928e6** (see §1). Live URL `https://coldread-app-sepia.vercel.app/` (HTTP 200; `/judges /proof /lab /jobs /me /status` all 200; unknown route serves the SPA shell 200 and renders the real client-side 404). Nothing was redeployed. |
| Judge | Judge 2, design/frontend-QA |
| Date | 2026-11-29, ~15:51–18:15 EET |
| Scope | The deployed `89928e6` bytes only: the 4 round-6 findings (flap, live-block polling, footer cream band, Diana head anomaly), the round-6 LANDED items re-checked, and any NEW defect the fix round introduced. Contract deployment, jury score and J1's lane are not this verdict. |
| Delta vs R7 | Exactly the round-6 fix round: `237625e` (flap), `d367b58` (poll), `6298a49` (footer/pill), `5f48a73` (Diana doc), 3 new e2e specs, J1 verdict docs. No other source drift (`git diff f097876 89928e6 --stat`). |

## 0. Method

**Pin.** All source verification is against the separate pinned worktree `/tmp/r8/pin-89928e6` (detached HEAD 89928e6) and the live bundle fetched to `/tmp/r8/live-bundle.js` — never the shared tree, which other agents work in. The rebuild was done in the pinned worktree (node_modules symlinked from the shared tree's install; same lockfile, same HEAD — the build output proves the equivalence, §1).

**How the build was rendered.** Same limit as Rounds 3–7: this VM's Chromium cannot reach the internet (egress proxy: every HTTPS CONNECT fails; `curl` through the same proxy works). So I rendered the **hash-pinned local build** via `vite preview` on port 4183 in headless Chromium (a second preview on 4180 for the lab-flow re-probe, §6) and measured geometry, screenshots, computed styles and pointer behaviour against those exact bytes. In-page fetches to the Diana RPC and the relayer API fail inside sandbox Chromium for the same proxy reason, so live values render as their honestly-labelled snapshot fallback there; the live chain/API state was verified separately with `curl` (§5). Where a check could not be done in a real browser pointed at the live URL, I say so instead of claiming it.

**Independent probes, not the builders' specs.** The flap numbers in §3 are from my own probe script (`/tmp/r8/flap-probe.mjs`, written fresh for this round: my own seal scan, my own pixel diff, my own contexts) run against BOTH the new build (:4183) and a control rebuild of f097876 (:4184). The footer/pill numbers in §4 are from my own render probe (`/tmp/r8/render-probe.mjs` + follow-ups), not only from `footer.spec.ts`. The builders' specs are reported as a second, independent signal — never as my measurement.

**Mid-round note.** My first flap-probe run crashed on its second case: I clicked the in-app "Pause motion" button in a `reducedMotion: 'reduce'` context, where that button is `display: none` **by design** (`index.css:233` — under reduced motion / <640px the flow loop holds one still frame, "nothing runs, nothing to pause"). Paused cases therefore run only with no-preference. This also explains a R7 loose end: R7's corrected probe used the Pause button, which can only exist in a no-preference context — R7's paused numbers were necessarily no-preference, never reduced-motion.

## 1. Bundle identity (hash, not trust)

| Check | Result |
|---|---|
| Live `index.html` | HTTP 200, 2,016 B, references `/assets/index-qxp8eYVm.js`; **byte-identical to pinned `dist/index.html`** (md5 `ccae90f1727b951c912d0f45bb309ab3` both) |
| Live bundle fetched | HTTP 200, 234,384 B, md5 `fb26ea1db59711b7eb26f13914872dbb`, sha256 `7a7de632dd8750135e7054812a19d830fe6e70022b4e649886e26dfcbb7e47d8` |
| Local rebuild from pinned worktree 89928e6 (`tsc --noEmit` clean, then `vite build`) | `dist/assets/index-qxp8eYVm.js`, 234,384 B, md5 `fb26ea1db59711b7eb26f13914872dbb` |
| `cmp` live bundle vs pinned rebuild | **BYTE-IDENTICAL** |
| Pinned previews (:4183 and :4180) serve | `/assets/index-qxp8eYVm.js`, md5 `fb26ea1d…` (re-verified on both ports) |
| Live routes | `/ /judges /proof /lab /jobs /me /status` all HTTP 200 via curl; unknown route serves the SPA shell (200) and renders the real 404 client-side (verified by `not-found-page` testid in my render probe) |

The local e2e results transfer to the deployed bytes: the bytes I rendered are the bytes the live site serves. The build is deterministic from 89928e6.

## 2. The 4 round-6 findings — all FIXED on the deployed build

| Finding | Verdict |
|---|---|
| **1. Flap hover — REOPENED in round 6** | **FIXED. See §3 — the full reconciliation, with my own numbers on both builds.** New build, reduced motion ON: stepped hover lifts the flap 55 device px, 11.164% of canvas pixels changed. Reduced motion OFF: 68 px rise. Paused: 55 px. Hover beats the automatic cycle peak by 42 px. Parked-mouse 1px nudge lifts it (55 px, 11.160%). The zero-movement parked case still cannot lift — the documented honest limit, reproduced, not a defect (§3.4). |
| **2. Live block polling** | **FIXED (logic proven; live in-session observation belongs to the parent's cloud browser, §5).** Source: the poll tick now calls `read(false)` → a fresh bare `eth_blockNumber` fetch (`readBlockDirect()`), bypassing the prime cache (`liveBlock.ts`, `useLiveBlock` — the first read still reuses the pre-paint prime; every tick and retry fetches fresh). The builder's `live-poll.spec.ts` passes on both projects with a mocked advancing RPC: footer block `10,963,549 → 10,963,560` without reload, idle and across client-side tab switches (§6) — the exact numbers the builder claimed, reproduced here (the mock is deterministic, so identical numbers are expected, not suspicious). **Honest limit:** a real-network in-browser probe is impossible from this VM — sandbox Chromium cannot fetch the RPC at all — so the live-site in-session advance still needs the parent's cloud-browser check (§7). What I *can* prove here is that the code that used to re-read the cache no longer does, and that the poll advances the displayed block whenever the RPC answers with a new head. |
| **3. Footer cream band on short pages** | **FIXED, with the honest shape the brief predicted.** My own renders at 1920×1080: footer bottom meets the viewport bottom exactly (gap 0) on 404 and /proof; the slack is split evenly — 404: **219 above / 219 below (439 total)**, /proof: **92 / 92 (184 total)**. /jobs at 1920 has no slack (page taller than the viewport — a scrolling page, untouched, as designed). At 390×844 all three pages scroll (footer below the fold at load, slack 0); the scrolled flush check is covered by `footer.spec.ts`, which passes on both projects (§6). Note: my 404 total (439) does not match the brief's "~283px total" figure — mine is the measured value at 1920×1080; the centring itself (219/219, exactly even) is what the fix promises, and it holds. The gap is split, not eliminated — a short page still has empty space, half above the content and half below it, instead of one slab above the footer. That is the fix as designed. |
| **4. Diana head anomaly** | **DOC STANDS — sanity-checked, not re-derived.** Endpoint in `app/src/lib/config.ts:5` is `https://evm-testnet.qore.host`, chainId 9800 — unchanged. Every hex conversion in `docs/DIANA_HEAD_ANOMALY.md` re-computed by me: `0xa6e402` = 10,937,346 ✓, `0xa779ad` = 10,975,661 ✓, `0xa779b6` = 10,975,670 ✓, `0xa779be` = 10,975,678 ✓, `0xa72f8f` = 10,956,687 ✓ (the doc's note that J2 R3 filed 10,956,689, 2 above, is correct), `0xa77202` = 10,973,698 ✓, `0xa71b3b` = 10,951,483 ✓, `0x2648` = 9800 ✓. Live head at judge time (curl, 15:57 UTC): **10,977,610** (`0xa7814a`); relayer `/api/health` `lastBlock` 10,977,612, `rpcOk: true` — monotonic past the doc's 15:10 reads, ~0.7 blocks/s, no dip, no rollback. Conclusion (a) bad Round 3 read, (b) no reset/rollback, (c) no endpoint change — all corroborated. |

### 2.1 The pill (R6-4) — my own contrast numbers

The hero envelope strip (`.cr-hero__under`) on the dark panel, 1920px, my own computed-style read: tag text `rgb(169,162,151)` on `rgb(27,24,21)` = **6.99:1**; status text `rgb(247,243,234)` = **15.96:1**. Both beat the builder's claimed ~4.6:1 / ~13:1 (their estimates were conservative) and clear the spec's ≥3:1 / ≥4.5:1 bars with margin. Strip text reads "shortlist · 3 of 3 signed · not on chain yet" + "Illustration" — a legible status line, not an empty dashed box. **LANDED.**

## 3. Flap reconciliation — R7 73.93% vs round 6 zero, settled with my own numbers

### 3.1 The two numbers, measured by me on both builds

My probe (`/tmp/r8/flap-probe.mjs`, 1920×1080, stepped hover, 12 mouse steps, 1200 ms settle; seal apex = topmost wax-red `#9E2B1E` pixel in the canvas bitmap; diff = % of canvas pixels changed >12/255 per channel vs the settled base frame):

| Context | OLD build f097876 (control :4184) | NEW build 89928e6 (:4183) |
|---|---|---|
| `prefers-reduced-motion: reduce`, motion running | **0.000%, rise 0 px** (settled apex 226 → hovered 226; byte-inspect label still updated: "byte #1,125 · 0xa4") | **11.164%, rise 55 px** (226 → 171) |
| `no-preference`, motion running | **67.464%, rise 43 px** (222 → 179) | **69.094%, rise 68 px** (222 → 154) |
| `no-preference`, motion paused (in-app Pause button) | 14.676%, rise 17 px (221 → 204) | **13.464%, rise 55 px** (222 → 167) |
| `no-preference`, hover vs automatic cycle peak | cycle peak apex 190, hovered 186 — **above peak by 4 px** | cycle peak apex 190, hovered 148 — **above peak by 42 px** |
| Parked mouse, reload, 1px nudge, reduced motion | 0.000%, rise 0 px (`:hover` false before the move) | **11.160%, rise 55 px** (`:hover` false before the move) |
| Parked mouse, reload, ZERO movement, reduced motion | `:hover` false, apex frozen at settled 226 | `:hover` false, apex frozen at settled 226 |

### 3.2 What the numbers mean

**Both R7 and round 6 were right — they measured different contexts.** R7's 73.93% was a real lift in a `no-preference` context: my control run on the same f097876 source measures 67.464% / 43 px rise there (same order; the exact % depends on the hover path and where the 8 s breathing cycle is when the base frame is taken — the cycle alone moves pixels between base and hover frames, which is why the running-motion % is ~67–69% on *both* builds and is not the discriminating number; the seal rise is). Round 6's zero was a real dead envelope in a `reduced-motion` context: my control run reproduces it exactly — **0.000%, rise 0 px**, while the byte-inspect label still updated, which is precisely the parent's report (label works, canvas dead).

**Root cause confirmed twice.** In the f097876 source, `EnvelopeField.tsx:304`: `if (!calm) raf = requestAnimationFrame(loop);` — under `prefers-reduced-motion: reduce` the animation loop never started, so the canvas was one dead still frame and no hover redraw could ever happen. In the new source the loop always runs (`raf = requestAnimationFrame(loop)` unconditionally); `calm` now suppresses only the autonomous motion (entrance settled via `t = 1`, breathing clock never advances), never the hover redraw. The per-frame `:hover` poll (`if (!touch && cv.matches(':hover')) st.hovering = true`) is in the loop, and the hover amplitude is its own larger term (+0.18 rad, +70 units).

**The fix is not just "reduced motion works now" — the hover is unmistakably larger than the cycle.** On the old build the hovered flap rose only 4 px above the automatic cycle peak — indistinguishable from the cycle at a glance, which is why even a working hover read as "no lift" in screenshots. On the new build it rises **42 px** above the cycle peak (55 px above the settled frame when paused). A human comparing before/after crops can now tell the difference without pixel-counting.

### 3.3 Builder spec cross-check

`e2e/flap.test.ts` (6 tests): **11 passed, 1 skipped** across chromium-390 + chromium-1440 (§6). The 1 skip is the R6-B pointerleave re-lift test on chromium-390 — skipped because the Pixel 7 device is a coarse pointer and the `:hover` poll is mouse-only by design. The builder's claimed numbers (HEAD 0.000% → branch 11.16%, seal rise 55 px, reduced-motion stepped hover) match my independent measurements (0.000% → 11.164%, 55 px) to the second decimal on the % and exactly on the rise.

### 3.4 The honest limit — NOT a defect, recorded

A pointer that **never moves after load** cannot lift the flap on either build: Chromium leaves `:hover` false until the pointer moves (verified: `:hover` false, apex frozen at the settled 226, on both builds), and no DOM API exposes a stationary pointer. One pixel of movement engages it (55 px rise, 11.160%). The builder documents this in code and in the spec; I reproduce it and agree there is no code fix for it. A re-tester must move the mouse at least 1 px after load — the parent's cloud-browser re-test should do so explicitly.

## 4. Round-6 LANDED items — re-checked on the deployed build (my own renders)

| Item (parent round 6) | My check |
|---|---|
| Tabs instant (no Loading) | **HOLDS.** 390px mobile tab bar: jobs→lab **99 ms**, lab→jobs **61 ms** to visible; "Loading" text: never seen. Desktop 1920 sidebar switches are client-side NavLinks (same shell, no reload). |
| '0 OF 3' counter | **HOLDS.** Fresh browser on /jobs: `START HERE · 0 OF 3 DONE`. After visiting `/proof/lab-1` (tab click, 1,312 ms incl. my 1,200 ms wait): `START HERE · 1 OF 3 DONE`. The full 0→1→2→3 run is covered by `counts.spec.ts` (§6). (Note: the counter lives on **/jobs**, not the landing page — my first probe looked for it on `/` and found nothing; that was my error, not a defect.) |
| /proof real distinct index page | **HOLDS.** `/proof` renders `proof-index`; `/proof/lab-1` renders the distinct `proof-page`. |
| Snapshot labelled RECORDED everywhere | **HOLDS.** Landing body: `RECORDED` ×6, `snapshot` ×6; footer carries "snapshot block 10,958,538 · recorded 2026-11-29 08:11 UTC"; hero docket "Diana block 10,958,538" (snapshot value, time-labelled in the surrounding copy). Nav dot count in the snapshot branch: **0**. |
| Footer populated, no cream band on landing | **HOLDS.** Footer text (my own read): "Status Contact — GitHub issues … © 2026 Coldread … chain 9800 · snapshot block 10,958,538 · recorded 2026-11-29 08:11 UTC". |
| Hero three-zeros gone | **HOLDS.** No "0 · 0 · 0" on the landing. |
| LAB counts honest (local vs on-chain) | **HOLDS.** "0 local applications (LAB, not on chain yet)"; "0 live jobs · 1 LAB job · 0 local applications (LAB, not on chain yet)". |
| Real 404 | **HOLDS.** Unknown route renders `not-found-page`; footer flush at viewport bottom on it (§2, finding 3). |
| Diana block advances on full load | **HOLDS (curl).** Live head 10,977,610 at 15:57 UTC vs 10,963,801–10,964,025 at the parent's 10:19–10:25 UTC re-test — advancing ~0.7 blocks/s. |

## 5. Live chain state at judge time (curl)

| Check | Result |
|---|---|
| `eth_blockNumber` → `https://evm-testnet.qore.host` | **10,977,610** (`0xa7814a`), 2026-11-29 15:57 UTC |
| `eth_chainId` | `0x2648` = **9800** ✓ |
| Relayer `GET https://coldread-api.vercel.app/api/health` | `rpcOk: true`, `lastBlock` **10,977,612**, `chainId` 9800 — agrees with the RPC within 2 blocks |
| Snapshot anchor in this build | 10,958,538 @ 2026-11-29T08:11:05Z — below the live head, so the clamp cannot hide a live value |

## 6. Test counts (all against the pinned preview of the deployed bytes)

| Suite | Result |
|---|---|
| Vitest (`./node_modules/.bin/vitest run`, pinned tree) | **110 passed, 0 failed** (15 files) |
| New round-6 specs — `flap.test.ts` + `live-poll.spec.ts` + `footer.spec.ts` (chromium-390 + chromium-1440, `E2E_URL=:4183`) | **33 passed, 1 skipped, 0 failed** (4.1 min). Flap 11/1, footer 18/0, live-poll 4/0. Live-poll log lines: `/jobs: 10963549 -> 10963560 without reload`; `nav: 10963549 -> 10963560 across tab switches, no reload` — on both projects. |
| Rest of suite — `counts`, `first-paint`, `hero`, `routing`, `live-labels`, `pages`, `click-matrix`, `lab-flow` (chromium-390 + chromium-1440, `E2E_URL=:4183`) | **143 passed, 7 skipped, 2 failed** (5.4 min). Both failures are the known harness artefact: `lab-flow.spec.ts:161` — "unexpected request host: 127.0.0.1:4183". The spec's allowlist hardcodes `localhost:4180`; the secret-leak assertions in the same test (`bad` words in requests = `[]`) **passed** before the host check tripped. |
| Lab-flow re-probe on the harness's own port (`E2E_URL=http://localhost:4180`, same pinned bytes) | **2 passed, 0 failed** — `no secret left the browser during the whole chain` passes on both projects when the preview runs where the allowlist expects it. |
| **Full-suite totals** | **178 passed, 8 skipped, 0 real failures** (176 + the 2 re-proven on :4180). |

No console errors were collected by any passing spec (`expectClean` in every spec).

### 6.1 Note — control-build hash (not a verdict input)

My f097876 control rebuild produced `index-BWXMs445.js` (md5 `ed9f7375…`), not R7's filed live hash (`index-CSB9K-3n.js`, md5 `e9e67d54…`). The control source is pinned at f097876 and its flap *behaviour* reproduced R7's live behaviour exactly (0.000% reduced-motion, lifts in no-preference), so the comparison in §3 stands — but the hash drift means the shared toolchain has moved since R7, and a future control rebuild should be hash-checked against the filed live hash before being trusted for anything beyond behaviour. The R8 verdict itself rests on the byte-identical 89928e6 rebuild (§1), not on the control.

## 7. Findings

- **BLOCKER:** none.
- **MAJOR:** none.
- **MINOR:**
  - **N-01 (note, not a defect):** parked zero-movement mouse cannot lift the flap (§3.4) — a Chromium `:hover` limitation, documented, reproduced on both builds, no code fix exists. Re-testers must move the mouse ≥1 px after load.
  - **N-02 (test-design defect, pre-existing):** `lab-flow.spec.ts:158` hardcodes `localhost:4180` in its request-host allowlist, so the "no secret left the browser" test fails on any other preview port (same artefact as R7, then at :158). Re-proven 2/2 on :4180. Recommend allowlisting the `E2E_URL` host (or `new URL(baseURL).host`) instead of a literal port.
  - **N-03 (note):** my 404 slack total at 1920×1080 is 439 px (219/219), not the brief's "~283px total". The centring is exactly even as designed; the total differs from the brief's figure, so the brief's figure should not be quoted as the measured value.

## 8. What still needs a networked browser (parent's cloud browser — NOT the user's Chrome)

Per the user's 17:59 EET standing update, nothing in this verdict is gated on the user's Chrome: the parent re-tests from his cloud browser and treats that as the user-eyes check, and the user brings his own checks only at the very end. The following are therefore **parent follow-ups, not verdict blockers** — they are observations a networked browser can make, not code questions, and the deployed bytes behind them are proven identical (§1):

1. **Flap lift on the live URL under a real continuous mouse** — move the mouse ≥1 px after load (§3.4), reduced motion both on and off; expect the 55 px seal rise of §3.
2. **Live block advancing in-session on the live URL** — watch the /jobs footer block for 60+ s idle and across tab switches; expect it to move ~1 block/s. (Logic proven with a mocked advancing RPC, §2 finding 2; sandbox Chromium cannot reach the RPC, so this step could not be done here.)
3. **First-paint live value timing** — whether the live block lands with first paint on a networked browser (snapshot branch only is exercisable from this VM).

## 9. Verdict

**SIGN-OFF** — design/frontend-QA lane, deployed build 89928e6. The flap — the one item R7 left open after round 6 reopened it — is fixed and independently verified on the deployed bytes in both reduced-motion contexts, paused and running, parked and moving, against a control rebuild of the old build that reproduces both R7's and round 6's numbers. The other three round-6 findings are fixed (poll logic proven, footer centred and flush with a legible pill, Diana doc corroborated), all round-6 LANDED items still hold, and the full suite is 178 passed / 8 skipped / 0 real failures with vitest 110/110. No BLOCKER, no MAJOR. The three parent cloud-browser follow-ups in §8 are observations, not gates.
