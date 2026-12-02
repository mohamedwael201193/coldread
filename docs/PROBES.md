# Coldread probes — PR-01–PR-22 decision record

Owner: Builder 1 (contracts + on-chain proofs). Every probe states the question,
the evidence observed (with date), and the decision. Nothing here is a claim
without a source: live facts carry a date and a command/output reference.

## Probe status

| Probe | Question | Status (2026-11-29) | Evidence |
|---|---|---|---|
| PR-01 | Repo + identity | DONE | `mohamedwael201193/coldread`, main, all commits DEVMO |
| PR-02 | Diana endpoints live | DONE 2026-11-29 | `eth_chainId` = `0x2648` (9800) on `https://evm-testnet.qore.host`; Cosmos REST network `qorechain-diana`; block `0xa6f5e8` advancing |
| PR-03 | Precompile gas (0x0a01/0x0a02) | PENDING | Needs real txs (eth_call gas is not the on-chain price); measure after deploy |
| PR-04 | Precompile conformance | DONE 2026-11-29 | `test-live` 5/5 green on Diana (real eth_call via FFI bridge; a fork cannot test the custom precompiles — revm reads them as empty accounts); `docs/PRECOMPILE_CONFORMANCE.md`, blocks 0xa6f98c–0xa6f9b5 |
| PR-05 | Gas caps (apply / reveal 32 KB / commitShortlist k sigs) | PENDING | Measure on Diana after deploy; forge gas report locally first |
| PR-06 | Block gas limit headroom | PENDING | Mock key registration alone is ~34M gas of SSTOREs in tests; real-chain limit measured after deploy |
| PR-07 | QoreSeal | PENDING (app-level) | The non-panel decrypt refusal (QoreSeal `NOT_A_RECIPIENT`) is an app-level check, recorded as a script log + screenshot; it is not a chain row. The lab's A16 is a different case: the contract's `ScoresNotRevealed` revert, mined (`0xddd08ebe…`) |
| PR-08 | KEM registration | DONE for job 4, 2026-11-30 | Job 4 (real keys) pins the registered ML-KEM-1024 keys: sha256 over each 1,568-byte registered key (`/qorechain/pqc/v1/kem_key/<qor1>`) equals the on-chain pin for 3 panel members and the employer, 4/4 (reverify check 7). Jobs 1 and 2 (LAB) pin deterministic `keccak256("coldread-kem/<role>")` labels and are labelled as such |
| PR-09 | Relay lane logs | NOT BUILDER 1 | API/relayer builder |
| PR-10 | Mined reverts (attack lab) | DONE 2026-12-01 | 22 attacks, one mined tx each, on LAB job 16 (`0x6c45ee47…537ded`, block 11101018) and its sibling LAB job 18 for A8: 21 reverted with the predicted error, decoded by replaying the call at the block before the attack; A17 accepted by design with both `ackRelease(ok=false)` acks mined. A8 needs an application on a job with no commit yet, so it ran on LAB job 18 (`0x9f79e177…`); LAB job 17 was created by the first A13 attempt (accepted because the two addresses had different keys) and is unused and inert — disclosed, not hidden. `evidence/lab.json`, `/lab` |
| PR-11 | Browser keys, PoP, drip | NOT BUILDER 1 | Frontend builder (browser) |
| PR-12 | Faucet behaviour + funding trace | BLOCKED — OWNER ACTION | See below |
| PR-13 | KEM holders (panel recruitment) | NOT BUILDER 1 | Real-user program (Phase 6) |
| PR-14 | Multisig (panelMultisig) | PENDING | Likely Mode C fallback (address 0); decided at real-job creation |
| PR-15 | QCAI Stage 1+2 | DONE | Stage 1 82/100 (30 Nov) and Stage 2 78/100 (2 Dec), both MEDIUM, 0 critical, public dashboard reports; every finding triaged against code and tests in `docs/AUDIT.md`, PDFs in `docs/audit/` |
| PR-16 | Submission form | PENDING | Check `https://build.qorechain.io` when the form opens |
| PR-17 | Timestamps | DONE (contract) | Deadlines are unix seconds; tests cover ±1 s boundaries; block.timestamp used for ordering only (lint triage in `contracts/SECURITY.md`) |
| PR-18 | Legacy PoP-false key | DONE (unit) | KeyStatusVectors: PoP-false key → `NotProven`, refused fail-closed |
| PR-19 | Rate limits | NOT BUILDER 1 | API builder |
| PR-20 | Bias-research numbers | PENDING | Re-check `https://build.qorechain.io/p/coldread` (404 on 28 Nov) + verify-or-delete every cited number before any doc cites one |
| PR-21 | Compiler fallback (stack too deep) | DONE 2026-11-29 | `via_ir = true` in `contracts/foundry.toml`; runtime 17,244 B < 24,576 B. Coverage consequence: `forge coverage` cannot compile this contract (legacy: LValue.cpp:50 stack-too-deep at Coldread.sol:594; `--ir-minimum`: Yul too-deep-by-1; env override: coverage forces optimizer/via_ir off). Substitute evidence: `contracts/script/coverage-map.mjs` — 89 items (functions + errors), 0 gaps; see `docs/COVERAGE.md`. |
| PR-22 | Gateway tx size | PENDING | Measure with the largest live tx (revealScores 32 KB) after deploy |

