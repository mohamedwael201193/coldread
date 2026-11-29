# Coldread — Judge 1 (jury perspective), Round 2

**Verdict: NOT SIGN-OFF**

| Item | Value |
|---|---|
| Tree judged | `~/workspace/coldread`, HEAD `d99ef21` (`d99ef21a27a26accbc5185b21eac324daca92cc0`) |
| Base of the round-4 diff | `664b4f8` (14 commits, 18 files changed, +700/−61) |
| Live site judged | **NOT the tree.** Live sepia serves `664b4f8` (bundle `index-Bib-L1-1.js`) — the round-4 base, 14 commits behind the tree. See §5. |
| Judge | Judge 1, jury perspective, official rubric (Works 25 / QoreChain tech 25 / Post-quantum correctness 20 / Originality 15 / Clarity-UX-docs 15) + Liviu workshop doctrine |
| Date | 2026-11-29, ~10:35–10:45 EET |
| Method | Read `docs/JUDGE2_ROUND4.md` and `docs/JUDGE1_ROUND1.md`; read the full diff `664b4f8..d99ef21` (not builder summaries); re-ran every suite in §0 myself against the built `app/dist` served by my own `vite preview` on `:4180`. Nothing taken on builder trust. |

## 0. Numbers I re-ran myself (all green unless stated)

| Suite | Command (this session) | Result |
|---|---|---|
| `tsc` | `npx tsc --noEmit` in `app/` | **Clean, exit 0** |
| App vitest | `npx vitest run` in `app/` | **104 passed (104), 14 files** — confirms the brief's count |
| New e2e specs | `npx playwright test e2e/hero.spec.ts e2e/routing.spec.ts e2e/live-labels.spec.ts --project=chromium-390 --project=chromium-1440` against my own preview of the `d99ef21` dist | **34 passed, 0 failed (2.2 min)** — D1/D2/D3/D4/D5/flap all green on both projects |
| Preview identity | `curl http://localhost:4180/` + bundle grep | Serves `index-unKbZ_Lv.js`; bundle contains `Page not found`, snapshot `10958538`, date `2026-11-29` — the `d99ef21` build |
| Live API health (curl) | `https://coldread-api.vercel.app/api/health` | HTTP 200, `rpcOk:true`, `lastBlock` `10959554`, **`contract:""`, `ok:false`** — B1 unchanged |
| Diana RPC head (curl) | `eth_blockNumber` on `evm-testnet.qore.host` | `0xa73ac3` = **10,959,555** — snapshot `10,958,538` (08:11 UTC) is ~1,017 blocks / ~24 min behind at verdict time, i.e. normal snapshot ageing, not staleness of the fix |
| Live sepia bundle (curl) | `https://coldread-app-sepia.vercel.app/` | Still `index-Bib-L1-1.js` = `664b4f8` — the judged build is **not deployed** (B7) |
| Live sepia `og.png` (curl) | `GET /og.png` + md5 | HTTP 200, **57,303 B, md5 `28fbc2ca…` = tree `app/public/og.png`**; live `index.html` `og:image` points at the sepia host — J2 N-02/N-04 closed **live** |
| GitHub deployments | `gh api repos/mohamedwael201193/coldread/deployments` | **0 deployments** — B7 unchanged |
| Full Playwright suite | — | **NOT re-run by me.** The brief reports 134 passed / 1 failed (known flaky `lab-flow` "no secret left the browser", mnemonic drew the word "motion") / 7 skipped; I did not reproduce that failure and do not independently confirm the 134 number. The 34 new-spec tests I did run are a subset, all green. |
| Foundry / API vitest / Slither / mutation | — | **NOT re-run this round.** The round-4 diff touches no contract, API, or test-count file, so Round 1's 210/21/5, 40/40, 26/26 numbers stand unchallenged and un-re-verified. |

### 0.1 Environment incident during this session (recorded, not a finding)

