# Coldread — security notes

Contract: `contracts/src/Coldread.sol` (~700 lines) + `contracts/src/PqcLib.sol`.
Ownerless, moneyless, no `payable`/`receive`/`fallback`/`selfdestruct`/
`delegatecall`, no `msg.sender` authorisation, no upgrade. The only external
calls are two `staticcall`s to the Diana precompiles `0x…0a01` (`pqcVerify`)
and `0x…0a02` (`pqcKeyStatus`). Inline assembly exists only in `PqcLib.sol`
(`memory-safe` decode blocks). Runtime 17,244 B (< 24,576 B).

## Slither triage — 2026-11-29 (slither 0.11.6, solc 0.8.28)

Command: `slither src/Coldread.sol --solc ~/.svm/0.8.28/solc-0.8.28`
(full output: `contracts/slither-report.txt`).
**19 results, all INFO-level, 0 HIGH / 0 MEDIUM**, in 5 detector groups.
Every group is triaged below; none is fixed because each is by design or a
false positive, and changing the code for them would change the deployed
bytecode without improving security.

| Detector | Sites | Verdict | Reason |
|---|---|---|---|
| `divide-before-multiply` | `PqcLib.keyStatus` `:93` — `160 + ((len + 31) / 32) * 32` | False positive / by design | The division is an intentional ceiling division (round the key length up to a whole word) for the exact-length check; the result is only compared for equality with `n`, so no precision is lost and no value is computed from it |
| `block-timestamp` | 12 functions (`stateOf`, `createJob`, `_checkJobParams`, `submitApplication`, `withdraw`, `commitScores`, `revealScores`, `commitShortlist`, `release`, `ackRelease`, `neverRevealable`, `_scoresRoot`) | By design | Every timestamp use is a deadline / `sigDeadline` ordering check in a moneyless contract — no funds depend on a timestamp. A miner can shift a timestamp by seconds; deadlines are hours/days and tests cover ±1 s boundaries. `_scoresRoot`'s `i < hashes.length` is a loop bound, not a timestamp — detector false positive |
| `assembly` | `PqcLib.verify` `:56–58`, `PqcLib.keyStatus` `:78–83`, `:88–90`, `:96–100` | By design | `memory-safe` assembly only, for decoding precompile returns (read one word, copy key bytes). Allowed by gate G1 (assembly only in `PqcLib`). No dynamic dispatch, no delegatecall |
| `cyclomatic-complexity` | `_checkJobKeys` (15), `commitShortlist` (21) | By design | Validation loops with fail-closed reverts; splitting them would change the contract for no security gain. Mitigation: every branch has a named test (coverage map 89/89, `docs/COVERAGE.md`) |
| `low-level-calls` | `PqcLib.verify` `:52–53`, `PqcLib.keyStatus` `:67–68` | By design | There is no high-level interface for the custom precompiles — `staticcall` (not `call`) is the only way to reach them. Return data is strictly validated (verify: exactly 32 bytes equal to 1; keyStatus: exact length + offset `0x80` + ranges) |

## Forge lint exclusions (`contracts/foundry.toml`, `[lint] exclude_lints`)

| Lint | Why it fires by design |
|---|---|
| `divide-before-multiply` | Same ceiling-division exact-length check as above (`PqcLib.sol:93`) |
| `unsafe-typecast` | Casts whose ranges are enforced by construction (e.g. `uint8` panel/threshold values bounded by `_checkJobParams`; `uint64` timestamps) |
| `block-timestamp` | Same deadline ordering as above |
| `reentrancy-events` | Events are emitted after state changes where the check-effects-interactions order applies; the contract makes no external calls except precompile `staticcall`s (which cannot re-enter — they are view-only precompiles) |
| `calls-loop` | The only calls in loops are the read-only precompile `staticcall`s (key checks during shortlist verification); they cannot change state |
| `require-revert-in-loop` | Validation loops revert fail-closed on the first bad entry (a bad signature / bad key must abort the whole action, not be skipped) |

## Security properties (asserted by tests, not just claimed)

- **Authorisation is signatures, not `msg.sender`.** Every state change takes
  an ML-DSA-87 signature over a digest binding the action (chain id 9800,
  contract address, per-action tag, action fields, `sigDeadline`, employer
  nonce). The relayer's identity is irrelevant. Invariants I1–I12
  (`test/Coldread.invariant.t.sol`) + replay suite (8 tests) + live attack
  lab A1–A22 (mined txs after deploy).
- **Key pinning.** Panel + employer key hashes are recorded at `createJob`;
  every signed action verifies against the pinned hash (`verifyForKey`). A
  rotated key cannot sign (fail closed). Legacy PoP-false keys are refused
  (`NotProven` → `PossessionNotProven`).
- **Blind scoring.** Scores are committed as hashes first; nobody can reveal
  before the commit window closes or all members have committed; the
  shortlist needs ≥ k distinct revealed signers.
- **One-use state.** Apply, commit, release, score-commit and ack are all
  single-use (revert on repeat); `release` in the commit block reverts.
- **Fail closed.** The strict key-status decoder rejects any malformed
  precompile return; `verify` requires exact sizes and an exact 32-byte `1`.
- **No value.** Invariant I10: the contract's ETH balance is always 0.

## Trust assumptions (residuals)

- **The two precompiles.** If Diana's `0x0a01`/`0x0a02` behaved differently,
  verification would follow them. Mitigation: the live conformance suite
  (`test-live`, 5/5 on Diana 2026-11-29, `docs/PRECOMPILE_CONFORMANCE.md`)
  checks the real precompiles, and the strict decoder rejects malformed
  returns.
- **"One human per key" is unprovable on-chain.** The contract enforces
  distinct addresses, distinct ML-DSA key hashes and distinct KEM hashes;
  the human claim stays DECLARED (see `tools/independence.mjs`).
- **Timestamps.** Deadlines depend on `block.timestamp` (see the
  `block-timestamp` triage above). No funds are at stake; the worst case is
  a deadline boundary shifting by seconds.
- **QoreSeal (A16) is unreviewed.** The sealed-envelope layer is client-side;
  the contract only stores hashes. Its review is out of scope for this file.