## PR-12 — funding (BLOCKED, owner action required)

Established 2026-11-29 from three independent sources:

1. **Live faucet page** (`https://dashboard.qorechain.io/faucet`, fetched 2026-11-29
   01:31 UTC): "Sign In Required — Sign in to register for the dashboard and
   enjoy all its features." No key-less claim path exists on the page.
2. **Faucet docs** (`https://docs.qorechain.io/dashboard/faucet/`): "Sign in.
   Signed out, the page shows 'Sign in to access the faucet.'" 100 QOR per
   claim, once every 24 hours per account AND per address, plus fest tokens.
3. **Plan PR-12**: "The owner's single fest account claims once at the
   dashboard faucet (sign-in required)... Do not create extra accounts or
   claim twice (rules: multiple accounts per person)."

Pocket Drop precedent (read-only reference): funded from the owner's main
wallet — 26 QOR in 4 Cosmos txs to deployer
`0x392f50b1955a827458A320205e19acf7C664f116` (`contracts-v4/deployments/diana.json`,
`fundingFromMain`). Not replicable from this VM: no owner seed exists here,
and the task's binding rule forbids using any seed/private key found in
workspace files (the env file also contains `private_key=`/`seed=` lines,
which I have not used and will not use).

**What is ready (2026-11-29):** fresh LAB deployer + 3 lab panel + 12 lab
applicant accounts, generated with random seeds via
`contracts/script/setup-deployer.mjs` (`unifiedAccountFromSeed`). Secrets in
`~/workspace/coldread-work/secrets/coldread-deployer.json` (chmod 600,
outside the repo). Public addresses in `ops/team-accounts.json` (16 LAB
accounts, labelled LAB).

**Funding target (public):**
- Deployer EVM: `0x7f48770e8f81a0bA0dd9337DdA52762905fB51a7`
- Deployer cosmos: `qor10ay8wr50sxst5rwexd7a55nk9yzlk5d86nd9lz`

**The one owner action:** sign in at `https://dashboard.qorechain.io/faucet`,
paste the deployer cosmos address, Request Tokens (100 QOR). Then
`node contracts/script/deploy.mjs` runs the deploy + LAB job. Deploy + LAB
job need ~2 QOR; the 15 lab accounts need ~0.5 QOR each for PQ-key
registration; one 100 QOR claim covers everything. Alternative: the owner
sends QOR from his own funded test wallet to the same address.