Mid-session the exec service restarted: it killed the concurrent e2e run another agent had started at 08:35 UTC (its `test-results/` artefacts vanished; only `.last-run.json` `{"status":"passed","failedTests":[]}` survived, which I do **not** rely on) and killed the preview on `:4180`. I started my own preview (`npm run preview -- --port 4180`, free 1,426 MB ≥ 800 MB per the brief; HTTP 200 confirmed) and ran the three new specs myself — the 34/34 above is my run, not the killed one. WebKit still cannot run on this VM (`libgstreamer-1.0.so.0` missing) — same environmental limit as Round 1; all WebKit results remain absent, not failed.

## 1. The round-4 fixes — judged on their own merits: 7/7 fixed (+ footer, + og)

| Fix | Verdict | Evidence |
|---|---|---|
| D1 hero "cold." clipped at 1920px (CRITICAL) | **FIXED** | `hero.spec.ts` 8-load test **passed on both projects in my run**. Code is structurally sound: `Rise` gains `immediate` (`bits.tsx:38–40,90–92`) — hero h1 renders `initial="show"` + `animate="show"`, no `whileInView` gating, so no JS-timing failure mode can hide it; `Landing.tsx:83` is the only `immediate` use. Mask hardened: line-height 0.94 → 1.02, bottom padding 0.08em → 0.20em (`index.css`). The builder's fontTools root-cause measurement (glyph ink to 0.01em below baseline) I did **not** re-run — but the fix does not depend on it: even if the measurement were wrong, `immediate` + the larger mask remove the failure mode the test asserts. |
| D2 SPA fallback served landing for any route (CRITICAL) | **FIXED** | `routing.spec.ts` 10 tests × 2 projects **all passed in my run**. Real `NotFound.tsx` (shows the asked-for path, links onward), catch-all now renders it inside the shell (`App.tsx:103–106`, old `<Route path="*" element={<Landing />}>` deleted), `/jobs/:id`, `/my-applications`, `/lab/:id` resolve; unknown lab id 404s (`LabDetail.tsx:19`). Bundle contains `Page not found`. |
| D3 Diana snapshot stale ~2.5h | **FIXED in code; live polling UNVERIFIED** | Snapshot refreshed to a real read: `10,958,538` at `2026-11-29T08:11:05Z` (`snapshot.json`), and the Mechanism curl example now shows the same read (`0xa736ca`, dated 2026-11-29, `Landing.tsx:218–221`) — internal consistency verified. `liveBlock.ts` now shares the last live value module-wide (`sharedLive`), first read on mount, 5 s retry (`liveBlock.ts:49–51,62–79`). `live-labels.spec.ts` D3 tests **passed in my run — but only in the snapshot branch**: this VM's Chromium cannot reach the Diana RPC or the API at all, so the live branch (block advancing on the 30 s poll, surfaces agreeing while live) was **not exercised by any test I ran**. See MINOR n2. |
| D4 envelope "yet" orphan | **FIXED** | Three `cr-nowrap` segments (`Landing.tsx:112–116`); the old whole-line `white-space: nowrap` that forced overflow removed (`index.css`); `hero.spec.ts` D4 test **passed on both projects in my run** (3 segments, each one line, inside the card). |
| D5 /status intro vs rows | **FIXED** | Intro is now derived from the same state as the rows (`Status.tsx:22–28`: `apiLive` + `blk.live` four-way branch); `live-labels.spec.ts` D5 test **passed in my run** (all-snapshot branch: intro carries the snapshot timestamp, zero LIVE tags). The `displayBlock` clamp (`ledger.ts`: live shown only when ≥ snapshot) and the footer live/snapshot branches (`Footer.tsx:42–45`) agree with it. |
| Flap hover lift | **FIXED** | Hover adds up to +0.5 lift (max 1.5×, beyond the auto cycle), eased ~140 ms (`EnvelopeField.tsx:133–136,223–225`); `hero.spec.ts` flap pixel-diff test **passed on both projects in my run** (>0.2% of canvas pixels change on hover with motion paused). |
| Footer contact | **FIXED** | `Footer.tsx:36` "Contact — GitHub issues" only; `Status.tsx:84–88` explicitly states "There is no email address for the project". Grep sweep: no `mailto` and no email address anywhere in `app/src` except the candidate's own contact field (`Apply.tsx:285`, the applicant's data, not a project contact) and the leak-checker copy (`misc.tsx:38`). |
| J2 N-02 og tag host + N-04 og qualifier (in tree at `664b4f8`, the round base) | **FIXED — including live** | `og:image` / `twitter:image` now point at `https://coldread-app-sepia.vercel.app/og.png` (`app/index.html:14,20`); the PNG viewed this session carries "LAB · illustration — not on chain yet" directly under "Shortlist · 3 of 3 signed", clean layout, no collisions; live file is byte-identical to the tree file (§0). Both J2 MINORs from Round 4 are closed. |

