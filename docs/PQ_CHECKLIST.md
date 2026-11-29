# PQ checklist — section 5.2 discipline (G2)

Each item is a test and a checkbox. All tests named here are green as of
2026-11-29 (unit 196, fuzz 8, invariants I1–I12, real-crypto 5+2, live 5/5).

| # | Discipline item | Named test(s) | Evidence |
|---|---|---|---|
| 1 | Lowercase constant precompiles in `PqcLib` (`0x…0a01`, `0x…0a02`); view `precompiles()` returns them | `PqcLibTest.testPrecompilesView` | `contracts/src/PqcLib.sol:22–23` constants; live: `docs/PRECOMPILE_CONFORMANCE.md` (real calls to both addresses on Diana, blocks 0xa6f98c–0xa6f9b5) |
| 2 | Length checks inside the contract before any precompile call: key exactly 2,592 bytes, signature exactly 4,627 bytes | `PqcLibTest.testVerifyWrongPkLength`, `testVerifyWrongSigLength`, `testCheckKeyBadLength`; `KeyStatusVectorsTest` length vectors | `PqcLib.verify` returns false on wrong sizes without calling the precompile; `checkKey` returns `BadKeyLength` |
| 3 | 4-tuple with PoP: `registered`, `algoId == 1`, `possessionProven == true`, key length 2,592. A PoP-false (legacy) account fails closed | `KeyStatusVectorsTest.testValidRegisteredProven`, `testCheckKeyNotProven` (PqcLibTest + KeyStatusVectors), `testRequireKeyRevertsNotProven` | Live: registered Diana account returns `(true, 1, 2592 bytes, true)`; PoP-false → `NotProven` → `PossessionNotProven` revert |
| 4 | Fail closed: raw `staticcall`; failed call, short or odd return data, return size not exactly 32 for verify, non-canonical offset for key status → false/revert, never "accept" | `KeyStatusVectorsTest.testPrecompileReverts`, `testMalformedMapsToUnavailable`, length/offset mutation vectors; `PqcLibTest.testRequireKeyRevertsUnavailable` | Strict decoder: offset must be exactly `0x80`, exact length `160 + 32*ceil(len/32)`, max pk 8192; verify requires exactly a 32-byte return equal to 1 |
| 5 | Key pinning: panel and employer key hashes recorded at `createJob` and checked with `verifyForKey`; a rotated key makes that signer unable to sign (fail closed) | `PqcLibTest.testCheckKeyPinnedMismatch`, `testCheckKeyPinnedOk`; `CommitTest` rotated-key shortlist rejection (`forgeries.shortlistRotated`); `ReplayTest` cross-job replay | `createJob` stores `_panelPkHash` + employer pk hash; every signed action verifies against the pinned hash |
| 6 | Domain separation: chain id, contract address, per-action tags, single-use state, `sigDeadline`, employer nonce | `ReplayTest` (8 tests: cross-action, cross-job, cross-chain, cross-contract); `DigestVectorsTest` (9 vectors, incl. `createJob1`/`createJob2` parity) | Digests bind `TAG_<action> ‖ chainId 9800 ‖ contract ‖ action fields`; a signature for one action fails in every other |
| 7 | No `msg.sender` authorisation: every state change is authorised by an ML-DSA signature over a digest binding the action; the relayer's identity is irrelevant | G1 grep (see below) + every state-changing function takes `(params, sig)` and verifies via `PqcLib.verifyForKey` | `grep -rn "msg.sender\|payable\|receive(\|fallback(\|selfdestruct\|delegatecall\|tx.origin" contracts/src/` — the only match is a doc comment stating `msg.sender` is never used for authorisation |
| 8 | No value handling: no `payable`, no `receive`, no fallback, no owner, no upgrade, no `selfdestruct`, no `delegatecall`, no external calls except the two precompile `staticcall`s | G1 grep + invariant I10 (contract ETH balance is always 0) | Only external calls in `src/`: `PqcLib.sol:53` (`pqcVerify` staticcall) and `:68` (`pqcKeyStatus` staticcall). Inline assembly exists only in `PqcLib.sol` (`memory-safe` decode blocks) — allowed by G1 |

## Residuals (honest)

- The contract trusts the two precompiles: if Diana's `0x0a01`/`0x0a02`
  behaved differently, verification would follow them. Mitigation: the live
  conformance suite (`test-live`, 5/5) checks the real precompiles on every
  run, and `PqcLib`'s strict decoder rejects any malformed return.
- ML-DSA-87 keys are 2,592 bytes; the contract never sees the secret key.
  Key generation/signing happens off-chain (browser, relayer, or test FFI).
- "One human per key" cannot be proven on-chain; the contract enforces
  distinct addresses, distinct ML-DSA key hashes and distinct KEM hashes —
  the human claim stays DECLARED (see `tools/independence.mjs`).
