# Coldread — Judge 2 (design/frontend-QA), Round 5

**Verdict: SIGN-OFF** — in the design/frontend-QA lane only.

| Item | Value |
|---|---|
| Tree judged | `~/workspace/coldread`, HEAD `d99ef21` (`d99ef21`, integrated round-4 fix build) |
| Build judged | Local `app/dist/` served by `vite preview` on `http://localhost:4180` — **pinned by hash, not by trust** (see §0.1). NOT the live site: the live sepia site still serves `664b4f8` (`index-Bib-L1-1.js`); the deploy of `d99ef21` is blocked on Vercel credential access (parent handling). This verdict is pinned to the `d99ef21` dist bytes below. |
| Preview bundle (verified) | `/assets/index-unKbZ_Lv.js`, md5 `25ca2e85229d374a9b2d0653497fbda5`, 227,843 B-class; CSS `/assets/index-BnIksYRv.css`, md5 `ada13a0fe69a58fc8acdd7b097e5f85d` |
| Judge | Judge 2, design/frontend-QA |
| Date | 2026-11-29, ~10:35–11:00 EET |
| Scope | The 7 round-4 fixes (D1–D5 + flap + footer contact), the 2 round-4 MINORs (N-02 tag host, N-04 og qualifier), the 5 round-3 LANDED items, the 5 round-2 fixed items, and any NEW defect the fix round introduced — on the integrated `d99ef21` build. Contract deployment, jury score and J1's lane are not this verdict. |

## 0. Method — and the same environment limitation, stated up front

**Build pinning (done by hash, not by trust).** The preview's `index.html` serves `index-unKbZ_Lv.js`; the file served by the preview is **byte-identical to the local `app/dist/` build** (js md5 `25ca2e85…`; CSS md5 `ada13a0f…`). The bundle name matches the brief's stated build (`index-unKbZ_Lv.js`). All round-4 fix commits are in the tree: D1/D4/flap (`674c9b2`, `fa92c53`, `ea87e2d`), D2 (`23ee7d6`, `6108a5e`, `1a344a6`), D3/D5 (`9c8f775`, `f3d7da2`, `477f797`, `df5b067`), plus the round-4 MINOR fixes N-02/N-04 (`664b4f8`, NOT in the round-4 tree `dbbe298` — verified by merge-base). **This verdict is pinned to `d99ef21` as the built bytes.**

**How the build was rendered.** Same limit as Rounds 3–4: this VM's Chromium cannot reach the internet (egress proxy: every HTTPS CONNECT fails `ERR_TUNNEL_CONNECTION_FAILED`; `curl` through the same proxy works). So I rendered the **local `dist/`** via `vite preview` on `127.0.0.1:4180` in headless Chromium and measured geometry, screenshots, computed styles, tab-switch timing and tap behaviour against those exact bytes. In-page fetches to the Diana RPC and the relayer API fail inside sandbox Chromium for the same proxy reason, so live values render as their honestly-labelled snapshot fallback there; the live chain/API state was verified separately with `curl` (§0.2). Where a check could not be done in a real browser pointed at the live URL, I say so instead of claiming it.

### 0.1 The live site still lags — note, not a finding

`https://coldread-app-sepia.vercel.app/` still serves `664b4f8` (`index-Bib-L1-1.js`). That build already contains the N-02/N-04 fixes but NOT the D1–D5/flap/footer fixes. Nothing in this verdict has been verified on a deployed URL; the deploy must be re-verified (bundle hash against `25ca2e85…`) once it lands, before anyone claims the fixes are live. The old `coldread-app.vercel.app` URL was not re-checked this round.

### 0.2 Numbers I re-ran myself