**Round-4 scope verdict:** everything the parent asked for in this round is done and verified where verification was possible in this VM. The two gaps (live polling, CLS re-measure) are marked UNVERIFIED in §4, not passed.

## 2. Jury score (project as it stands)

| Rubric line | Round 1 | Round 2 | Why |
|---|---|---|---|
| Works 25 | 5 | **5** | Unchanged. Still zero chain footprint: no contract, no jobs, no applications, no mined lab (B1–B4). The round-4 fixes make the LAB demo navigable and honest, but add no working function. |
| QoreChain tech 25 | 18 | **18** | Unchanged. No deployment, no gas measurement, no QCAI, no Slither re-run. The 404/routing/live-block work is app completeness, not chain-tech depth. |
| Post-quantum correctness 20 | 13 | **13** | Unchanged. Contract untouched this round; zero is anchored on chain (B1, B3, B6). |
| Originality 15 | 13 | **13** | Unchanged. Idea intact and differentiated; no new originality evidence. |
| Clarity-UX-docs 15 | 8 | **10** | **+2.** Seven parent defects + two J2 MINORs verified fixed in the built tree (D1 legibility, D2 routing, D3/D5 honesty labelling, D4, flap, footer, og). Held back: still **no README**, docs still 6 + 3 judge files of the plan's 20+, M4/M9 counts still stale (§3), and the live site does not serve any of it yet (B7) — a jury opening the live URL still sees D1–D5. |
| **Total** | **57** | **59 / 100** | Plan v2 was judged 87. As built, Coldread is **28 points under its plan and 27 under the track leader** (Sealed Disclosure 86). Not submittable. |

## 3. BLOCKERs — unchanged, re-verified this session

### B1. Contract not deployed — zero on-chain anything (unchanged)
- **Evidence (fresh):** `evidence/ledger.json` still `{"contract":"","deployBlock":"0","jobs":{},"txs":[]}`; live `/api/health` still `contract:""`, `ok:false` (§0). The round-4 diff touches no deploy artefact.
- **Fix:** unchanged from Round 1 — owner faucet claim to `qor10ay8wr50sxst5rwexd7a55nk9yzlk5d86nd9lz`, then `node contracts/script/deploy.mjs`; record in `contracts/deployments/diana.json` + `evidence/ledger.json`.

### B2. No named external employer; fee `"0"` (unchanged)
- No commit in `664b4f8..d99ef21` touches `ops/params.json` or `Employer.tsx`. The fee line still reads LAB demo.

### B3. No independent panel; no real KEM keys or recipient cards (unchanged)
- `app/public/cards/` still does not exist; `evidence/` still holds only `ledger.json` (+ judge screenshots). Panel is still the 3 LAB accounts in `ops/team-accounts.json`.

