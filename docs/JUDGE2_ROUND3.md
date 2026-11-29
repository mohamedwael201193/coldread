# Coldread — Judge 2 (design/frontend-QA), Round 3 (RE-JUDGE)

**Verdict: NOT SIGN-OFF**

| Item | Value |
|---|---|
| Tree judged | `~/workspace/coldread`, HEAD `a70a82c` (`a70a82cb3bc8fed74ae30410a0a3af2d403f1868`) |
| Live site judged | `https://coldread-app-sepia.vercel.app/` — **current build, not `3f0c829`**. See §0.1. |
| Live bundle (verified) | `/assets/index-BkKKYJT2.js`, md5 `2da09a1386bc9f1f34897dfdae188919`, 227,424 B; CSS `/assets/index-D6jJKlCm.css`, md5 `32edd627dda76b2391208ebc59734bd6` |
| Judge | Judge 2, design/frontend-QA |
| Date | 2026-11-29, ~09:12–09:45 EET |
| Scope | My 6 Round-2 findings (R2-01, R2-02, R2-03, R2-05, R2-09, F-10) + parent round-3 re-test items (5 LANDED, 5 STILL BROKEN) + any new defect the deploy introduced, on the DEPLOYED build. Contract deployment, jury score and J1's BLOCKERs/MAJORs are J1's lane, not this verdict. |

## 0. Method — and one environment limitation, stated up front

**Live-build pinning (done by hash, not by trust).** The follow-up brief said the 4 post-`3f0c829` commits were deploying to the same URL while I judged. I re-fetched mid-task: the live `index.html` now serves `index-BkKKYJT2.js` (was `index-Dv_uuPhM.js`, md5 `82f47ffa…`, at the start of this session). The new bundle is **byte-identical to the local `app/dist/` build from tree `a70a82c`** (same md5 `2da09a13…`, same CSS md5 `32edd627…`). All four commits are present in the live bytes: no `cr-side__pill` in live CSS + CSS active pill (`92b0b9a`); mobile hero `padding-top:72px` + display clamp 40px (`6829387`); Apply/Reviewer out of the boot bundle — main bundle 265,313 → 227,424 B, `"You apply without a wallet"` 0 hits, `"abandon"` 0 hits (`23a89cd`); `a70a82c` is docs-only. **This verdict is pinned to `a70a82c` as the live build.**

**How the live site was rendered.** This VM's Chromium cannot reach the internet: with the egress proxy set, every HTTPS CONNECT fails (`ERR_TUNNEL_CONNECTION_FAILED`, reproduced on `example.com` and on the live site; plain HTTP gives `ERR_EMPTY_RESPONSE`), while `curl` through the same proxy works — an environment limitation, not a site defect. So I rendered the **byte-identical local `dist/`** (md5-verified above) via `vite preview` on `127.0.0.1:4180` in headless Chromium and measured CLS, screenshots, computed styles, geometry, tab-switch timing and tap behaviour against those exact bytes. In-page fetches to the Diana RPC and the relayer API fail inside sandbox Chromium for the same proxy reason, so every live value renders as its honestly-labelled snapshot fallback there; the live chain/API state was verified separately with `curl` (§0.2). Where a check could not be done in a real browser pointed at the live URL, I say so instead of claiming it.

**My Round-2 file is not in the repo** (`docs/` holds only `JUDGE1_ROUND1.md`; no `JUDGE2_ROUND2.md` exists). The six findings below are as briefed by the parent; I re-verified each against the live build rather than trusting the brief.

### 0.1 The old URL now lags — note, not a finding

`https://coldread-app.vercel.app/` still serves the old bundle `index-Dv_uuPhM.js` (`3f0c829` build). The brief's "byte-identical bundle" line was true for the `3f0c829` deploy and is **no longer true**: the two URLs now differ by 4 commits. A judge opening the old URL sees the pre-fix mobile hero and the framer-motion pill. The judged URL (sepia) is current; the old URL should either be re-pointed or stop being shared.

### 0.2 Numbers I re-ran myself