**Deploy mechanics (verified from the documented interfaces):** a new account's
first native tx MUST be the ML-DSA-87 key registration (`MsgRegisterPQCKeyV2`,
classical-signed, ~0.06–0.09 QOR); EVM txs need an EVM window opened by a
hybrid-signed Cosmos tx (`openEvmWindowMsg`, maxValue covers gas for
`maxTxs` txs). `contracts/script/deploy.mjs` does registration → window →
deploy → runtime-match check → LAB job (employer = deployer, panel = 3 lab
accounts, each funded 0.5 QOR + PQ-registered first) in that order.

**Deploy `--check` dry run (2026-11-29, before any funding):**
`node contracts/script/deploy.mjs --check` — Coldread runtime **17,244 B**
(limit 24,576) OK, runtime keccak
`0x9ddba8e0c5cc8ae3c8e5d260c858100f93a4f5833766c9628b7a2f5142153135`,
bytecode 17,270 B; deployment: **NOT DEPLOYED YET** (no address in
`contracts/deployments/diana.json`). Note: the Phase 2 build measured 17,224 B;
this build measures 17,244 B (20 bytes; cause not established — both well
under the limit, and `--check` compares the on-chain code against the artifact
built at deploy time, so the delta does not affect MATCH).

## Deviations from the plan (recorded)

- **PqcLib written independently, not copied from pocket-drop.** The clone
  exec triggered an execution-risk notice; I read the reference by viewing
  only and implemented the interface from the plan/QoreChain precompile docs
  (same addresses, sizes, message format, strict decoder).
- **`apply` renamed to `submitApplication`.** `apply` is a reserved keyword
  in solc 0.8.28 and does not compile. The signed digest tag stays
  `coldread/apply/v1`. Same reason the invariant handler action is
  `applyToJob`. Frontend `app/src/lib/contract.ts` still lists `apply` in
  its ABI — must be fixed to `submitApplication` before writes are wired
  (it also lists public `jobs(uint64)`/`apps(bytes32)` getters that do not
  exist; the mappings are internal with `getJob`/`getApp` accessors).
- **`via_ir = true` (PR-21 fallback).** Legacy codegen hit "stack too deep"
  (CompilerUtils.cpp:1464, then LValue.cpp:50). Bisected with scratch copies;
  no single function was the culprit. Coverage uses `--ir-minimum`; the gate
  becomes "all lines hit, branches reported". Runtime with via_ir: 17,224 B.
- **Public Job/App mappings made internal** (`jobs`/`apps` → internal;
  access via `getJob`/`getApp`). Part of the stack-too-deep fix.
- **Per-item fixture files** (134 files under `contracts/test/fixtures/`).
  A single 2 MB JSON costs ~1.3G gas in SSTOREs (exceeds forge's
  1,073,741,824 gas limit); per-category splits still failed (EVM memory
  never shrinks inside one test; re-reading the 1.46 MB applies.json blew
  the gas limit). Path convention: `"<dir>/<item>.<json-path>"` — the part
  before the FIRST "." is the file, the rest is the JSON path inside it.
- **Foundry JSON limits:** `vm.parseJson*` rejects quoted keys containing
  ":" and bare numeric-string keys, and has no `.length` selector for
  arrays. Fixtures use arrays + plain-identifier keys; `Base.t.sol` has
  `parseJson*Array` helpers.
- **`vm.expectRevert` does not work on internal library calls** (Foundry
  1.8.6): it intercepts the library's inner staticcall. `RequireKeyHarness`
  external wrapper contract used instead.
- **`vm.expectRevert` breaks when a fixture read (cheatcode call) happens
  between it and the target call.** `Base.t.sol` helpers `_expectRevertSel` /
  `_expectRevert` use low-level calls with pre-built calldata.
- **Etched-contract storage starts zeroed:** `uint64 public nextJobId = 1;`
  never runs on etched code. Fix: no initializer + `jobId = ++nextJobId;`.
- **Foundry does not auto-increment `block.number` between calls in a
  test.** Helpers roll blocks between stages (applied 100, committed 200,
  releases after 300).
