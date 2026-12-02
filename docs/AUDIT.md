# Audit notes

Date: 30 November 2026
Contract: `contracts/src/Coldread.sol` with `contracts/src/PqcLib.sol`, deployed on QoreChain Diana testnet at `0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133`.
Report: [`docs/audit/coldread-qcaia-2026-11-30.pdf`](audit/coldread-qcaia-2026-11-30.pdf), produced by the QoreChain AI contract auditor (QCAIA) on the flattened source (setting "Ethereum (EVM/Solidity)"). Score 82/100, risk level MEDIUM, 0 critical, 1 high, 2 medium, 1 low, 1 info. Quantum readiness reads "not scored", which is expected for the Solidity setting.

The auditor reads pasted source only. It does not compile, run tests or see the chain, and its own documentation calls it a second look, not a formal audit. Each finding below was checked against the code and the test suite (`forge test` on 2 Dec 2026: 211 tests passed, 0 failed). The deployed contract was not changed.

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