### B4. Attack lab 0/22 mined (unchanged — but the page is now reachable)
- All 22 rows still read "Planned — LAB job pending" (`Lab.tsx`, now shared via `LabAttacksTable` with `LabDetail`). The D2 fix means a judge can now actually open `/lab/lab-1` and read the plan — the plan is honest, the mining is still zero. B4 is deploy-gated on B1.

### B5. No README; docs 6 of 20+ (unchanged)
- `ls README.md` → still no such file. `docs/` = the 6 Round-1 files + 3 judge verdicts (9 files). No `INDEX.md`, `PROTOCOL.md`, `ARCHITECTURE.md`, `THREAT_MODEL.md`, `EVIDENCE.md`, `CONSENT.md`, `RECRUITING.md`, `AUDIT.md`, `FAILURE_CASES.md`, `AI_USAGE.md`, `SECURITY_REVIEW.md`, no employers/reviewers register.

### B6. Wallet decision A2 half-compliant; QoreX missing entirely (unchanged)
- No QoreX integration anywhere in the round-4 diff (verified by reading the full diff). Candidate no-wallet flow still compliant; employer/panel QoreX Pattern A + the live-probe gate still unbuilt and un-runnable until B1.

### B7. Live site lags the tree; no GitHub auto-deploy linkage (narrowed, still a BLOCKER)
- Live sepia serves `664b4f8` (bundle `index-Bib-L1-1.js`); tree HEAD is `d99ef21`, 14 commits ahead. The gap narrowed from Round 1's 18 commits and now consists **only of this round's fixes** — but the jury reads the live site, and the live site still shows D1–D5. `gh api …/deployments` → still **0**. The deploy is blocked on Vercel credential access (parent handling); until the link exists and a deploy lands, every tree fix is invisible to the jury.

## 4. MAJORs — carried, with two status changes

| MAJOR | Status |
|---|---|
| M1 `neverRevealable` return name inverted | **Still open.** `contracts/src/Coldread.sol:690` still `returns (bool revealable, uint8 reason)`. Contract untouched this round. |
| M2 Gas / log / tx-size probes unrun | **Still open.** Deploy-gated on B1. |
| M3 No QCAI; Slither not re-runnable here | **Still open.** No QCAI evidence in the diff; Slither still not installed on this VM. |
| M4 Coverage % unobtainable; filed counts stale | **Still open.** `docs/COVERAGE.md:52` still says "unit **196**" (Create 24, Commit 21, Release 12); `docs/PQ_CHECKLIST.md:4` still says "real-crypto 5+2". Round 1 measured unit 200 / real-crypto 21. Not touched this round. |
| M5 Size caps looser than plan | **Still open.** `Coldread.sol:27,29,30` still 16/10/14 KB. |
| M6 `panelMultisig` stored-only | **Still open.** Still stored at `:393`, in `paramsHash` at `:313,:774`, enforced nowhere. |
| M7 Mobile landing CLS marginal | **PARTLY CLOSED — new gap.** J2 Round 4 measured 0.0074/0.0075 (25× reduction, PASS) on the pre-D1 build. But the D1 fix changed `line-height` 0.94 → 1.02 and mask padding 0.08em → 0.20em, and **no CLS measurement exists on `d99ef21`** — the new e2e specs assert geometry, not CLS. Downgraded to MINOR n1 below. |
| M8 `og.png` missing / fake 200 | **CLOSED.** File + tags + qualifier all verified, including live (§1). |
| M9 `PROBES.md` stale | **Still open.** `docs/PROBES.md:172,176` still say "re-run pending" / "M00 re-run pending" after MUTATION.md Run 3 closed both. |

## 5. MINORs (new + carried)

