# Coldread — Judge 2 (design/frontend-QA), Round 4 (RE-JUDGE)

**Verdict: SIGN-OFF** — in the design/frontend-QA lane only.

| Item | Value |
|---|---|
| Tree judged | `~/workspace/coldread`, HEAD `dbbe298` (`dbbe298f55e1f0f86f332ef1f885cf9e5d79d155`) |
| Live site judged | `https://coldread-app-sepia.vercel.app/` — **pinned by hash, not by trust** (see §0.1) |
| Live bundle (verified) | `/assets/index-Bib-L1-1.js`, md5 `0a6bd4381d1c2e47306f544245473127`, 227,843 B; CSS `/assets/index-BtjwXKkY.css`, md5 `b27b59afc477fda98b377bd2a124b1fd` |
| Judge | Judge 2, design/frontend-QA |
| Date | 2026-11-29, ~09:48–10:05 EET |
| Scope | The 4 Round-4 fixes (R2-02, N-01, N-02, N-03) + re-check of the 5 Round-2 fixed items, the 5 round-3 fixed items, the 5 LANDED items + any new defect the fix round introduced, on the DEPLOYED build. Contract deployment, jury score and J1's BLOCKERs/MAJORs are J1's lane, not this verdict. |

## 0. Method — and the same environment limitation, stated up front

**Live-build pinning (done by hash, not by trust).** The live `index.html` serves `index-Bib-L1-1.js`; the file downloaded from the live sepia URL is **byte-identical to the local `app/dist/` build from tree `dbbe298`** (js md5 `0a6bd438…`, 227,843 B; CSS md5 `b27b59af…`). All four fix commits are present in the live bytes: the `Rise breakAfter` + `.cr-rise-break` (`fdb2126`); the `.cr-status-cards` stacked-card CSS (`fefbdff`); `og.png` in `app/public/` (`52fb835`); the shortened sidebar status line (`dbbe298`). **This verdict is pinned to `dbbe298` as the live build.**

**How the live site was rendered.** Same limit as Round 3: this VM's Chromium cannot reach the internet (egress proxy: every HTTPS CONNECT fails `ERR_TUNNEL_CONNECTION_FAILED`; `curl` through the same proxy works). So I rendered the **byte-identical local `dist/`** via `vite preview` on `127.0.0.1:4180` in headless Chromium and measured CLS, screenshots, computed styles, geometry, tab-switch timing and tap behaviour against those exact bytes. In-page fetches to the Diana RPC and the relayer API fail inside sandbox Chromium for the same proxy reason, so live values render as their honestly-labelled snapshot fallback there; the live chain/API state was verified separately with `curl` (§0.2). Where a check could not be done in a real browser pointed at the live URL, I say so instead of claiming it.

### 0.1 The old URL now lags further — note, not a finding

`https://coldread-app.vercel.app/` still serves the old bundle `index-Dv_uuPhM.js` (`3f0c829` build) and its `/og.png` still returns HTTP 200 `text/html` (SPA fallback). The judged URL (sepia) is current; the old URL should either be re-pointed or stop being shared. This matters for N-02 (§2.3): the meta tags still point at the old host.

### 0.2 Numbers I re-ran myself

