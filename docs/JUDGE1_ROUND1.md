# Coldread — Judge 1 (jury perspective), Round 1

**Verdict: NOT SIGN-OFF**

| Item | Value |
|---|---|
| Tree judged | `~/workspace/coldread`, HEAD `3f0c829` (`3f0c829027e0209b9e8c82cf49e8a5507658bec5`) |
| Commits counted | 99 (`git rev-list --count HEAD`; the brief said 96 — stale count, trivial) |
| Remote main | `3f0c829` (pushed; `git ls-remote` matches HEAD) |
| Live site judged | **NOT the tree.** Live serves `b7fcba3` (Vercel cap until ~06:56 EET 30 Nov) — 18 commits behind the tree. See §5. |
| Judge | Judge 1, jury perspective, official rubric (Works 25 / QoreChain tech 25 / Post-quantum correctness 20 / Originality 15 / Clarity-UX-docs 15) + Liviu workshop doctrine |
| Date | 2026-11-29, ~06:40–07:00 EET |
| Method | Read the v2 plan, file 26, and the parent-approved wallet decision; read `contracts/src/Coldread.sol` + `PqcLib.sol` end to end; re-ran every suite myself (below). Nothing taken on builder trust. |

## 0. Numbers I re-ran myself (all green unless stated)

| Suite | Command (this session) | Result |
|---|---|---|
| Foundry default | `forge test` in `contracts/` | **210 passed, 0 failed** (14 suites). Per-suite: Create 26, Apply 22, Scores 24, Commit 22, Release 13, Ack 11, Views 17, Expiry 6, Replay 8, DigestVectors 9, PqcLib 20, KeyStatusVectors 22, Fuzz 8, Invariant 2. Resolves file 26's 209-vs-210 discrepancy: **210 is the live count.** |
| Foundry real-crypto | `FOUNDRY_PROFILE=realcrypto forge test` | **21 passed, 0 failed** (4 suites; real ML-DSA-87 via FFI, incl. the 12 contract-level negative tests) |
| Foundry live precompiles | `FOUNDRY_PROFILE=live forge test` | **5 passed, 0 failed** (real `0x…0a01`/`0x…0a02` on Diana, eth_call only) |
| App vitest | `npx vitest run` in `app/` | **100 passed** (13 files). File 26 said 89 filed — the suite grew; 100 is the live count. |
| API vitest | `npx vitest run` in `api/` | **40 passed** (8 files). `docs/DEPLOY.md`'s "40/40" is correct; file 26's "41" was the error, not the repo's. |
| Mutation | filed `docs/MUTATION.md` Run 3 + `contracts/mutations-results.json` (`runAt 2026-11-29T03:25:40Z`) | **26/26 killed, accept-all 12 failed (bar ≥10): PASS.** Run 1 had 5 survivors + accept-all 2 failed; all closed in Run 2/3 with named new tests. Verified from the file, not re-run (full run is ~26 mutations × full suite). |
| Playwright CLS | `npx playwright test e2e/pages.spec.ts -g "CLS"` (3 runs) | **Marginal — see M7.** Chromium-390 landing: run 1 FAILED the `<0.1` assertion, runs 2–3 passed. Chromium-390/1440 job page: passed every run. WebKit-390: cannot launch on this VM (`libgstreamer-1.0.so.0` missing) — environment failure, not a CLS result. |
| Full Playwright e2e | `npx playwright test --project=chromium-390 --project=chromium-1440` in `app/` (10.0 min) | **113 passed, 6 failed, 5 skipped, 4 did not run.** See §0.1 — 5 of the 6 failures are proven artefacts of concurrent work in the shared tree, not product failures. |
| Live health (curl) | `https://coldread-api.vercel.app/api/health`, `https://coldread-api.onrender.com/api/health` | Both HTTP 200, `rpcOk:true`, lastBlock `10954944` / `10954946` (advancing), **`contract:""`, `ok:false`** — backend live, zero on-chain anything. |
| Live frontend (curl) | `https://coldread-app.vercel.app/` → 200; `/og.png` → **200 with `Content-Type: text/html`** (fake 200, SPA fallback; the file does not exist) | Confirms M8. |
| Reverify | `node tools/reverify.mjs --job lab-1` | **3 passed, 1 failed, 8 skipped.** The FAIL is check 1, `deployment: COLDREAD_ADDRESS not set` — honest. The 3 PASSes are vacuous 0-row checks on an empty ledger (see minor m9). |
| GitHub deployments | `gh api repos/mohamedwael201193/coldread/deployments` | **0 deployments.** No GitHub-integrated auto-deploy has ever existed (see B7). |
| Slither | filed `contracts/slither-report.txt` only | **Not independently re-runnable: Slither is not installed on this VM** (`which slither` → absent). Filed report: 5 INFO detector groups, 0 HIGH / 0 MEDIUM by severity (the two "high cyclomatic complexity" lines are detector names, not severity HIGH). |