| Check | Method | Result |
|---|---|---|
| Live bundle identity | `curl` + `md5sum` vs local `dist/` | **Identical** (js `2da09a13…`, css `32edd627…`) — live = tree `a70a82c` |
| Mobile landing CLS | Playwright, 390×844, cold cache, 6 s, 5 runs | **0.1858 in all 5 runs — FAILS the <0.1 bar** (see R2-02) |
| Mobile landing CLS, reduced motion | Same, `reducedMotion: reduce`, 2 runs | **0.1858 in both** — animation exonerated, font swap implicated |
| Desktop landing CLS | 1440×900, 2 runs | **0.0076 / 0.0104 — PASS** |
| Job page CLS | 390×844 `0.0012`; 1440×900 `0.0203` | **PASS both** |
| Mobile menu CTA | Rendered, computed style after sheet settles | ink `rgb(27,24,21)` on parchment `rgb(247,243,234)`, 16px, text "Open the app" — **PASS** |
| Mobile hero geometry | Rendered bounding boxes, 390×844 | hero 1477px; CTAs bottom 566; panel top 590; **envelope top 630, 214px visible on first paint** — **PASS** |
| Envelope flap | Two element screenshots 2.5 s apart | **Visibly different: flap open (cream V) vs closed (dark V)** — lifts and closes on the cycle |
| Mobile envelope tap | Touch tap on canvas, 390px | Panel text changes to `byte #1,125 · 0xa4` — **PASS** |
| Tab switches | Click → `h1` change, desktop + mobile, 3× each direction | **40–109 ms**, no pill element, no "Loading" text — **PASS** |
| Lazy Apply page | `/apply/lab-1` after idle prefetch | Renders, h1 "Apply cold", **no "Loading" text** — **PASS** |
| `/proof` | Rendered 390 + 1440 | Real proof index, h1 "Proof", footer + contact present — **PASS** |
| `/me/release/:appId` | Rendered unknown appId | Real page, h1 "Release my name", honest "No application with id … in this browser" — **PASS** |
| Live API health (`curl`) | `coldread-api.vercel.app/api/health` | HTTP 200, `rpcOk:true`, `lastBlock` **10,956,182 → 10,956,736** across this session (advancing), `contract:""` (J1 B1, not mine) |
| Diana RPC head (`curl`) | `eth_blockNumber` on `evm-testnet.qore.host` | **`0xa72f8f` = 10,956,689** — above the snapshot (10,952,050), below the old frozen value (10,973,698) |
| `og.png` (live) | `curl -I` | HTTP 200, `Content-Type: text/html` — **still the SPA fallback, file still missing** (J1 M8, unchanged) |

Failed resources in the sandbox renders were **only** the Diana RPC (`evm-testnet.qore.host`, 5× tunnel failures) — the sandbox proxy artefact, not a site defect. No other console errors. Nothing else failed to load.

## 1. Round-2 findings — re-judged live

