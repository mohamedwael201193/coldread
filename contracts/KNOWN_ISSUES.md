# Coldread — known issues

Open issues and accepted limitations. Nothing here is hidden from the
README; each entry states the impact and the plan.

## Open (need an external action)

- **Not yet deployed on Diana.** Blocked on funding (PR-12): the deployer
  needs one 100 QOR faucet claim by the owner (see `docs/PROBES.md`).
  `node contracts/script/deploy.mjs --check` reports NOT DEPLOYED YET.
  Impact: the frontend runs in LAB/snapshot mode; `tools/reverify.mjs` and
  `tools/indexer.mjs` fail without `COLDREAD_ADDRESS`.
- **QCAI Stage 1+2 not run.** Dashboard sign-in is owner-gated (PR-15).
  The flattened sources will be produced with `forge flatten` when the owner
  signs in. Impact: Tech evidence only — QCAI is never a PQ point.
- **Live attack lab A1–A22 not yet mined.** Needs the funded deploy (PR-10).
  Every attack already has a unit test proving the expected error.
- **Frontend ABI mismatch (integration).** `app/src/lib/contract.ts` lists
  `apply(...)` and public `jobs(uint64)` / `apps(bytes32)` getters — none
  exist on the contract (`submitApplication`; `jobs`/`apps` are internal
  with `getJob`/`getApp` accessors). The frontend never calls them today
  (only `getJob`/`getApp`/`panelOf`/`scoreStatus`/`stateOf`/
  `neverRevealable`/`orderingProof`), so nothing is broken live, but the ABI
  entries must be fixed to `submitApplication` before writes are wired.

## Accepted limitations (by design)

- **`via_ir = true` is required.** Legacy codegen hits "stack too deep"
  (PR-21). Consequence: `forge coverage` cannot compile this contract (see
  `docs/COVERAGE.md` — the substitute evidence is a 89/89 function+error
  mapping, not a percentage). No line-coverage % is claimed anywhere.
- **Real-crypto FFI latency.** `verify` ~2.3 s, `keygen` ~0.8 s per Node
  spawn, so the real-crypto fuzz/invariant suites are tightly bounded
  (shortlist fuzz 5 runs, invariants 4×10). The mock suites are the
  high-volume layer; the README/docs must say which layer is which.
- **LAB KEM hashes are deterministic labels** (`keccak256("coldread-kem/<role>")`),
  not registered KEM keys (same pattern as the test fixtures). Real ML-KEM-1024
  registration (PR-08) is a separate step for the real job.
- **Runtime size varies slightly between builds** (17,224 B in the Phase 2
  build, 17,244 B in the 2026-11-29 deploy-check build; cause not
  established). Both are well under the 24,576 B limit, and `deploy --check`
  compares the on-chain code against the artifact built at deploy time.
- **"One human per key" is unprovable on-chain.** The contract enforces
  distinct addresses, distinct ML-DSA key hashes and distinct KEM hashes;
  the human claim stays DECLARED.
- **Testnet only.** Diana (chain id 9800) only. Test QOR has no value.
  Never mainnet.