### 0.1 E2E full-suite result

`npx playwright test --project=chromium-390 --project=chromium-1440` (10.0 min): **113 passed, 6 failed, 5 skipped, 4 did not run.**

- **Committed specs** (`click-matrix`, `lab-flow`, `pages.spec` — the only specs tracked in git): **98 passed, 1 failed, 1 skipped** (the skip is `pages.spec` mobile-scroll under 4× CPU throttle).
- **Untracked probe specs** (`probe-ablate`, `probe-anim`, `probe-profile`, `probe-tight`, `probe-timing` — scratch files owned by another process, not tracked in git): 15 passed, 5 failed, 4 skipped/did-not-run.
- **The 6 failures, one by one:**
  1. `click-matrix` hero v3, chromium-390 — recorded error is `browserContext.close: ENOENT … .trace` (trace file missing at teardown). No assertion text survives; the same test **passed on chromium-1440 (12.9 s)**. **INCONCLUSIVE, not a product failure.** Re-run on a clean tree before citing.
  2.–5. `probe-ablate` / `probe-anim` / `probe-profile` / `probe-tight`, chromium-1440, 0 ms — `Cannot find module '…/app/e2e/probe-*.spec.ts'`. The files passed on chromium-390, then were **deleted mid-run by the concurrent process that owns them**. **Artefact, not a product failure.**
  6. `probe-timing` tab-switch desktop, chromium-1440 — same teardown `ENOENT` as (1), after the test itself printed timing data. **INCONCLUSIVE** for the same reason.
- The `test-results/` directory was deleted entirely by the concurrent process before the failure screenshots/error-contexts could be read — that is why (1) and (6) cannot be adjudicated from this run.

### 0.2 Judging caveat — HEAD moved and the tree was dirty during this session

This verdict is pinned to **`3f0c829` as briefed**. During the session another agent committed `23a89cd` ("perf: defer crypto off the boot bundle and tab-switch path") on top of it, and the working tree carried its uncommitted changes while I was reading `app/src/` files. I verified every line I cite against `3f0c829` with `git show 3f0c829:<path>` afterwards: routes (`App.tsx:45–61`), the `neverRevealable` caller (`chain.ts:96–98`), the 30 s live-block poll (`liveBlock.ts:33,57`), the fee line (`Employer.tsx:74`), the release honesty banner (`Release.tsx:78–80`), and the status contact line (`Status.tsx:68`) are **identical at `3f0c829`** — no cited finding comes from the newer commit. The e2e contamination in §0.1 is the only material effect of the concurrent work. `23a89cd` itself is out of scope for this round; Round 2 should pin the then-current HEAD.

## 1. Jury score (as-built, this tree)