- **Etched mocks have no storage:** mock state must be set through the
  ETCHED address, never the original deployment.
- **Real-crypto FFI bounds (measured 2026-11-29):** verify ~2.3 s, keygen
  ~0.8 s per Node spawn. RealFuzz shortlist subsets bounded to 5 runs,
  RealInvariant to 4 runs × depth 10; the mock suites are the high-volume
  layer. The plan's realcrypto defaults (fuzz 200, invariant 32×20) are
  infeasible at this latency.
- **`nextJobId` semantics:** `nextJobId()` returns the LAST assigned id
  (not "next") because of the pre-increment assignment.
- **Secret scanner scope (2026-11-29):** the scanner now covers only
  committable files (`git ls-files --cached --others --exclude-standard`);
  gitignored files (e.g. `api/.env.local`, `app/.env.local`) can never be
  pushed and are not scanned. (Those two files exist locally, are gitignored
  and were never committed — no leak. Contents not inspected.)
- **LAB KEM hashes are deterministic labels** (`keccak256("coldread-kem/<role>")`),
  not registered KEM keys — same pattern as the test fixtures. The contract
  only checks non-zero + distinct + != employer. Real ML-KEM-1024
  registration (PR-08) is a separate step for the real job.
- **ABI is generated from the build artifact (2026-11-29).**
  `contracts/script/export-abi.mjs` regenerates `api/src/abi.ts` (+
  `contracts/deployments/abi.json`) from `out/Coldread.sol/Coldread.json`;
  `scripts/export-abi.mjs` re-exports it to `tools/lib/abi.json`. The
  previous hand-written ABI was stale (`apply` instead of
  `submitApplication`; missing `getJob`/`getApp`/`employerNonce`/`nextJobId`/
  `acks`/`paramsHashOf`) and the relayer allowlist (`api/src/txAllow.ts`,
  `api/ops/gas.json`, `api/test/txAllow.test.ts`) used the wrong name too —
  all fixed and verified (api ABI == build ABI; txAllow 4/4, digests 11,
  chain 6 green). The digest tag `coldread/apply/v1` is NOT the function
  name and is unchanged.
- **Mutation run 1 (2026-11-29): 21/26 killed, 5 survived; accept-all 2 failed (needs >= 10).**
  The survivors were all genuine test gaps, not contract bugs:
  M02 (exact-half threshold k == n/2) — no even-`n` job in fixtures;
  M03 (maxShortlist == 10 rejected) — no ceiling-value job; M05
  (minApplicants == maxApplications rejected) — suite-mapping artifact:
  job 3 (min == max) is created in ApplyTest, not CreateTest; M16
  (same-block release) — the existing test rolled to committedBlock - 1,
  never exercising `==`; M20 (duplicate app ids in a shortlist) — only
  descending order was tested. All five closed with new tests
  (testCreateBadThresholdExactHalf, testCreateMaxShortlistCeilingAccepted,
  testReleaseAtCommitBlock, testCommitShortlistDuplicateAppIds; M05's suite
  corrected to ApplyTest) — re-run pending. Accept-all failed only 2
  because the real-crypto suite had only 2 contract-level negative tests
  (direct-verifier checks bypass PqcLib.verify, so they cannot fail it);
  10 more contract-level negative real-crypto tests were added
  (RealCrypto.t.sol, 12 total) — M00 re-run pending.
- **via-IR Yul stack limit in tests (2026-11-29).** `testCreateBadThresholdExactHalf`
  in its inline form (panel/KEM loop + `vm.toString` + `encodePacked` +
  a struct `abi.encodeCall` in one function) fails compilation with
  "Variable value_23 is 1 too deep in the stack". Fix: loop-free helper
  (`_jobParams4Panel`, straight assignments + a constant 4th KEM hash)
  and a separate `_fabricatedCreateSig` helper. Test-only limitation;
  the contract itself compiles. Rule: keep test functions shallow;
  split array-building and sig fabrication into helpers.
