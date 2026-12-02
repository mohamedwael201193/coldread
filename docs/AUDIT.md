# Audit notes

Two QCAI runs, both on the same deployed contract: Stage 1 (30 Nov 2026, 82/100) and Stage 2 (2 Dec 2026, 78/100). Stage 1 is below; [Stage 2](#stage-2-2-december-2026) follows it.

## Stage 1 (30 November 2026)

Date: 30 November 2026
Contract: `contracts/src/Coldread.sol` with `contracts/src/PqcLib.sol`, deployed on QoreChain Diana testnet at `0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133`.
Report: [`docs/audit/coldread-qcaia-2026-11-30.pdf`](audit/coldread-qcaia-2026-11-30.pdf), produced by the QoreChain AI contract auditor (QCAIA) on the flattened source (setting "Ethereum (EVM/Solidity)"). Score 82/100, risk level MEDIUM, 0 critical, 1 high, 2 medium, 1 low, 1 info. Quantum readiness reads "not scored", which is expected for the Solidity setting.

The auditor reads pasted source only. It does not compile, run tests or see the chain, and its own documentation calls it a second look, not a formal audit. Each finding below was checked against the code and the test suite (`forge test` on 2 Dec 2026: 211 tests passed, 0 failed; the suite is now 219 after the Stage 2 tests below). The deployed contract was not changed.

| # | Auditor severity | Finding | Our verdict |
|---|---|---|---|
| 1 | High | Missing access control on critical functions | False positive |
| 2 | Medium | Integer overflow in array indexing | False positive |
| 3 | Medium | Unchecked precompile calls in PqcLib | False positive |
| 4 | Low | Unbounded loop in `jobAppIds` | Real, harmless, documented |
| 5 | Info | No MEV protection for score reveal | Already handled by design |

## 1. Missing access control (False positive)

Coldread does not use `msg.sender` for authorisation, so a relayer can submit a transaction for someone else. Authority comes from an ML-DSA-87 signature over a domain-separated digest, checked through the `pqcVerify` precompile against the key that account registered on chain (registered, algorithm ML-DSA-87, possession proven, correct key length, pinned key hash).

- `createJob`: the employer's signature, a nonce and a deadline.
- `commitScores`: the panel member's signature, and the member index must be below the panel size.
- `commitShortlist`: at least k signatures from distinct panel members in ascending order.
- `release`: the applicant's signature.
- `ackRelease`: the signer's signature.
- `revealScores` has no signature on purpose. It accepts only the document and salt whose hash matches a commit the member already signed. It can publish what was committed and nothing else.
- `markExpired` only works in the Expired state and only records it.

Tests: `testCreateBadSignatureWrongJobSig` (Coldread.create.t.sol), `testCommitScoreBadSignature`, `testCommitScoreNotPanelMember`, `testRevealScoreNotPanelMember`, `testRevealScoreNoCommit`, `testRevealScoreMismatch` (Coldread.scores.t.sol), `testCommitShortlistBadSignature`, `testCommitShortlistNotPanelMember` (Coldread.commit.t.sol), `testReleaseBadSignature` (Coldread.release.t.sol), `testAckBadSignature` (Coldread.ack.t.sol), `testApplyReplayReverts` (Coldread.apply.t.sol).

## 2. Integer overflow in array indexing (False positive)

The contract is compiled with Solidity 0.8.28, which reverts on overflow and on out-of-bounds access, and it has no `unchecked` blocks. The only indexing that depends on caller input is `panelKemHash[i]` in `_checkJobKeys`. `createJob` runs `_checkJobParams` first, which requires `panelKemHash.length` to equal the panel length and the panel to have 3 to 5 members, so the loops are bounded and the lengths match.

Tests: `testCreateBadThreshold`, `testCreateBadThresholdMajority`, `testCreateBadThresholdExactHalf`, `testCreateKemHashInvalidZero`, `testCreateKemHashDuplicate` (Coldread.create.t.sol).

## 3. Unchecked precompile calls (False positive)

Both precompile calls in `PqcLib` check the call result and the returned data. `verify` returns false unless the call succeeded, the return is exactly 32 bytes and the word equals 1. `keyStatus` returns an empty status unless the call succeeded and the return data have the exact expected layout (head words, boolean ranges, offset, length, no trailing bytes). Any failure becomes `KeyCheck.Unavailable`, and the callers revert or return false, so the contract fails closed. Library functions marked `view` cannot write logs, and a log would not change the outcome.

Tests: `testPrecompileReverts`, `testMalformedMapsToUnavailable`, `testLenMismatchShort`, `testLenMismatchLong` (KeyStatusVectors.t.sol), `testVerifyWrongSig`, `testVerifyWrongSigLength`, `testVerifyWrongPkLength`, `testRequireKeyReverts`, `testRequireKeyRevertsNotProven`, `testRequireKeyRevertsUnavailable`, `testCheckKeyPinnedMismatch` (PqcLib.t.sol). The same calls were also exercised against the live Diana precompiles with read-only `eth_call`.

## 4. Unbounded loop in `jobAppIds` (Real, harmless, documented limitation)

`jobAppIds(jobId, offset, limit)` is a read-only view. Its loop runs at most to the number of applications, and a job accepts at most 250 (`MAX_APPLICATIONS_CEILING`). No transaction calls it, so it costs no one gas and changes no state. One edge case is real: `offset + limit` overflows when `limit` is close to 2^256, and the call then reverts instead of clamping. This only affects a caller who passes an absurd limit. The app and the API pass small page sizes. We did not redeploy for it.

## 5. No MEV protection for score reveal (Handled by design)

Scores are committed first, blind, with a signed hash. Reveals open only after every panel member has committed or the commit window has ended, and at least k commits must exist. A reveal must hash to the signed commit, so reordering or front-running a reveal cannot change a score. The shortlist then needs k panel signatures over the revealed scores root.

## Not covered

The auditor did not review the API, the app, the relayer or the off-chain key handling. The relayer is trusted only to pay gas: it cannot create, change or release anything without a valid signature from the right key.

## Stage 2 (2 December 2026)

Dashboard report: <https://dashboard.qorechain.io/audits/QCAIA-1796177899325-808EA7B0> (public). PDF copy: [`docs/audit/coldread-qcaia-stage2-2026-12-02.pdf`](audit/coldread-qcaia-stage2-2026-12-02.pdf).
Source: `forge flatten` of `contracts/src/Coldread.sol` (with `PqcLib.sol`), pasted with the "Ethereum (EVM/Solidity)" setting, so quantum readiness again reads "not scored". Score **78/100**, risk level MEDIUM, 0 critical, 1 high, 2 medium, 1 low, 1 info. The deployed contract was not changed, and no redeploy is needed. `forge test` on 2 Dec 2026 after adding the Stage 2 tests: 219 passed, 0 failed.

The score fell from 82 to 78 although the severity counts are identical. The auditor is a language model reading pasted text, so two runs on the same code do not give the same list or the same score. Two findings differ between the runs: the second medium (the withdrawal race in place of unchecked precompile calls) and the info line. We read both results as a second look and checked every finding against the code.

| # | Auditor severity | Finding | Our verdict | Tests |
|---|---|---|---|---|
| 1 | High | Missing access control on critical functions (`createJob`, `commitScores`, `commitShortlist`, `release`, `ackRelease`) | False positive (same as Stage 1 #1) | The Stage 1 list below; `testWithdrawnApplicantCannotBeShortlisted` |
| 2 | Medium | Potential overflow in array indexing (`_checkJobKeys`, `uint256 i` over a panel length) | False positive | `testCreatePanelTooSmall`, `testCreatePanelTooLarge`, `testCreateKemHashLengthMismatch` |
| 3 | Medium | Race condition in application withdrawal (`withdraw` open until `job.reviewDeadline`) | Not a bug as reported. One narrow real effect, documented, no redeploy | `WithdrawRaceTest` (4 tests, below) |
| 4 | Low | Unbounded loop in `jobAppIds` | Real, harmless, already paginated; one edge documented | `testJobAppIdsPagination`, `testJobAppIdsCeilingPageReturnsAll`, `testJobAppIdsAbsurdLimitReverts` |
| 5 | Info | No ERC compliance required | Agreed, nothing to fix | None needed |

### 1. Missing access control (False positive)

Same finding and same answer as Stage 1 #1 (section 1 above). Coldread never uses `msg.sender` for authority. Each listed function checks an ML-DSA-87 signature from the right key (employer, panel member, k distinct panel members, the applicant, or the ack signer) through the `pqcVerify` precompile, against a key hash pinned at job creation. Anyone may relay a call, and a relayer can pay gas but cannot authorise anything. The signature, panel-member and replay tests listed in Stage 1 section 1 cover it.

### 2. Potential overflow in array indexing (False positive)

The report says the index `uint256 i` runs over a `uint16` panel length. The code does not do that: `_checkJobKeys` takes `uint256 n = p.panel.length` and loops `uint256 i` below `n`, so the index and the bound have the same type. `createJob` calls `_checkJobParams` first, which requires 3 to 5 panel members and `panelKemHash.length == panel.length`; only then does `_checkJobKeys` index either array. Solidity 0.8.28 checks arithmetic and bounds, and the contract has no `unchecked` block. New tests: a 6-member panel and a mismatched `panelKemHash` length are both refused with `PanelSize` (`testCreatePanelTooLarge`, `testCreateKemHashLengthMismatch`), next to the existing `testCreatePanelTooSmall`.

### 3. Race condition in application withdrawal (Not a bug as reported; one narrow real effect)

The question: can an applicant withdraw after scores or a shortlist are committed, so that the shortlist or the release breaks? Answers, each shown by a test in `contracts/test/Coldread.withdraw.t.sol`:

- **After the shortlist is committed: no.** `withdraw` reverts with `AlreadyCommitted` (`testWithdrawAfterCommit`, Coldread.apply.t.sol). Release works for the shortlisted applicants.
- **After k panel members have revealed scores: no.** `withdraw` reverts with `WithdrawLocked`. This lock exists for exactly the race the auditor describes: the shortlist digest binds `activeCount`, and signing needs k revealed scores, so by the time any signature can exist the count can no longer change (`testWithdrawLockedOnceKScoresRevealed`; invariant I13).
- **After the blind score commits but before k reveals: yes, a withdrawal is accepted, and nothing breaks.** `testWithdrawAfterScoreCommitsKeepsShortlistAndReleaseWorking` withdraws one applicant after all three commits, then reveals. Signatures made over the old count are refused (`BadSignature`). Signatures made over the new count commit the shortlist, the withdrawn application stays `Withdrawn`, and a shortlisted applicant releases their key normally. The panel signs after the reveals, so it signs the count that is already final.
- **A withdrawn applicant on the shortlist: refused.** `testWithdrawnApplicantCannotBeShortlisted`: a shortlist that names a withdrawn application reverts with `NotApplied` before any signature is checked. A withdrawn application can never be shortlisted or released (invariant I4).
- **At the review deadline: harmless.** `testWithdrawAtReviewDeadlineCannotFollowWithShortlist`: a withdrawal at the last second of Review is accepted, but the job is then Expired and `commitShortlist` reverts with `NotInReview`, so no shortlist can follow. One second later the withdrawal itself is refused. The only effect is that the applicant's status reads Withdrawn instead of Expired.

**The one real effect (documented, not fixed):** while fewer than k scores are revealed, an applicant can withdraw and push `activeCount` below `minApplicants`, the anonymity-set floor. `commitShortlist` then reverts with `NotEnoughApplicants` and the job runs out its Review window (`testWithdrawBelowMinApplicantsBlocksShortlist`). It costs one signature and needs the withdrawal to land between the apply deadline and the k-th reveal, so it can delay or kill one job. It cannot expose a name, forge a shortlist or move funds. Fixing it would need a contract change and a redeploy (for example, locking withdrawals when the apply window ends). We did not redeploy: the hackathon deployment is frozen and linked from every proof. Mitigations in use today: the panel reveals as soon as the commit window allows, which closes withdrawals at k reveals; the employer can post a job with `minApplicants` well below the number of applications they expect; and a job that fails this way is cheap to re-post. The text above `withdraw` in the source says "any time before the job commits", which is looser than the code (the code also stops at k reveals and at the review deadline); the comment is not changed because that would change the deployed bytecode metadata.

### 4. Unbounded loop in `jobAppIds` (Real, harmless, already paginated)

`jobAppIds(jobId, offset, limit)` is a read-only view that already takes an offset and a limit, which is the auditor's own recommendation. A job holds at most 250 applications (`MAX_APPLICATIONS_CEILING`), and no transaction calls the view, so it costs no one gas. The edge case from Stage 1 stands: `offset + limit` overflows when `limit` is near 2^256 and the call reverts instead of clamping (`testJobAppIdsAbsurdLimitReverts`). A page of 250 returns every application (`testJobAppIdsCeilingPageReturnsAll`). The app and the API use small pages.

### 5. No ERC compliance required (Info)

Agreed. Coldread is not a token or an NFT and implements no ERC interface.

### Stage 1 and Stage 2 side by side

| | Stage 1 (30 Nov, 82/100) | Stage 2 (2 Dec, 78/100) |
|---|---|---|
| Counts | C0 H1 M2 L1 I1 | C0 H1 M2 L1 I1 |
| High | Missing access control: false positive | Missing access control: false positive (same) |
| Medium | Overflow in array indexing: false positive; unchecked precompile calls: false positive | Overflow in array indexing: false positive (same); withdrawal race: new, one narrow real effect documented |
| Low | Unbounded loop in `jobAppIds`: real, harmless | Unbounded loop in `jobAppIds`: real, harmless (same) |
| Info | MEV on score reveal: handled by design | No ERC compliance required |
| Contract changes because of the report | None | None |

Three of five findings repeat. The two that changed are the second medium and the info line. Stage 2 raised no new issue that endangers a name, a signature check or the shortlist, and found no critical issue. A pass of this kind reads pasted source only and does not compile, run tests or see the chain, so it is a second look and not a formal audit.