| Rubric line | Score | Why (one line each; detail in §2–§4) |
|---|---|---|
| Works 25 | **5** | Real software, zero chain footprint: no contract, no jobs, no applications, no strangers, attack lab 0/22 mined. The LAB demo (full local crypto in the browser) is genuine work and earns the 5; nothing on chain earns more. |
| QoreChain tech 25 | **18** | Contract complete and deeply tested; both backends live with `rpcOk:true`; frontend live. Docked for no deployment, unmeasured gas, no QCAI, no independent Slither re-run, coverage % unobtainable. |
| Post-quantum correctness 20 | **13** | PQ discipline is proven *in code* (real-ML-DSA suites, live precompile conformance, pinning, PoP, domain separation). **Zero is anchored on chain**: no deployed verifier, no real KEM keys, no cards, no live-probe gate. A jury scores the proof, not the code. |
| Originality 15 | **13** | The idea survives intact and differentiated (blind commit-reveal scoring + PQ-signed shortlist + distinct-key enforcement). No new originality evidence beyond the plan. |
| Clarity-UX-docs 15 | **8** | The frontend is honestly labelled everywhere (LAB / SNAPSHOT / RECORDED tags, no invented counts). But there is **no README at all**, docs are 6 of 20+, and counts in the filed docs are stale. A judge's first open is an empty README slot. |
| **Total** | **57 / 100** | Plan v2 was judged 87 (tie +1 with Sealed Disclosure 86). As built, Coldread is **29 points under its plan and 29 under the track leader**. Not submittable. |

## 2. BLOCKERs — not submittable until closed

### B1. Contract not deployed — zero on-chain anything
- **Evidence:** `evidence/ledger.json` = `{"contract":"","deployBlock":"0","jobs":{},"txs":[]}`; both `/api/health` return `contract:""` (re-verified live this session, §0); `contracts/deployments/` holds only `abi.json`, no `diana.json`; `node tools/reverify.mjs --job lab-1` FAILs check 1 (`COLDREAD_ADDRESS not set`).
- **Fix:** Owner: one faucet claim to deployer `qor10ay8wr50sxst5rwexd7a55nk9yzlk5d86nd9lz` (PR-12, owner action — user authorised testnet QOR freely 2026-11-29 ~08:38 EET, but the faucet claim itself is his click); then `node contracts/script/deploy.mjs`. Record address + deploy tx in `contracts/deployments/diana.json` and `evidence/ledger.json`. This one fix unblocks B4, M2, M6-verification and the live-probe gate in B6.
- **Rubric hit:** Works −20, PQ −7. This is the single root cause of the verdict.

### B2. No named external employer; fee `"0"` blocks Phase 6
- **Evidence:** `ops/params.json`: `"GIG_FEE_AMOUNT":"0"`, `"EMPLOYER_MODE":"external"` (mode declared, employer absent); `app/src/pages/Employer.tsx:74` renders `fee: { amount: feeAmount || '—', … status: 'No fee set by the owner yet — LAB demo' }`; repo-wide the only employer is `"Demo employer"` `0x0000…0004`. Plan §1.3 R1: a team-run employer cost a Works point in the v2 verdict.
- **Fix:** Name + commit one external employer (own keys, own funding, signs `createJob`, pays a real fee); set `GIG_FEE_AMOUNT` / `GIG_FEE_CURRENCY` in `ops/params.json`; record payout evidence. Until then every job is LAB by definition.

### B3. No independent panel; no real KEM keys or recipient cards
- **Evidence:** `app/public/cards/` does not exist; `evidence/` holds only `ledger.json` (no `independence.json`, no `cards/`, no `kem-holders.json`); `docs/PROBES.md` PR-08: "LAB job uses deterministic `keccak256(\"coldread-kem/<role>\")` hashes… real ML-KEM-1024 registration is a separate step for the real job"; PR-13 (KEM-holder enumeration) never run. Panel in the tree = 3 LAB accounts in `ops/team-accounts.json`.
- **Fix:** Recruit 3+ reviewers from pre-existing KEM holders (PR-13); each self-funds and registers a real ML-KEM-1024 key via `tools/reviewer-kit.mjs` (CLI only — never from a web page); publish cards to `app/public/cards/` + `evidence/cards/`, pin sha256 in job `meta`; run `tools/independence.mjs` and publish `evidence/independence.json` + the team-address registry. Plan §1.3 R2: panel independence only declared today.

### B4. Attack lab 0/22 mined
- **Evidence:** `app/src/pages/Lab.tsx:10–31` — all 22 rows read `'Planned — LAB job pending'` (A1–A22). Every attack has a unit test proving the expected error, but zero mined txs.
- **Fix:** After B1, mine A1–A22 as txs on the LAB job and append `{name, hash, block, expected selector, decoded revert}` rows to `evidence/ledger.json`. If PR-10's broadcast path fails, label rows RECORDED-SIMULATION per plan §1.3 R11 — never call a simulation mined.