| Check | Method | Result |
|---|---|---|
| Live bundle identity | `curl` + `md5sum` vs local `dist/` | **Identical** (js `0a6bd438…`, css `b27b59af…`) — live = tree `dbbe298` |
| Mobile landing CLS, normal | Playwright, 390×844, cold cache, 6 s, 5 runs | **0.0074 in all 5 runs — PASS** (see §1.1; builder's "0.0000" not reproduced, immaterial) |
| Mobile landing CLS, delayed-font | Same, every woff2 held 800 ms (J2's method: first paint precedes the swap), 5 runs | **0.0075 / 0.0075 / 0.0039 / 0.0075 / 0.0075 — PASS** |
| Desktop landing CLS | 1440×900, 2 runs | **0.0076 / 0.0076 — PASS** |
| Job page CLS | 390×844 `0.0012`; 1440×900 `0.0203` | **PASS both** |
| Status page mobile | Rendered 390×844 | **page overflow 0, table scroll 0, 4 cards at 350 px, Detail sw=cw=316** — PASS (§2.1) |
| Status page desktop | Rendered 1440×900 | Table untouched: 960 px, 3 columns, sw=cw — PASS |
| `og.png` (live) | `curl` + `file` + md5 | **HTTP 200, `image/png`, 51,026 B, 1200×630, md5 `7a5c3537…` = local file** — PASS (§2.3) |
| Sidebar status (1440, `/proof`) | Rendered geometry | Line 1 "Diana 9800 · snapshot" 18 px, line 2 "block 10,952,050" 20 px, title holds full timestamp — **no "UTC" orphan** — PASS (§2.4) |
| Mobile hero geometry | Rendered bounding boxes, 390×844 | h1 114 px, envelope top 590, hero 1477 px — **identical to Round 3** |
| Envelope flap | Two element screenshots 2.5 s apart | **Visibly different: open (cream V) vs closed (dark V)** — lifts and closes |
| Mobile envelope tap | Touch tap on canvas, 390 px | Panel changes to `byte #575 · 0xf2` — **PASS** |
| Mobile menu CTA | Rendered, computed style | ink `rgb(27, 24, 21)` on parchment `rgb(247, 243, 234)`, 16 px, "Open the app", visible — **PASS** |
| Tab switches (clicks) | Desktop, 3× each direction | **45–135 ms**, no "Loading" text — **PASS** |
| `/proof` | Rendered 390 + 1440 | Real proof index, h1 "Proof", footer + contact present — **PASS** |
| Page overflow sweep, 390 px | `/`, `/jobs`, `/job/lab-1`, `/proof`, `/status`, `/lab`, `/employer` | **0 on all 7 routes** |
| Live API health (`curl`) | `coldread-api.vercel.app/api/health` | HTTP 200, `rpcOk:true`, `lastBlock` **10,957,603**, `contract:""` (J1 B1, not mine) |
| Diana RPC head (`curl`) | `eth_blockNumber` on `evm-testnet.qore.host` | **`0xa73326` = 10,957,606** — above the snapshot (10,952,050) |
| Frozen block `10,973,698` | `grep` live bundle | **0 hits** |

Failed resources in the sandbox renders were **only** the Diana RPC (`evm-testnet.qore.host`, tunnel failures) — the sandbox proxy artefact, not a site defect. No other console errors. Nothing else failed to load.

## 1. The 4 fixes — re-judged live

| Fix | Live verdict |
|---|---|
| R2-02 mobile landing CLS | **FIXED** — 0.0074 normal / 0.0075 delayed, 5/5 each, all <0.1 |
| N-01 status cards on mobile | **FIXED** — stacked cards, overflow 0, Detail fully readable |
| N-02 `og.png` real PNG | **PARTIALLY FIXED — MINOR remains** (file yes, tag host no; §2.3) |
| N-03 sidebar "UTC" orphan | **FIXED** — second line just "block 10,952,050" |

### 1.1 R2-02 — FIXED (re-measured with the delayed-font probe, both conditions)

**Normal condition (cold cache, 390×844, 6 s):** `0.0074, 0.0074, 0.0074, 0.0074, 0.0074` — one single shift per run at t≈214–362 ms, sources `DIV.cr-hero__art`, `P.cr-lead`, `DIV.cr-hero__ctas`, `P.cr-hero__deck`, `SPAN.cr-rise-mask`.

**Delayed-font condition (every woff2 held 800 ms, so first paint precedes the swap — the method Round 3 demanded):** `0.0075, 0.0075, 0.0039, 0.0075, 0.0075` — shifts at t≈1019–1150 ms, i.e. after the held fonts land, same sources (run 3 splits into `0.0038 + 0.0001` across `SPAN.cr-muted` / `SPAN.cr-rise-mask`). The pre-fix value under this exact probe was 0.1858; the fix is a **25× reduction**, 13× under the 0.1 bar in every run of both conditions.

**Cause confirmed:** the h1 is now 3 lines in every font — mobile h1 height 114 px, envelope top 590, hero 1477 px, byte-identical geometry to Round 3's post-swap layout. The `breakAfter={2}` break after "THE" (`Landing.tsx:83`, `.cr-rise-break` `display:block` ≤900px / `none` above, `index.css:96,486-489`) holds in both fonts, so the swap cannot grow the h1. The residual 0.0074–0.0075 is the `cold.` italic mask settling ~5 px, not the 32 px h1-wrap shift — it is present identically in the normal and delayed runs, which is why the two conditions now agree.

**One honest discrepancy, immaterial:** the builder claimed normal 5× `0.0000`; I measured 5× `0.0074`. The builder's delayed-font numbers (5× 0.0075) reproduce exactly; the normal-condition 0.0000 does not. The difference is the same sub-line mask residual and changes nothing about the verdict — 0.0074 passes by 13× — but the "0.0000" figure should not be repeated. Desktop landing (0.0076 ×2) and both job pages (0.0012 mobile, 0.0203 desktop) still pass.

### 1.2 N-01 — FIXED (rendered, 390 px)

`/status` at 390×844: **page overflow 0, body overflow 0, `.cr-status-cards` scrollWidth = clientWidth = 350**. Four data rows render as stacked cards at full 350 px width, each Part / State / Detail vertical with `data-label` headings, Detail `overflow-wrap:anywhere`, every Detail cell `scrollWidth = clientWidth = 316` (nothing clipped, nothing scrollable). The `RECORDED SNAPSHOT` tag sits on one line inside its pill. Full text of every Detail cell is readable with no swipe — the "No an… / 29T0…" truncation from Round 3 is gone (verified visually in `status-mobile.png` and by geometry). **Desktop table untouched:** at 1440 px the same rows render as a 960 px table, three columns (Part 152 / State 178 / Detail 630), sw=cw. The other `.cr-scrollx` tables keep their scroll box (`index.css:410-411,422-431`).

### 1.3 N-02 — PARTIALLY FIXED — MINOR remains (the tag host)

**The file is fixed.** `https://coldread-app-sepia.vercel.app/og.png` returns **HTTP 200, `Content-Type: image/png`, 51,026 bytes, 1200×630**, md5 `7a5c3537f2ad390aa2a6f681e9edab6a` — byte-identical to `app/public/og.png`. Viewed, it is clean and on-identity: dark hero poster, "JUDGE THE WORK cold.", seal card with the real ML-DSA-87 / ML-KEM-1024 sizes, "Testnet only" footer, no collisions.

**The tags are not fixed — and the answer to the brief's question is YES, the host must change.** `app/index.html:14` and `:20` still read:

```html
<meta property="og:image" content="https://coldread-app.vercel.app/og.png" />
<meta name="twitter:image" content="https://coldread-app.vercel.app/og.png" />
```

The old host `coldread-app.vercel.app` serves the old `3f0c829` build, which has **no `og.png`** — its `/og.png` still returns HTTP 200 `text/html` (verified this session; old bundle `index-Dv_uuPhM.js`). So a social crawler following the tags as written fetches an HTML document as the "image" and the link preview breaks — the exact defect N-02 was filed for, surviving in the tags even though the file now exists on the sepia host. **Fix (one line each):** point both tags at `https://coldread-app-sepia.vercel.app/og.png` (or at whichever host is canonical once the old URL is re-pointed), then re-verify with `curl -I` on the tag URL itself. Graded MINOR: the file, the hard part, is done and verified; the tags are a two-line change with no layout or behaviour impact.

### 1.4 N-03 — FIXED (rendered, 1440 px, `/proof`)

The collapsed-sidebar status reads line 1 **"Diana 9800 · snapshot"** (18 px high) and line 2 **"block 10,952,050"** (20 px high) — each on its own single line, no wrap, no orphan. The full timestamp lives in the `title` attribute: `"Recorded snapshot 2026-11-29 05:33 UTC"`. The footer still carries the full label. (`AppShell.tsx:70-85`, `index.css` nowrap guard.)

## 2. Round-2 findings — re-judged live (6/6 fixed)

| Finding | Live verdict |
|---|---|
| R2-01 mobile menu CTA blank pill | **FIXED — holds.** Visible pill, ink on parchment, 16 px, "Open the app". |
| R2-02 mobile landing CLS <0.1 | **FIXED** (§1.1). |
| R2-03 mobile envelope dead | **FIXED — holds.** Flap photographed open vs closed; touch tap changes panel to `byte #575 · 0xf2`. |
| R2-05 footer on app pages | **FIXED — holds.** Footer on every app page opened; landing-to-footer gap 0 px. |
| R2-09 Diana block on mobile | **FIXED — holds, same verification gap as Round 3.** Frozen `10,973,698` occurs 0 times in the live bundle; snapshot is the real read 10,952,050; live head is 10,957,606 (curl, §0.2) and the API `lastBlock` 10,957,603 is advancing — above the snapshot, so the clamp cannot hide a live value. **Gap (unchanged):** the in-browser live tick could not be watched from this VM (sandbox Chromium cannot reach the RPC at all). Re-check from the user's Chrome in one minute: open `/jobs` on mobile, wait 40 s, the top-bar number must advance. |
| F-10 release page | **FIXED — holds from Round 3, not re-opened this round.** The route and page are untouched by the four fix commits (they touch only `Landing.tsx`, `bits.tsx`, `fonts.css`, `index.css`, `Status.tsx`, `AppShell.tsx`, `og.png`, e2e); Round 3 verified it live (h1 "Release my name", honest unknown-id state). |

## 3. Round-3 STILL-BROKEN items — still fixed (5/5)

`/proof` serves a real proof index (h1 "Proof", footer + contact present); footer has contact/status with 0 px empty band; hero flap lifts and the zeros are honestly labelled (docket strip "LAB demo — contract deploying · 0 live jobs · 1 LAB job · 0 applications · Diana block 10,952,050 (snapshot 2026-11-29)"); hero is the rebuilt dark poster, not a recolour; Diana block is the fresh snapshot, not the frozen value. No regression in any of the five.

## 4. Round-3 LANDED items — still holding live (5/5)

| LANDED item | Live check |
|---|---|
| Nav on scroll (full-width sticky bar, "Open the app" visible) | **Holds.** Fixed mobile top bar (`HEADER.cr-mtop`, 56 px, "Coldread · Diana · 10,952,050") + fixed bottom tab bar (`NAV.cr-tabbar`, 57 px) in every mobile screenshot; desktop CTA visible. No morphing pill anywhere in the live bundle or CSS. |
| Duplication gone ("How it works" once) | **Holds.** "How it works" occurs exactly twice in the live bundle: nav link + section kicker. |
| Cursor follower gone | **Holds.** Zero hits for `follower` / `CursorFollower` in the live bundle. |
| Lab headline honest | **Holds.** All 22 rows read "Planned — LAB job pending" (22 hits in the live bundle). |
| No-loading on tab/page switches | **Holds.** Jobs↔Employer clicks: h1 changes in **45–135 ms** (3× each direction, desktop); no user-visible "Loading" anywhere — the only "Loading" strings in the live bundle are TanStack Query internal property names (`isLoading`, `isInitialLoading`). Page-overflow sweep: 0 on all 7 routes at 390 px. |

## 5. NEW findings on this deploy

### MINOR — N-04. `og.png` presents "Shortlist · 3 of 3 signed" with no LAB / not-on-chain qualifier

- **Evidence (the live file, viewed this session):** the seal card on `og.png` reads "Shortlist · 3 of 3 signed" with no qualifier. On the site itself, the identical line is labelled: the hero panel says "shortlist · 3 of 3 signed · not on chain yet" with an ILLUSTRATION tag. A social card is exactly where the qualifier matters most — it travels with no surrounding context, so a reader (or a jury member seeing the preview) takes "3 of 3 signed" as a live on-chain fact.
- **Fix:** add "LAB demo" or "not on chain yet" to the seal card on `og.png` (and re-export at 1200×630). One-line change to the card source; re-verify the PNG.

No BLOCKER and no MAJOR was found on this deploy. The only other new observation is not a finding: in full-page screenshots the fixed mobile bottom tab bar (`cr-tabbar`) is stitched mid-page — that is a screenshot-stitching artefact of a fixed element, not a layout defect; in normal viewport renders it sits at the bottom and content scrolls under it as designed.

## 6. What is genuinely strong (for the record)

- The CLS fix is real and correctly diagnosed: the root cause (h1 wrapping on the Inter 800 swap, 363 px in a 350 px container) was measured, the fix (forced break after "THE", 3 lines in every font) was verified under the adversarial delayed-font probe, and the builder's own regression test in `e2e/pages.spec.ts` now encodes that probe — the exact harness artefact Round 3 caught cannot silently return.
- The status page is now the best-behaved mobile page on the site: stacked cards, zero overflow, every Detail fully readable, desktop table untouched.
- The `og.png` itself is a proper asset — on-identity, correct dimensions, no text collisions — and the live file hash-matches the tree.
- Tab switches remain genuinely instant (45–135 ms), overflow is 0 on every route at 390 px, and honesty labelling is consistent end to end.

## 7. What must happen after sign-off (ordered, both MINOR)

1. **Fix N-02's tag host (§1.3):** point `og:image` / `twitter:image` at `https://coldread-app-sepia.vercel.app/og.png` (or the canonical host once the old URL is re-pointed); verify with `curl -I` on the tag URL itself, not just the file.
2. **Fix N-04:** qualify "3 of 3 signed" on `og.png` with "LAB demo" / "not on chain yet".
3. Re-check N-02 + N-04 from the user's Chrome (live tick, §2 R2-09) at the next round — neither needs a further Judge 2 round on its own.

## 8. Judge's note on scope

This SIGN-OFF covers **design/frontend-QA only**: the four fixes, the Round-2/round-3 items, the LANDED items, and new design defects on the deployed `dbbe298` build. It does not sign off J1's lane — the contract is still undeployed (`/api/health` returns `contract:""`, `lastBlock` advancing but no on-chain anything), the jury score, the employer/panel gaps and the attack lab are all still J1's NOT SIGN-OFF (Round 1: 57/100), and none of them enters this verdict except where a design claim touches them (stats honesty, release-page honesty, og-card labelling). I changed no code. Probe scripts and screenshots from this session are in `/tmp/crj4/` (ephemeral); the rendered evidence quoted above (CLS values, computed styles, geometry, timings) was measured against the byte-identical deployed bundle.
