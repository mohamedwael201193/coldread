# Mutation testing — Coldread.sol / PqcLib.sol

Runner: `contracts/script/mutation-check.mjs` (applies one exact-string
replacement, runs the named suite under `nice -n 10 forge`, restores the
file, records to `contracts/mutations-results.json`). Mutations:
`contracts/script/mutations.json` (M01–M28 + accept-all M00).
Accept-all (M00) mutates `PqcLib.verify` to `return true;` and runs the
real-crypto profile; the plan (§6.2.5) requires >= 10 real-crypto tests
to fail it.

## Run 1 — 2026-11-29

**21/26 killed, 5 survived. Accept-all: 2 failed (needs >= 10): FAIL.**

### Killed (21)

| Mutation | Killed by (failed / passed) |
|---|---|
| M01 inverted nonce check | CreateTest (23 / 1) |
| M04 minApplicants == maxShortlist accepted | CreateTest (1 / 23) |
| M06 inverted employer KEM check | CreateTest (9 / 15) |
| M07 inverted panel KEM zero check | CreateTest (9 / 15) |
| M08 inverted kCommit check | ApplyTest (13 / 9) |
| M09 inverted score-commit hash check | ScoresTest (18 / 6) |
| M10 inverted double-commit guard | ScoresTest (17 / 7) |
| M11 inverted reveal gate | ScoresTest (10 / 14) |
| M12 inverted double-reveal guard | ScoresTest (9 / 15) |
| M13 shortlist needs k+1 revealed scores | CommitTest (1 / 20) |
| M14 shortlist needs k+1 signers | CommitTest (10 / 11) |
| M15 (release) | ReleaseTest (10 / 2) |
| M17 inverted double-ack guard | AckTest (8 / 3) |
| M18 employer ack rejected | AckTest (2 / 9) |
| M19 inverted expiry gate | ExpiryTest (5 / 1) |
| M21 inverted size check | PqcLibTest (2 / 18) |
| M22 inverted precompile verdict | PqcLibTest (4 / 16) |
| M23 inverted offset check | KeyStatusVectorsTest (7 / 15) |
| M24 inverted exact-length check | KeyStatusVectorsTest (11 / 11) |
| M25 inverted algo check | PqcLibTest (8 / 12) |
| M26 inverted PoP check | PqcLibTest (6 / 14) |

M22 was validated first as the harness check (KILLED, 8 failed in
PqcLibTest) before the full run.

### Survived (5) — all genuine test gaps, not contract bugs

| Mutation | Why it survived | Fix |
|---|---|---|
| M02 exact-half threshold (k == n/2) accepted | No even-`n` job in fixtures; no test exercised `2k == n` | `testCreateBadThresholdExactHalf` (CreateTest): 4-member panel, k=2 must revert `BadThreshold` |
| M03 maxShortlist == 10 rejected | No job with the ceiling value 10 | `testCreateMaxShortlistCeilingAccepted` (CreateTest): maxShortlist=10 must be accepted (fabricated sig via `paramsHashOf`/`digestCreate` + mock allow) |
| M05 minApplicants == maxApplications rejected | Suite-mapping artifact: job 3 (min == max == 6) is created in ApplyTest (`testApplyTooManyApplications`), not CreateTest | `mutations.json`: M05 suite corrected to ApplyTest |
| M16 same-block release allowed | Existing `testReleaseSameBlock` rolled to `committedBlock - 1`, never exercising `==` (Foundry does not advance `block.number` per call, so the call landed at committedBlock - 1) | `testReleaseAtCommitBlock` (ReleaseTest): roll to exactly `committedBlock`; old test's comment corrected |
| M20 duplicate app ids in a shortlist accepted | Only descending order was tested, never equal ids | `testCommitShortlistDuplicateAppIds` (CommitTest): appIds [1,1,2] must revert `NotAscending` |

### Accept-all (M00) — 2 failed, needs >= 10: FAIL

Only `testRealRejectsTamperedMessage` and `testRealRejectsWrongSig`
failed. The real-crypto suite had only 2 contract-level negative
tests; the direct-verifier checks (`testRealVerifyDirect`) call the
FFI precompile directly and bypass `PqcLib.verify`, so they cannot
fail the accept-all mutation. Fix: 10 more contract-level negative
real-crypto tests added to `test-real/RealCrypto.t.sol` (12 total):
wrong withdraw / score-commit / shortlist / release / ack /
employer-ack signatures, outsider apply / score-commit / shortlist
signatures, job-2 signature on job-1 parameters.

## Run 2 — re-run of the 5 survivors + M00 (2026-11-29)

M02, M03, M05, M16 KILLED (each by exactly the 1 new test).
M20 SURVIVED once more: the first version of
`testCommitShortlistDuplicateAppIds` put the duplicate in the middle
(appIds [1,1,2]) with a smaller third id, so the mutated `<` check
still fired at i=2 and the test passed for the wrong reason. Fixed by
sorting the ids and putting the duplicate at the END ([a,b,b], a<b):
the mutated check cannot fire, the call proceeds to a signature
failure, and the test fails. M20 re-run alone: KILLED (1 failed, 21
passed in CommitTest). M00 re-run: **12 failed (needs >= 10): PASS** —
all 12 contract-level negative real-crypto tests fail accept-all.

## Run 3 — full run, final (2026-11-29, `contracts/mutations-results.json`)

**26/26 killed, 0 survived. Accept-all: 12 failed (needs >= 10): PASS.**

Single authoritative run with all fixes in place (runAt
2026-11-29T03:25:40Z). Per-mutation kill counts: M01 25, M02 1, M03 1,
M04 1, M05 1, M06 10, M07 10, M08 13, M09 18, M10 17, M11 10, M12 9,
M13 1, M14 10, M15 11, M16 1, M17 8, M18 2, M19 5, M20 1, M21 2, M22 4,
M23 7, M24 11, M25 8, M26 6 (failed tests per mutation; full detail in
`contracts/mutations-results.json`). M00 failed tests (12):
testRealRejectsJob2SigOnJob1, testRealRejectsOutsiderApplySig,
testRealRejectsOutsiderScoreCommitSig, testRealRejectsOutsiderShortlistSig,
testRealRejectsTamperedMessage, testRealRejectsWrongAckSig,
testRealRejectsWrongEmployerAckSig, testRealRejectsWrongReleaseSig,
testRealRejectsWrongScoreCommitSig, testRealRejectsWrongShortlistSig,
testRealRejectsWrongSig, testRealRejectsWrongWithdrawSig.

## Run 4 — full run with the key-pin mutants (2026-12-02, `contracts/mutations-results.json`)

**28/28 killed, 0 survived. Accept-all: 12 failed (needs >= 10): PASS.**

Two mutants added for the key rotation proof (job 26, `contracts/evidence/rotation-pin.json`):

| Mutation | Change | Killed by |
|---|---|---|
| M27 | `PqcLib.checkKey` ignores the pinned hash, so whatever key x/pqc holds after a `MsgRotatePQCKey` signs for the seat | RotationTest `testNewRegistryKeyCannotTakeThePinnedSeat` |
| M28 | `commitScores` passes a zero pin, so the seat follows the registry instead of the key pinned at creation | RotationTest `testNewRegistryKeyCannotTakeThePinnedSeat` |

M01–M26 and M00 were killed again on the current sources (225-test suite at the time). CI runs M01–M28 on every
contract change and weekly (`.github/workflows/mutation.yml`); M00 needs the real-crypto profile and stays local.