### B5. No README; docs 6 of 20+; evidence empty
- **Evidence:** `ls README.md` → no such file (repo root has only `.vercel/README.txt`); `docs/` = `COVERAGE.md`, `DEPLOY.md`, `MUTATION.md`, `PQ_CHECKLIST.md`, `PRECOMPILE_CONFORMANCE.md`, `PROBES.md` — 6 of the 20+ the plan §4.1/§11 requires (`INDEX.md`, `PROTOCOL.md`, `ARCHITECTURE.md`, `THREAT_MODEL.md`, `EVIDENCE.md`, `CONSENT.md`, `RECRUITING.md`, `AUDIT.md`, `FAILURE_CASES.md`, `AI_USAGE.md`, `SECURITY_REVIEW.md`, employers/reviewers register — all absent). `evidence/` = `ledger.json` only.
- **Fix:** Write `README.md` (plan §11, ≤~400 lines, first screen answers pain/proof/verify in <60 lines) and the missing docs; the README must not claim anything the ledger cannot show.

### B6. Wallet decision A2 half-compliant: candidate flow correct, employer/panel QoreX missing entirely
- **Evidence (compliant half):** Candidate flow has **no wallet connect anywhere** — `grep -ri "connect.*wallet|wallet.*connect|qorex" app/src/` finds only `app/src/lib/recipient.ts:101` (a comment: "QoreX-compatible message bytes") and `app/src/pages/Apply.tsx:207` ("You apply without a wallet so nobody can link you."). The candidate master is fresh random per application (`app/src/lib/keyderive.ts:65` `crypto.getRandomValues`; `Apply.tsx:83` `newMaster()`). The LAB demo mnemonic (`Apply.tsx:33`, public BIP-39 test vector) is used only for LAB panel demo keys, never for candidates. **Candidate NO personal wallet: COMPLIANT — mandatory condition met.**
- **Evidence (missing half):** There is **no QoreX integration anywhere in the tree** — no connect call, no `signArbitrary`, no wallet adapter in `app/src`, `api/src`, `tools/`, or `contracts/` (the only other "QoreX" hit is a vendored SDK string in `api/src/vendor/funder-signer.mjs`). The wallet decision (parent-approved 2026-11-29 07:11 EET, 3 conditions) requires employer + panel to sign via QoreX Pattern A, and condition (1) — the **live-probe gate** (one live `signArbitrary` probe per project from the real QoreX extension on testnet, verified by the deployed contract, tx hash recorded) — is unrun and un-runnable until B1 lands. Reviewer LIVE mode today takes a mnemonic typed into the page, not a QoreX signature.
- **Fix:** Implement QoreX Pattern A for employer `createJob` and panel score-commit/shortlist signing (page asks QoreX `signArbitrary` over the exact digest bytes; relayer submits; contract verifies — the contract side already exists); then run the live-probe gate against the deployed contract and record the tx hash. Do not present mnemonic-typed signing as the QoreX path.