| Check | Method | Result |
|---|---|---|
| Preview bundle identity | `curl` + `md5sum` vs local `dist/` | **Identical** (js `25ca2e85…`, css `ada13a0f…`) — preview = tree `d99ef21` |
| Fix e2e specs (hero/routing/live-labels) | Playwright, Chromium 390 + 1440, `npx playwright test e2e/hero.spec.ts e2e/routing.spec.ts e2e/live-labels.spec.ts --project=chromium-390 --project=chromium-1440` | **34/34 passed** (see §1) |
| Full e2e suite, Chromium | `npx playwright test --project=chromium-390 --project=chromium-1440` | **135 passed, 7 skipped, 0 failed** (7.3 min; §6) |
| Desktop hero h1, 1920×1080 | Rendered bounding box | h1 567×476 px, top 167, bottom 643, font 116 px, line-height 118.32 px (1.02) — fully in-fold, **no clip** |
| Desktop hero h1, 1920×842 (short viewport — the builder's unmeasured case) | Rendered bounding box + viewport screenshot | h1 222 px tall, bottom 480; lead + both CTAs + envelope (top 127, bottom 510) all in-fold — **first screen fits** (§1.1) |
| Mobile hero h1, 390×844 | Rendered bounding box | h1 122 px tall, bottom 224, text "JUDGE THE / WORK / cold." — **no clip** |
| Flap hover | Canvas screenshots before/after hover + e2e hover test | **Visibly lifts** (V point rises; §1.6) |
| Tab switches (poll h1 every 20 ms) | Jobs→Employer, Employer→Jobs, landing→Jobs | **130 ms / 112 ms warm; 523 ms cold first-load** (lazy chunk, no spinner) — no "Loading" text (§4) |
| Route sweep, desktop 1920 | 12 routes (§1.2) | **Overflow 0 on all**; 404s real; deep links resolve |
| Mobile overflow sweep, 390 | 9 routes | **Overflow 0 on all** |
| Footer contact | Text search on all swept routes | "Contact — GitHub issues" on every page; **0 `mailto:` links; 0 email-like strings** (§1.7) |
| Diana RPC head (`curl`) | `eth_blockNumber` on `evm-testnet.qore.host` | **`0xa73b80` = 10,959,744** — 1,206 blocks above the snapshot (§0.3) |
| API health (`curl`) | `coldread-api.vercel.app/api/health` | HTTP 200, `rpcOk:true`, `lastBlock` **10,959,746**, `contract:""` (J1 B1, not mine) |
| Bundle greps | `dist/assets/index-unKbZ_Lv.js` | "How it works" ×2 (nav + section); `follower` 0; "Planned — LAB job pending" ×22; frozen block `10,973,698` 0 |
| `og.png` (local file) | Viewed `app/public/og.png` (57,303 B, md5 `28fbc2ca…` = dist copy) | **"LAB · illustration — not on chain yet" now printed under "Shortlist · 3 of 3 signed"** (§2.2) |
| `og:image` / `twitter:image` tags | `app/index.html` | Both now `https://coldread-app-sepia.vercel.app/og.png` (§2.1) |

Failed resources in the sandbox renders were **only** the Diana RPC / relayer (tunnel failures — 8 console errors, all `ERR_TUNNEL_CONNECTION_FAILED`) — the sandbox proxy artefact, not a site defect. No other console errors, no page errors. Nothing else failed to load.

### 0.3 The snapshot is genuinely fresh, not frozen

Snapshot in this build: block **10,958,538**, recorded **2026-11-29 08:11 UTC**. Live Diana head at judge time (~08:35 UTC): **10,959,744** — 1,206 blocks above, consistent with ~1.2–1.4 s/block (round-4 snapshot 10,952,050 at 05:33 UTC → 10,959,744 at ~08:35 UTC is the same rate). The snapshot was ~24 minutes stale at judge time and is labelled as a snapshot everywhere it appears. The frozen-block clamp failure from Round 3 cannot recur on these numbers: the snapshot sits below the live head, so a live value is never hidden by the clamp.

## 1. The 7 round-4 fixes — re-judged on the integrated build

| Fix | Verdict |
|---|---|
| D1 hero headline clip (CRITICAL) | **FIXED** — 8-load e2e passes on both Chromium projects (×2 runs here: hero.spec 34/34 suite), h1 fully visible at 1920×1080, 1920×842 and 390×844 (§1.1) |
| D2 SPA fallback serves landing for any route (CRITICAL) | **FIXED** — real 404 page, deep links resolve (§1.2) |
| D3 Diana snapshot stale ~2.5 h | **FIXED** — snapshot refreshed to 10,958,538 @ 08:11 UTC; labelling honest; live-vs-snapshot sharing verified by e2e (§1.3) |
| D4 envelope "yet" orphan | **FIXED** — three nowrap segments on one line (§1.4) |
| D5 /status intro vs rows | **FIXED** — intro derived from row state (§1.5) |
| Flap hover lift | **FIXED** — hover lifts flap beyond auto cycle (§1.6) |
| Footer contact, no email implied | **FIXED** — "Contact — GitHub issues" only, 0 mailto / 0 email strings (§1.7) |

### 1.1 D1 — FIXED (e2e 8-load ×2 + my own geometry at three viewports)

The e2e 8-load test (`e2e/hero.spec.ts:36`) passed on **both** Chromium projects in my own run (19.8 s / 20.5 s), i.e. 16 loads with zero clipping. My own geometry agrees: at 1920×1080 the h1 is 567×476 px (font 116 px, line-height 118.32 px = 1.02), top 167, bottom 643 — fully inside the fold, text "JUDGE THE WORK / cold."; at 390×844 it is 122 px tall, bottom 224, three lines, no clip. The `Rise immediate` first-paint fix is the mechanism; I did not re-probe the delayed-font CLS condition because D1 is a clipping defect, not a shift defect, and the clip is absent at first paint in every load I made.

**The builder's unmeasured case — short desktop viewports — is resolved, and the answer is good news.** At 1920×842 the h1 shrinks (222 px tall, bottom 480) because its size scales with viewport height, so the +28 px from line-height 1.02 is absorbed: lead text, both hero CTAs ("Apply cold — LAB demo", "Browse open jobs") and the envelope card (top 127, bottom 510) are all visible above the fold at 842 px height (verified in `landing-1920x842.png`). The first screen fits; no new defect here.

### 1.2 D2 — FIXED (e2e routing 17/17 + my own 12-route sweep)

`e2e/routing.spec.ts` passed 9/9 on each Chromium project in my run: unknown route → 404, unknown nested route → 404, 404 links onward, `/lab/lab-01` and `/lab/lab-1` → same LabDetail, unknown lab id → honest 404, `/jobs/lab-1` → job detail, `/my-applications` → app page, sidebar tab → app page, canonical routes resolve. My own sweep confirms: `/nope` and `/nested/nope` render h1 "Page not found" naming the bad path ("/nope"), with onward buttons (Browse jobs / Attack lab / Proof / Home), inside the dashboard shell with sidebar + footer; `/lab/nope` 404s honestly instead of borrowing the lab page. LabDetail (`/lab/lab-1`, scrollH 2533) and `/jobs/lab-1`, `/my-applications` all resolve to their own pages with overflow 0. No route in the sweep served the landing page. Screenshots: `route-_nope.png`, `m-route-_nope.png` (mobile 404 clean, buttons wrap 2×2).

### 1.3 D3 — FIXED (e2e live-labels 8/8 + fresh snapshot verified by curl)

`e2e/live-labels.spec.ts` passed 4/4 on each project: `/jobs` footer block honestly labelled, shell surfaces agree, landing hero block equals footer block with a current Mechanism example, `/status` intro matches rows. The snapshot itself is verified fresh (§0.3): 10,958,538 @ 2026-11-29T08:11:05Z, ~24 min old at judge time, honestly labelled "snapshot" in the footer ("Diana testnet · chain 9800 · snapshot block 10,958,538 · recorded 2026-11-29 08:11 UTC"), in the sidebar ("Diana 9800 · snapshot / block 10,958,538"), and in the hero docket strip ("Diana block 10,958,538 (snapshot 2026-11-29)" + "RECORDED SNAPSHOT" tag). **UNVERIFIED (same gap as Rounds 3–4):** the in-browser live tick — sandbox Chromium cannot reach the Diana RPC at all, so only the snapshot branch is exercisable here; the live-sharing code path (`lib/liveBlock.ts`, 5 s retry, clamp) was verified by the e2e suite's labelling tests and by `curl` (live head above snapshot), not by watching a number advance in a browser. One-minute re-check from the user's Chrome once deployed: open `/jobs`, wait 40 s, the top-bar number must advance past 10,958,538.

### 1.4 D4 — FIXED (e2e + geometry + viewed)

`e2e/hero.spec.ts:82` passed on both projects. Geometry confirms the mechanism: the under-line is now three separate nowrap spans — "shortlist" / "3 of 3 signed" / "not on chain yet" — all on one line (top 858, bottom 875 at 1920×1080), inside the card (card bottom 943). The "ILLUSTRATION" pill below it sits at 889–913, fully inside the card with 30 px clearance — **not clipped** (an early mis-framed clip screenshot suggested otherwise; the bounding-box measurement is authoritative). Viewed at 1920×1080 and 1920×842, the line reads whole on one line.

### 1.5 D5 — FIXED (e2e + rendered intro)

`e2e/live-labels.spec.ts:107` passed on both projects. Rendered `/status` intro at 390 px reads: "Whether Coldread's moving parts are up right now. Right now the rows below are the recorded snapshot from 2026-11-29T08:11:05Z; live values swap in when Diana and the relayer answer." — the timestamp matches the rows' snapshot exactly, i.e. the intro is derived from the same state as the rows.

### 1.6 Flap — FIXED (e2e + canvas screenshots)

`e2e/hero.spec.ts:116` passed on both projects (hover changes the canvas well beyond the auto cycle). My own before/after canvas screenshots agree visibly: at rest the cream V dips to its low point; on hover the V lifts clearly (flap point rises ~35 px in the captured canvas). The auto cycle still lifts and closes on its own (Round 4). `flap-before.png` vs `flap-after-hover.png`.

### 1.7 Footer — FIXED (swept, not sampled)

Every route in the desktop sweep (12) and mobile sweep (9) carries "Contact — GitHub issues" in the footer; there are **0 `mailto:` links and 0 email-like strings** anywhere in the rendered body of any swept page. The footer text on `/jobs` reads in full: "Contact — GitHub issues / Process proof, nothing more. Independence signals, not proof of distinct humans." No email is implied anywhere I looked.

## 2. Round-4 MINORs — both closed in this build

| Finding | Verdict |
|---|---|
| N-02 `og:image` tag host (MINOR) | **FIXED** — `app/index.html` now points both `og:image` and `twitter:image` at `https://coldread-app-sepia.vercel.app/og.png` (commit `664b4f8`, in this tree but NOT in the round-4 tree — verified by merge-base). The file itself is the same verified PNG (57,303 B). |
| N-04 og.png "3 of 3 signed" unqualified (MINOR) | **FIXED** — the seal card on `og.png` now reads "Shortlist · 3 of 3 signed" with "LAB · illustration — not on chain yet" printed directly beneath it in red (viewed `app/public/og.png`). |

## 3. Round-2 findings — re-judged on this build (6/6 still fixed)

| Finding | Verdict |
|---|---|
| R2-01 mobile menu CTA blank pill | **FIXED — holds.** Visible pill in `landing-390.png`, ink on parchment, "Open the app". |
| R2-02 mobile landing CLS <0.1 | **FIXED — holds from Round 4, not re-measured this round.** The h1 first-paint change (D1) only hardens the Round-4 fix (forced break + final-state first paint); the delayed-font probe values from Round 4 (0.0075) stand unchallenged and nothing in this round's diff touches the CLS mechanism except to make first paint final. |
| R2-03 mobile envelope dead | **FIXED — holds.** Flap lifts/closes (Round 4) and now lifts on hover (§1.6); touch tap verified in Round 4. |
| R2-05 footer on app pages | **FIXED — holds.** Footer on every swept app page, desktop and mobile, including the new 404 and LabDetail pages. |
| R2-09 Diana block on mobile | **FIXED — holds, same verification gap as Rounds 3–4** (§1.3). Frozen `10,973,698` occurs 0 times in the live bundle; snapshot is the fresh read 10,958,538; live head is 10,959,744 (curl). |
| F-10 release page | **FIXED — holds from Round 3, not re-opened this round.** Untouched by the round-4 diff (verified: the fix commits touch hero/routing/live-labels/status/og only). |

## 4. Round-3 LANDED items — still holding (5/5)

| LANDED item | Check |
|---|---|
| Nav on scroll (sticky bar, "Open the app" visible) | **Holds.** Desktop top nav + mobile top bar (`HEADER.cr-mtop`, "Diana · 10,958,538") visible in every screenshot; no morphing pill anywhere. |
| Duplication gone ("How it works" once) | **Holds.** "How it works" occurs exactly twice in the bundle: nav link + section kicker. |
| Cursor follower gone | **Holds.** Zero hits for `follower` / `CursorFollower` in the bundle. |
| Lab headline honest | **Holds.** All 22 LabDetail rows read "Planned — LAB job pending" (22 hits in the bundle; viewed in `labdetail-full.png`). |
| No-loading on tab/page switches | **Holds.** H1-change timing by 20 ms poll: Jobs→Employer **130 ms**, Employer→Jobs **112 ms**, landing→Jobs **523 ms** (cold first-load, lazy chunk — no spinner, no "Loading" text; warm switches are in the Round-4 45–135 ms band). No user-visible "Loading" anywhere. |

## 5. NEW findings on this build

### MINOR — N-05. Mobile top-bar chip signals "live" while showing a snapshot number

- **Evidence:** `AppShell.tsx:98` — the mobile top bar renders `<i className="cr-dot" />Diana · {block}` with no visible "snapshot" word; the qualifier lives only in the `title` attribute (`'Diana testnet · recorded snapshot'`), which touch users cannot see. `.cr-dot` (`index.css:74`) is `background: var(--cr-live)` — the live-green dot — so the chip visually says "live" next to the snapshot block 10,958,538 (seen in `m-route-_nope.png`: green dot + "Diana · 10,958,538"). The desktop sidebar, by contrast, prints "Diana 9800 · snapshot" visibly (line 76). The page as a whole stays honest — the footer on the same screen carries the full "snapshot block … recorded …" line and the hero docket strip carries "RECORDED SNAPSHOT" — which is why this is MINOR, not MAJOR.
- **Pre-existing, not introduced by this round:** the same chip existed in the round-4 build (Round 4 §4 quotes it) and was missed then; filing it now because this round's D3 work is exactly about honest live/snapshot labelling, and this is the one surface the fix round did not cover.
- **Fix (two lines):** in the mobile chip, render `{blk.live ? 'live' : 'snapshot'}` in the visible text (as the sidebar does), and/or switch the dot to a neutral colour when `!blk.live`. Re-verify at 390 px.

No BLOCKER and no MAJOR was found on this build. The only other new observation is not a finding: the LabDetail Status column wraps "Planned — LAB / job pending" over two lines — a cell wrap, readable, not an orphan; and the 404 page has a large empty middle band, which is correct for a short page with the footer pinned to the viewport bottom.

## 6. Regression — full e2e suite

**135 passed, 7 skipped, 0 failed** (`npx playwright test --project=chromium-390 --project=chromium-1440`, 7.3 min, workers:1). The 7 skips are the desktop-project skips of mobile-only tests (delayed-font CLS, status-cards overflow, 4× CPU-throttle scroll — all 390-only specs, covered on `chromium-390`). Notably the KNOWN FLAKY lab-flow test ("no secret left the browser") **passed on this run** — the builder's 1 failure did not reproduce, consistent with the flaky-mnemonic explanation. No regression from the round-4 fix build on any Chromium project. (WebKit-390 not run: broken environment, missing `libgstreamer-1.0.so.0` — same as the brief states.)

## 7. What is genuinely strong (for the record)

- The D1 fix is correctly scoped: first-paint final state plus the Round-4 forced break, verified by a 16-load e2e pass and by geometry at three viewports — including the short 842 px viewport the builder flagged as unmeasured, which fits because the h1 scales with viewport height.
- D2 is a real routing fix, not a redirect: a genuine 404 page that names the bad path, inside the shell, with honest 404s for unknown lab ids and working deep links for `/lab/lab-1`, `/jobs/lab-1`, `/my-applications`.
- The LabDetail page (the builder's flagged judgment call) is well-shaped: honest intro copy, all 22 attacks with named expected reverts, every row labelled "ILLUSTRATION · Planned — LAB job pending", the A17 off-chain-detection limit stated on the page, and onward CTAs. No design objection.
- The honesty labelling is now consistent end to end — hero, sidebar, footer, status intro, lab rows, og card — with the single mobile-chip exception (N-05).
- Both round-4 MINORs were closed in this same build (tag host + og qualifier), so there is no leftover from Round 4 except N-05.

## 8. What must happen after sign-off (ordered)

1. **Fix N-05 (§5):** visible "snapshot" (or neutral dot) on the mobile top-bar chip; re-verify at 390 px. MINOR, one-spot change — does not need a further Judge 2 round on its own; confirm from the user's Chrome at the next check.
2. **Deploy `d99ef21` and re-verify the live bundle hash** (`index-unKbZ_Lv.js`, md5 `25ca2e85229d374a9b2d0653497fbda5`) on the sepia URL before claiming the D1–D5 fixes are live — this verdict pins the built bytes, not the live site, which still serves `664b4f8`.
3. **Live-tick re-check from the user's Chrome** once deployed (§1.3): open `/jobs`, wait 40 s, the block number must advance past 10,958,538 — the one check this VM cannot perform.

## 9. Judge's note on scope

This SIGN-OFF covers **design/frontend-QA only**: the seven round-4 fixes, the two round-4 MINORs, the Round-2/round-3 items, the LANDED items, and new design defects on the integrated `d99ef21` build (local dist via preview, hash-pinned above). It does not sign off J1's lane — the contract is still undeployed (`/api/health` returns `contract:""`, `lastBlock` advancing but no on-chain anything), the jury score, the employer/panel gaps and the attack lab's mined behaviour are all still J1's lane, and none of them enters this verdict except where a design claim touches them (stats honesty, release-page honesty, og-card labelling, lab-row honesty). I changed no code. Probe scripts and screenshots from this session are in `/tmp/crj5/` (ephemeral; `probe.json`, `landing-1920x1080.png`, `landing-1920x842.png`, `landing-390.png`, `flap-before.png`, `flap-after-hover.png`, `labdetail-full.png`, `route-_nope.png`, `m-route-_nope.png`); the rendered evidence quoted above was measured against the hash-pinned preview bundle. Full-suite regression (§6) is complete: 135 passed, 0 failed — this sign-off is final for the design/frontend-QA lane on the `d99ef21` build.