- **n1 (NEW). No CLS measurement on `d99ef21`.** The D1 line-height change (0.94 → 1.02) alters the hero layout the CLS fix depended on; J2's 0.0074 was measured on the pre-change build. Re-measure mobile landing CLS 5× cold-cache (normal + delayed-font probe) on the deployed build; add a CLS assertion to `e2e/hero.spec.ts` so the fix cannot silently regress. J2's lane; does not block this verdict's D1 FIXED (geometry passes), but the CLS claim must not be repeated for this build until re-measured.
- **n2 (NEW, UNVERIFIED — not a failure). Live Diana polling from a real browser.** The shared-`liveBlock` fix and the 5 s retry are sound in code, and the snapshot branch passes — but no test in this VM exercised the live branch (Chromium cannot reach the RPC/API here). Re-check from the user's Chrome: open `/jobs`, wait 40 s, the footer/sidebar block must advance past `10,958,538` and carry the LIVE tag. Until then D3's live half is UNVERIFIED, not confirmed.
- **n3 (carried, m3). `reverify` PASSes vacuous on an empty ledger.** Checks still PASS with "0 mismatch(es)" over 0 rows until B1 lands. Consider SKIP for 0-row checks.
- **n4 (carried, m4). LAB demo panel keys use a public test mnemonic — labelled, acceptable.** `Apply.tsx:33`, LAB-only, never presented as real panel keys. No fix needed.
- **n5 (carried, m5). Hero "0 live jobs · 0 applications" is honest, not a defect.** The zeros are the Works gap (B1), not a labelling gap.
- **n6 (carried, m6). Fest page `/p/coldread` unverified by this judge.** Not checked this round; do not list a fest URL in the submission until it is checked live.

## 6. What is genuinely strong (for the record)

- The round-4 fix round is the most disciplined one yet: every fix carries its own regression test, the tests assert geometry/labels rather than trusting the fix, and my independent re-run of all 34 passed first time. The D1 diagnosis (animation state, not glyph overflow) is the right kind of root-causing, and `immediate` removes the failure mode rather than papering over it.
- Honesty labelling got strictly better: the `/status` intro can now never disagree with its rows by construction (same state), the snapshot and the Mechanism example are the same real read, and the og card now carries the qualifier exactly where it travels without context.
- The routing fix is complete, not partial: 404 page, plural deep links, zero-padded ids, unknown lab ids, and the canonical routes all covered by tests that also assert the landing page does **not** leak in as a stand-in.

## 7. What must happen before Round 3 (ordered)

1. Owner: faucet claim → deploy contract (B1). Still the critical path; everything chains off it.
2. Coordinator: link Vercel projects to GitHub (B7) and deploy `d99ef21`; verify the live bundle serves it and a GitHub deployment object appears. The 14-commit gap is now purely this round's fixes — one deploy closes it.
3. J2 (or parent, user's Chrome): re-measure CLS on the deployed build (n1) and watch the live Diana tick for 40 s (n2).
4. Team: mine A1–A22 (B4), measure gas (M2), register real KEM keys + cards (B3), name the external employer + fee (B2).
5. Team: QoreX Pattern A for employer/panel + live-probe gate with tx hash (B6).
6. Team: README + missing docs (B5); fix M1 (rename), M5 (caps), M6 (multisig decision), M4/M9 (stale counts).
7. Re-run Judge 1 Round 3 pinned to the deployed HEAD — with a live `/proof`, a live `/lab` showing mined rows, and a live Diana block. A Round 3 on an undeployed tree cannot move this verdict past the Works wall, however clean the frontend gets.

## 8. Judge's note on scope

I judged the integrated build at `d99ef21` as instructed — the built `dist` served by my own preview, verified by hash to be the tree's build. Design/UX polish beyond the code-and-geometry checks above (layout, typography, motion quality) is the design-QA judge's lane, not this verdict; my Clarity score reflects docs + honesty labelling + the verified fixes, not visual taste. The full-suite e2e number (134/1/7) and the Foundry/API numbers are builder-reported this round and are marked as such in §0 — I re-ran tsc, vitest, and the 34 new-spec tests myself. I changed no code.