| Finding | Live verdict |
|---|---|
| R2-01 mobile menu CTA blank pill | **FIXED** |
| R2-02 mobile landing CLS <0.1 | **NOT FIXED — MAJOR** (this round's §4, finding R2-02) |
| R2-03 mobile envelope dead | **FIXED** |
| R2-05 footer on app pages | **FIXED** |
| R2-09 Diana block on mobile | **FIXED** (with the §1.5 verification gap) |
| F-10 release page | **FIXED** |

### 1.1 R2-01 — FIXED (rendered proof, not code trust)

Mobile menu sheet at 390px: the CTA reads **"Open the app"** in ink `rgb(27, 24, 21)` on a parchment pill `rgb(247, 243, 234)`, 16px — photographed in `menu-390.png` (screenshot taken this session; the pill is visibly labelled, links "How it works / Proof / For judges" above it). The `f35662b` specificity fix is in the live CSS. The Astragal-class empty-pill defect is gone on the live build.

### 1.2 R2-02 — NOT FIXED — MAJOR

**Evidence (this session, deployed bytes, cold cache):** mobile landing CLS **0.1858 in 5/5 runs** (run values identical to 4 decimals), a single deterministic shift at t≈276–425 ms whose sources are `DIV.cr-hero__art`, `P.cr-lead`, `DIV.cr-hero__ctas`, `P.cr-hero__deck`, `SPAN.cr-rise-mask`. Desktop landing passes (0.0076 / 0.0104); both job pages pass (0.0012 mobile, 0.0203 desktop). The defect is mobile-landing-only — the exact viewport the `3dc939e` fix targeted.

**Cause narrowed, not guessed:** with `prefers-reduced-motion: reduce` the CLS is **still 0.1858 in 2/2 runs** (shifts at 238 ms / 571 ms). The rise animation is therefore exonerated; what remains is the **display-font swap** reflowing the hero headline, deck, lead and CTAs after first paint — i.e. `fonts.css`'s `font-display: block` + fallback stack did not prevent the swap on mobile. The failed RPC fetches cannot be the cause: the shift sources are hero nodes only, and the block-number text (the only RPC-dependent content) sits in the docket strip / top bar, neither of which appears in any shift source. J1's Round-1 re-measurement (1 fail in 3) already warned this fix was marginal; on the deployed `a70a82c` build it now fails deterministically — the `6829387` mobile hero tightening (display 54→40px, tighter stack) plausibly made the reflow land identically every run.

**Fix:** make the fallback metrically match the display face (e.g. `size-adjust` + `ascent-override` / `descent-override` / `line-gap-override` on the Instrument Serif fallback in `fonts.css`), or reserve the hero's space so the swap cannot move layout; do **not** just re-assert the current `font-display` setup. Re-measure mobile landing CLS 5× cold-cache and record every value — all five must be <0.1, not the best one.

### 1.3 R2-03 — FIXED (flap photographed lifting)

The envelope canvas **animates** (element screenshots 3 s apart differ: 82,602 vs 70,953 bytes), and two frames 2.5 s apart show the two flap states directly: frame A the flap **open** (cream V, bytes visible), frame B the flap **closed** (dark V covering the top). The copy on the page says exactly this ("the flap lifts and closes on the same slow cycle"), and the code in the live bundle drives it (`flap` flag in the envelope field). Touch-tap on the 390px canvas changes the panel to `byte #1,125 · 0xa4` with the RECORDED explanation — the mobile envelope is inspectable, not dead. The 390px first paint now shows the envelope's top 214px (envelope top 630 in an 844px viewport; hero 1477px, CTAs bottom 566, panel top 590 — the `6829387` numbers reproduced exactly in the render).

### 1.4 R2-05 — FIXED

The shared `Footer` renders on every app page I opened: `/jobs`, `/proof`, `/status` (and `/me/release/:appId`) all show the full footer — Product / For judges / Resources columns, **"Contact — GitHub issues"** link, Status link, and the block bar (`Diana testnet · chain 9800 · snapshot block 10,952,050 · recorded 2026-11-29 05:33 UTC` in the sandbox fallback; live values swap in via the poll). The landing-to-footer gap measures **0px** at 390px (footer top = previous section bottom = 7082) — the ~120px empty band from round 3 is gone (footer padding 48→32px, final padding 40→24px in `d7e0388`, present in live CSS).

### 1.5 R2-09 — FIXED, with one stated verification gap

The frozen value **10,973,698 occurs 0 times** in the live bundle; the snapshot anchor is the fresh real read **10,952,050 (2026-11-29T05:33:05Z)**; the mobile top bar renders `Diana · 10,952,050` (`cr-mtop__net`, with the honest `title` "recorded snapshot" in the sandbox). The live head right now is **10,956,689** (curl, §0.2) — above the snapshot, so `displayBlock`'s clamp cannot hide a live value the way the old above-head snapshot did; the API's `lastBlock` advances in step (10,956,182 → 10,956,736 this session). **Gap:** I could not watch the number tick upward inside a real browser pointed at the live site, because sandbox Chromium cannot reach the RPC at all (proxy, §0). The poll code (`liveBlock.ts`: 30 s poll, RPC first, `/api/health` fallback, snapshot fallback labelled) reads correct and both sources are live and advancing — but the in-browser live swap is **supported, not directly observed**. Re-check from the user's Chrome in one minute: open `/jobs` on mobile, wait 40 s, the top-bar number must advance.

### 1.6 F-10 — FIXED

`/me/release/:appId` is a real route (`App.tsx:52` in the tree; route present in the live bundle) rendering a real page: h1 **"Release my name"**, `data-testid="release-page"`, and for an unknown id the honest state — "No application with id … in this browser" plus the vault/recovery-words banner — instead of the old catch-all landing page. The page states the release gating honestly (shortlist-only; unavailable until the contract deploys). No "Loading" text anywhere on it.

## 2. Round-3 STILL-BROKEN items — re-judged live (5/5 fixed)

| Round-3 item | Live verdict |
|---|---|
| `/proof` serves the landing page | **FIXED** — real proof index: h1 "Proof", "Every claim has a hash behind it — or says so", LAB job card ("LAB · Open · panel 3 reviewers · cap 3", "Read the proof"), and the honest banner "No live proof exists yet — the contract is not deployed. Live proofs appear here the moment a job is created on chain." Footer + contact present on the page. |
| Footer: no contact/status + 120px empty band | **FIXED** — contact (`/status` page with a Contact section: "open an issue on GitHub — that is the project's contact route. There is no email address for the project") + footer "Contact — GitHub issues" link on every app page; band measured 0px (§1.4). |
| Hero flap does not lift + 3 zero stats | **Flap FIXED** (photographed open vs closed, §1.3). **Stats resolved-as-honest:** the docket strip reads "LAB demo — contract deploying · 0 live jobs · 1 LAB job · 0 applications · Diana block 10,952,050 (snapshot 2026-11-29)" with LAB / RECORDED SNAPSHOT tags. The zeros are still zeros because there is no contract (J1 B1 — not a design fix), but they are now labelled snapshot, not presented as live stats. No fake-stat defect remains in design's lane. |
| Identity recoloured, not rebuilt | **FIXED at the hero; system coherent below it.** The hero is a rebuilt dark poster: near-black ground, huge "JUDGE THE WORK / cold." display type (serif italic "cold." in red), the envelope mosaic as the visual anchor with ledger steps (APPLY → COMMIT → REVEAL → SIGN → RELEASE), "Pause motion" control, and the honest docket strip. This is not the v2 cream hero recoloured — the layout, type scale and artefact are new. Below the hero the cream editorial sections continue (7 distinct h2 sections, no duplication); that is one coherent system, not a recolour of the same hero. |
| Diana block frozen at 10,973,698 | **FIXED** — value absent from the live bundle; snapshot refreshed to 10,952,050; live head 10,956,689 above it (§1.5). |

## 3. Round-3 LANDED items — still holding live (5/5)

| LANDED item | Live check |
|---|---|
| Nav on scroll (full-width sticky bar, "Open the app" visible) | **Holds.** Fixed 64px bar in every screenshot (1440 + 390); desktop CTA visible; mobile menu button visible. No morphing pill anywhere in the live bundle or CSS. |
| Duplication gone ("How it works" once) | **Holds.** "How it works" occurs exactly twice in the live bundle: nav link + the section kicker. The section's h2 is "Three steps. No names until the last one." Full h2 inventory (7 sections) shows no repeats. |
| Cursor follower gone | **Holds.** Zero hits for `follower` / `CursorFollower` in the live bundle; no blend-mode cursor code. |
| Lab headline honest | **Holds.** All 22 rows read "Planned — LAB job pending" (22 hits in the live bundle). |
| No-loading on tab/page switches | **Holds — and faster than the bar.** Jobs↔Employer switches: h1 changes in **40–109 ms** (3× each direction, desktop + mobile); no `cr-side__pill` element exists any more (CSS active pill, `92b0b9a`); the only "Loading" strings in the live bundle are TanStack Query internal property names (`isLoading`, `isInitialLoading`) — no user-visible "Loading…" anywhere; lazy `/apply/lab-1` renders with no spinner (`Suspense fallback={null}` + idle prefetch). |

## 4. NEW findings on this deploy

### MAJOR — N-01. Status page table clips its Detail column on mobile (default view unreadable)

- **Evidence (rendered, 390px):** on `/status` the table is 680px wide in a 390px viewport (`.cr-scrollx`: `clientWidth 350`, `scrollWidth 680`, `overflow-x: auto`). The Detail column's right edge sits at x=700 — off-screen. The default view shows mid-word truncation with no affordance: "No an… / 29T0…", "Block… / 29T0…", "Not d… / Recor…", "2026 / eth_cl… / testne…". The content *is* reachable by horizontal swipe, but nothing signals that, and a judge's first look reads as a broken table.
- **Also in the shot:** the `RECORDED SNAPSHOT` tag wraps onto two lines inside its pill at this width.
- **Fix:** at ≤900px render the status rows as stacked cards (Part / State / Detail vertically, Detail wrapping), or let the table columns wrap and drop the fixed 680px width; keep tags on one line (`white-space: nowrap`). Re-check at 390px: every Detail cell fully readable with no horizontal scroll.

### MINOR — N-02. `og.png` still missing; social meta still points at a fake 200 (J1 M8, unchanged)

- **Evidence (live, this session):** `curl` on `https://coldread-app-sepia.vercel.app/og.png` returns HTTP 200 with `Content-Type: text/html` (SPA fallback); `app/public/` still has no `og.png` and `index.html` still references it for `og:image` / `twitter:image`. Carried over from J1, not fixed by any commit in this deploy.
- **Fix:** ship a real 1200×630 `og.png` in `app/public/` and verify `curl` returns `image/png`, or drop the two tags.

### MINOR — N-03. Sidebar status line wraps with "UTC" orphaned (desktop app shell)

- **Evidence (rendered `/proof`, 1440px):** the collapsed-sidebar status reads "Diana 9800 · snapshot / block 10,952,050 · / recorded 2026-11-29 05:33 / UTC" — "UTC" alone on its own line. Cosmetic only.
- **Fix:** shorten the sidebar line (e.g. "Diana 9800 · snapshot 10,952,050" with the timestamp in a `title` attribute) or allow the sidebar a wider status block.

## 5. What is genuinely strong (for the record)

- The hero is now the best thing on the site: a real visual artefact (a 4,627-byte ML-DSA-87 signature rendered as a breathing envelope whose flap visibly opens and closes), honest labels everywhere it matters (RECORDED / LAB / SNAPSHOT / ILLUSTRATION), and a docket strip that states the zeros instead of hiding them.
- The deploy pipeline finally did what the user ordered: 4 commits went from tree to the live URL inside this judging session, and the live bytes hash-match the tree — the B7 "live lags the tree" condition is closed for this build (modulo the old URL, §0.1).
- Tab switches are genuinely instant (40–109 ms to the new heading), the lazy crypto split shrank the boot bundle by ~38 kB, and the no-loading rule holds on every route I opened, including the lazy Apply page.
- Honesty labelling is consistent end to end: `/proof` says no live proof exists yet, `/status` says snapshot where it is snapshot, the release page says release is unavailable until the contract deploys.

## 6. What must happen before sign-off (ordered)

1. **Fix R2-02 (mobile landing CLS).** Metric-matched fallback or reserved hero space; then 5× cold-cache mobile-landing CLS, every run <0.1, values recorded. This is the only Round-2 item still failing.
2. **Fix N-01 (status table on mobile).** Stacked cards or wrapping columns; re-check at 390px with no horizontal scroll.
3. **Fix N-02 (`og.png`).** One file or two deleted tags.
4. Re-check N-03 + the R2-09 live-tick from the user's Chrome (§1.5).
5. Re-run Judge 2 Round 4 pinned to the then-live bundle hash. Nothing else in this verdict blocks: the six Round-2 fixes are 5/6 live, all five round-3 STILL-BROKEN items are fixed, and all five LANDED items hold.

## 7. Judge's note on scope

I judged the deployed build at `a70a82c` as instructed in the follow-up brief (live checks re-pinned from `3f0c829` when the deploy landed mid-session). The contract-not-deployed state, the empty ledger, the employer/panel gaps and the jury score are J1's lane (J1 Round 1: NOT SIGN-OFF, 57/100); none of them enters this verdict except where a design claim touches them (stats honesty, release-page honesty). I changed no code. Screenshots and probe scripts from this session are in `/tmp/crj3/` (ephemeral); the rendered evidence quoted above (CLS values, computed styles, geometry, timings) was measured against the byte-identical deployed bundle.