### B7. Live site lags the tree by 18 commits; no GitHub auto-deploy linkage exists
- **Evidence:** Live serves `b7fcba3`; tree HEAD is `3f0c829`. `git log b7fcba3..3f0c829` = 18 commits, including every round-3 fix: real `/proof` index (`3b60a6f`), footer on app pages + `/status` (`e60ef87`, `d7e0388`), real release page (`8d0ead5`), envelope-flap fix (`4b1a071`), CLS fix (`3dc939e`), Diana snapshot refresh (`e5344b0`), mobile menu/envelope fixes (`f35662b`, `5a3d391`). `gh api …/deployments` → **0** (re-checked this session). `docs/DEPLOY.md` claims the GitHub link is set for both Vercel projects — the 0 deployments contradict an effective link.
- **Fix (per the user's 2026-11-29 ~08:43 EET correction and ~08:57 EET order):** auto-deploy itself works; the missing piece is the LINK. Link each Vercel project (`coldread-app`, `coldread-api`) to `mohamedwael201193/coldread`, production branch `main`, and **trigger the deploy NOW — do not postpone to the cap reset.** Report the ACTUAL result; if Vercel rejects it, report the exact rejection (status, message, time). No assumption that the cap blocks it — the "wait for the cap reset ~06:56 EET 30 Nov" plan is overridden. Then verify live: a GitHub deployment object appears, and the live bundle serves `3f0c829`.
- **Why BLOCKER, not MAJOR:** the jury reads the live site. Today it still shows the pre-fix defects (notably `/proof` serving the landing page), whatever the tree holds.

## 3. MAJORs

### M1. `neverRevealable` return name is inverted — the ABI lies to any independent reader
- **Evidence:** `contracts/src/Coldread.sol:690`: `function neverRevealable(bytes32 appId) external view returns (bool revealable, uint8 reason)` — and the body returns `(true, 2)` for Withdrawn, `(true, 1)` for rejected, `(true, 4)` for lapsed, `(true, 3)` for expired. `true` means **never revealable**, but the output is named `revealable`. The compiled ABI (`contracts/out/Coldread.sol/Coldread.json`) carries `"name":"revealable"`. The hand-transcribed frontend ABI renames it: `app/src/lib/contract.ts:27` says `returns (bool neverRevealable, uint8 reason)` — while the generated `api/src/abi.ts:797` and `tools/lib/abi.json:789` keep the true name `revealable`. So the two shipped ABIs disagree with each other, and one disagrees with the compiler.
- **Why MAJOR, not MINOR:** behaviour is correct and the one TS caller (`app/src/lib/chain.ts:96–98`) interprets positionally as never-revealable — but a jury or independent verifier reading the ABI (the exact audience for this function) will read `revealable=true` as "can be revealed". This is a correctness-of-interface defect on the function that proves the core promise ("everyone else's identity is provably never opened").
- **Fix:** Rename the return to `neverRevealable` in `Coldread.sol:690` (and its NatSpec), rebuild, regenerate all three ABIs from the compiler output with `contracts/script/export-abi.mjs` (delete the hand transcription in `app/src/lib/contract.ts` or diff it against the generated file in CI), and add a test asserting the returned bool + reason for all five cases (none / rejected / withdrawn / expired / lapsed).

### M2. Gas / log / tx-size probes unrun (PR-05, PR-06, PR-22 PENDING)
- **Evidence:** `docs/PROBES.md` PR-05/06/22 all PENDING ("measure on Diana after deploy"). No on-chain gas exists for `submitApplication` (24–28 KB calldata), k-signature `commitShortlist`, or 32 KB `revealScores`. The only gas datapoint is a mock artefact: PR-06 notes mock key registration alone is ~34M gas of SSTOREs in tests.
- **Fix:** After B1, measure on Diana and record block-gas-limit headroom in `docs/PROBES.md`; build `attachIdentity` only if a probe fails (plan §5.4). Until measured, the caps in M5 are unvalidated guesses.

### M3. No QCAI; Slither not independently re-runnable
- **Evidence:** PR-15 BLOCKED — OWNER ACTION (dashboard sign-in is owner-gated; "flatten + support files ready when the owner signs in"). Slither not installed on this VM, so the filed `contracts/slither-report.txt` (5 INFO groups, 19 results, 0 HIGH / 0 MEDIUM) could not be re-run. File 26's residual stands: precompile trust, A17 off-chain detection, salt loss, no rescue/upgrade path.
- **Fix:** Owner signs in to the QCAI dashboard; team runs Stage 1 on flattened source, fixes, Stage 2 on final bytecode; run Slither on a machine with Slither + solc and attach a fresh report; triage in `SECURITY.md` (which does not exist yet — see B5).

### M4. Coverage percentage unobtainable; filed counts stale
- **Evidence:** Plan §6.2.8 requires 100% lines/branches/functions. `docs/COVERAGE.md` honestly documents why `forge coverage` cannot compile this contract (legacy codegen stack-too-deep at `Coldread.sol:594`; `--ir-minimum` Yul too-deep-by-1; the contract only compiles with full `via_ir` + optimizer) and substitutes `contracts/script/coverage-map.mjs` (89 items, 0 gaps). That substitute is good evidence, not the plan's gate — the gate is unmet and cannot be met without restructuring the contract. Separately the filed counts are stale: `COVERAGE.md` and `PQ_CHECKLIST.md` both say "unit 196" (Create 24, Commit 21, Release 12); my re-run shows unit **200** (Create 26, Commit 22, Release 13) and total **210**. `PQ_CHECKLIST.md` also says real-crypto "5+2"; the live count is **21** real-crypto tests.
- **Fix:** Update `COVERAGE.md` per-suite table to the live counts (Create 26, Commit 22, Release 13; unit 200, all-layers 210) and re-run `coverage-map.mjs` in CI so counts cannot drift again; update `PQ_CHECKLIST.md` counts. Decide explicitly whether to restructure for a real coverage % or to record the coverage-map as the accepted substitute (owner decision, not a silent drift).

### M5. Size caps looser than the plan, unmeasured at the caps
- **Evidence:** `contracts/src/Coldread.sol:27,29,30`: `MAX_SKILLS_ENV = 16 * 1024` (plan §2.11: 11,192 B at n=3), `MAX_ID_CT = 10 * 1024` (plan: 8,220 B), `MAX_RELEASE_ENV = 14 * 1024`. File 26 m2b, still open.
- **Fix:** Measure apply/reveal gas at the caps on Diana (with M2) and record it; tighten the caps to the plan values or document why the looser caps stand.

### M6. `panelMultisig` stored-only, never enforced (Mode N undecided)
- **Evidence:** `Coldread.sol:393` stores `job.panelMultisig = p.panelMultisig`; it appears in `paramsHash` (`:313`, `:774`) and nowhere else — no check, no use. PR-14 PENDING ("Likely Mode C fallback (address 0); decided at real-job creation").
- **Fix:** At real-job creation, either wire the native PQ multisig (PR-14) or set address 0 and record Mode C explicitly in `docs/PROBES.md` decision record. Do not leave a stored-but-dead field a jury can read as an enforced anchor.

### M7. Mobile landing CLS is marginal — the "under 0.1" fix is not robustly reproduced
- **Evidence:** `app/src/fonts.css:16–17` claims "5/5 cold-cache runs each: mobile landing CLS 0.0085, desktop /job/lab-1 CLS 0.0203 (bar: <0.1)". My re-runs of `e2e/pages.spec.ts` (Playwright, cold cache per test): **chromium-390 landing FAILED the `<0.1` assertion in run 1, passed in runs 2 and 3**; chromium-390/1440 job page passed every run. WebKit-390 could not run at all on this VM (missing `libgstreamer-1.0.so.0`), so there is no WebKit evidence either way. 1 failure in 3 on the exact viewport the fix targeted contradicts a 5/5 claim.
- **Fix:** Re-measure mobile landing CLS 5× cold-cache on Chromium 390 and record each value (not just the best) in `fonts.css` / `e2e/pages.spec.ts`; fix the remaining shift source if any run exceeds 0.1; get a WebKit run from CI (WebKit cannot launch on this VM).

### M8. `og.png` missing; social meta points at a fake 200
- **Evidence:** `app/index.html:14–20` sets `og:image` / `twitter:image` to `https://coldread-app.vercel.app/og.png`; `app/public/` contains only `favicon.svg` + `hero-bg.webp`. Live `curl -I` returns HTTP 200 with `Content-Type: text/html` — the SPA fallback serving `index.html` as the "image".
- **Fix:** Add a real `og.png` (1200×630) to `app/public/` and verify `curl` returns `image/png`, or drop the `og:image`/`twitter:image` tags.

### M9. `docs/PROBES.md` carries stale "re-run pending" text; decision record incomplete
- **Evidence:** `docs/PROBES.md` tail still says the mutation fixes are "re-run pending" and accept-all "M00 re-run pending" — `docs/MUTATION.md` Run 2/3 closed both on 2026-11-29T03:25:40Z. PR-20 (bias numbers) still PENDING — correctly so: the live site quotes only the verified abstract sentence (Bertrand & Mullainathan, `Landing.tsx:171`, Crossref-verified DOI), and no unverified headline number (`9.65%`, `15.7%`, `2.1pp`) appears anywhere in `app/src/` — but the probe itself is unclosed.
- **Fix:** Sync `PROBES.md` to the MUTATION.md Run 3 outcome; close PR-20 by opening the cited tables and recording page numbers in `docs/EVIDENCE.md` (new file, see B5) or deleting the numbers.

## 4. MINORs

- **m1. `submitApplication`, not `apply`.** Plan §5.3 names the function `apply`; the contract uses `submitApplication` (`Coldread.sol:406–410`, comment: "`apply` is a reserved keyword in solc 0.8.28"). Correct — `apply` is on Solidity's reserved-keyword list — and the deviation is documented in code and in `app/src/lib/contract.ts:9–12`. No fix needed; note only.
- **m2. Diana block now polls live in the tree; verify live after deploy.** `app/src/lib/liveBlock.ts` polls EVM RPC every 30 s with `/api/health` fallback; the snapshot anchor was refreshed to a real read (10,952,050 at 2026-11-29T05:33:05Z, `app/src/data/snapshot.json`) and the file's own comment documents the earlier frozen-block defect and its arithmetic cause. Round-3 finding 5 (frozen 10,973,698) is fixed in the tree; the live site still serves the pre-fix build (B7).
- **m3. `reverify` PASSes are vacuous on an empty ledger.** `tools/reverify.mjs` correctly FAILs on the missing deployment, but checks 4/6/8 PASS with "0 mismatch(es)" over 0 rows. Honest as written (counts are printed), but a 0-row PASS reads as a pass. Fix with B1: once rows exist the checks become real; until then, consider making 0-row checks SKIP, not PASS.
- **m4. LAB demo panel keys use a public test mnemonic — labelled, acceptable.** `app/src/pages/Apply.tsx:33` exports `LAB_DEMO_MNEMONIC` (abandon×11 + about) for LAB panel demo keys only, labelled LAB everywhere it surfaces (`Apply.tsx:258`, `Reviewer.tsx` header). Must never be presented as real panel keys; no fix needed.
- **m5. Hero "0 live jobs · 0 applications" is honest, not a defect.** `Landing.tsx:112` docket line and `:205` state the zeros with LAB/SNAPSHOT tags and "no invented users, no invented counts". The zeros are the Works gap (B1), not a labelling gap.
- **m6. Fest page `/p/coldread` unverified by this judge.** A `browser.open` fetch of `https://build.qorechain.io/p/coldread` timed out upstream (no HTTP status returned); I do not repeat the claim of 404 from file 26 as my own finding. Re-check live before the submission lists a fest URL.
- **m7. WebKit e2e cannot run on this VM.** Playwright WebKit fails to launch (missing `libgstreamer-1.0.so.0`); all WebKit results in §0 are environmental, not product results. CI must carry the WebKit leg.
- **m8. Commit-count note.** Brief said 96 commits; `git rev-list --count HEAD` = 99. Trivial; the brief's count was stale.

## 5. Live site vs tree (where the live site lags)

Live serves `b7fcba3` ("Identity rebuild v2 + hero v3 + Round 2"). The tree at `3f0c829` is 18 commits ahead. Everything in this section is **in the tree, not yet live**:

| Round-3 item (parent re-test 07:12–07:17 EET) | In tree? | Live? |
|---|---|---|
| Nav on scroll (full-width sticky bar, "Open the app" visible) | Yes — `app/src/components/Nav.tsx` fixed bar; the broken morphing-pill code is gone, with a comment recording the framer-motion cause | Live `b7fcba3` predates the round-3 verification; treat as unverified live |
| Duplication gone ("How it works" once) | Yes — single instance, `Landing.tsx:143` | As above |
| Cursor follower gone | Yes — `app/src/components/bits.tsx:2–3` records the deletion; no follower code remains | As above |
| Lab headline honest | Yes — all 22 rows "Planned — LAB job pending", `Lab.tsx:10–31` | As above (honest, but B4: still 0 mined) |
| No-loading on tab/page switches | Yes — zero `Loading` strings in `app/src/pages/*.tsx` + `App.tsx` | As above |
| `/proof` serves a real proof index (was byte-identical landing) | Yes — `ProofIndex` component + route `App.tsx:54`, separate from `/proof/:id` (`:55`) | **No — fix `3b60a6f` is after `b7fcba3`; live still serves the landing** |
| Footer populated + contact/status | Yes — `Footer.tsx` (Status link, GitHub-issues contact, live/snapshot block line) + `/status` page (`Status.tsx`, `App.tsx:57`) | **No — fixes `d7e0388`, `e60ef87` are after `b7fcba3`** |
| Envelope flap lifts | Yes in code — `Landing.tsx` ("flap lifts and closes on the same slow cycle", commit `4b1a071`) | **No — after `b7fcba3`; motion not verifiable without a browser in any case** |
| Diana block live-polled (was frozen 10,973,698) | Yes — `liveBlock.ts` 30 s poll + snapshot refreshed 05:33 UTC | **No — refresh `e5344b0` is after `b7fcba3`** |
| Real release page `/me/release/:appId` | Yes — `Release.tsx` + route `App.tsx:52`; honestly states release is unavailable until the contract deploys | **No — `8d0ead5` is after `b7fcba3`** |
| CLS fix (font-display block) | Yes in code — `fonts.css:35,42,53`; see M7 for the marginal re-measurement | **No — `3dc939e` is after `b7fcba3`** |
| Hero stats | Honest zeros, LAB/SNAPSHOT labelled (`Landing.tsx:112`) | Same zeros live (they are real) |

Net: **the round-3 LANDED items hold in the tree** (all five re-test LANDED items plus the five STILL-BROKEN items' tree fixes check out at code level, except motion/CLS which need a live browser). **None of the STILL-BROKEN fixes is live yet**, because the live site is 18 commits behind. B7 is the gate for all of them reaching a judge.

## 6. What is genuinely strong (for the record)

- The contract is the deepest-tested artefact of the three builds: 210/210 mock-profile, 21/21 real-ML-DSA-87, 5/5 live precompiles, 26/26 mutations killed, accept-all 12 failed. The mock is not a return-true mock (registered-triple allowlist). Digest parity exists (`DigestVectors.t.sol` 9 vectors; TS parity in `app/test/digests.ts` + `api/test/digests.ts`).
- PQ discipline is complete on paper and in tests: lowercase constant precompiles, strict key-status decoder, PoP 4-tuple, key pinning, domain-separated digests, no `msg.sender` authorisation (verified by grep: the only match is a doc comment), no value handling (no `payable`/`receive`/`fallback`/`selfdestruct`/`delegatecall`/`tx.origin`), invariant I1–I12 handler-tested.
- Honesty labelling is the best of the three builds: every number on the landing is LAB/SNAPSHOT/RECORDED-tagged, the zero counts are stated, the LAB demo never pretends a chain tx happened (`Release.tsx:78–80`, `Proof.tsx` rows marked `done:false`), and `reverify` fails loudly on the missing deployment instead of passing vacuously.
- The candidate anonymity design is implemented as decided: fresh random throwaway key per application, no wallet connect, leak-checker, 24-word recovery with a 3-word quiz gate (`Apply.tsx:83–102`).

## 7. What must happen before Round 2 (ordered)

1. Owner: faucet claim → deploy contract (B1). This is the critical path; everything else chains off it.
2. Coordinator: link Vercel projects to GitHub (B7) so the next push actually deploys; verify the live bundle serves the new HEAD.
3. Team: mine A1–A22 (B4), measure gas (M2), register real KEM keys + cards (B3), name the external employer + fee (B2).
4. Team: QoreX Pattern A for employer/panel + live-probe gate with tx hash (B6).
5. Team: README + missing docs (B5); fix M1 (rename), M5 (caps), M6 (multisig decision), M8 (og.png), M4/M9 (stale counts).
6. Re-run Judge 1 Round 2 pinned to the deployed HEAD — with a live `/proof`, a live `/lab` showing mined rows, and a live Diana block. A Round 2 on an undeployed tree cannot move this verdict.

## 8. Judge's note on scope

I judged the tree at `3f0c829` as instructed. Design/UX polish beyond the round-3 code checks above (layout, typography, motion quality) is the design-QA judge's lane, not this verdict; my Clarity score reflects docs + honesty labelling + the CLS re-measurement, not visual taste. I changed no code.
