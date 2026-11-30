# Precompile conformance — Diana live (G8)

- **Date:** 2026-11-29, run finished 01:50:29 UTC
- **Chain:** Diana testnet, EVM chain id 9800, RPC `https://evm-testnet.qore.host`
- **Blocks during the run:** `0xa6f98c`–`0xa6f9b5` (10,942,860–10,942,901)
- **Suite:** `contracts/test-live/LiveDiana.t.sol`, run with
  `FOUNDRY_PROFILE=live forge test` — **5 passed, 0 failed** (23.4 s)
- **Method:** real `eth_call` via `contracts/script/ffi/live-call.mjs`
  (read-only, no transaction, no key, no funding)

## Why not a fork

A Foundry fork CANNOT test QoreChain's custom precompiles: revm does not know
`0x0a01`/`0x0a02`, so on a fork they read as empty accounts and every call
returns empty/false. Proven 2026-11-29: the forked version of this suite
failed 4/5 (keyStatus `ok=false`, verify `false` for a valid signature, raw
return length 0) while the same calls against the live RPC returned the real
data below. The tampered-signature test passed on the fork only trivially
(false for everything). The suite therefore routes every precompile call
through the live RPC; the fork is not used at all.

## Live results (all read from the real precompiles)

| Check | Live observation |
|---|---|
| `pqcKeyStatus` on a registered account (`0x392f50b1955a827458A320205e19acf7C664f116`, Pocket Drop's deployer — read-only) | `success=true`, return length **2752** bytes, `registered=true`, `algoId=1`, public key **2592** bytes (`0xae6d961c…`), `possessionProven=true` |
| `pqcKeyStatus` on an unregistered account (`0x000…0001`) | `registered=false`, `algoId=0`, empty key, `possessionProven=false` |
| Raw `pqcKeyStatus` layout | word 0 = `1` (registered), word 1 = `1` (algoId), word 2 = `0x80` (bytes offset), word 3 = `1` (PoP); total `160 + 32*ceil(2592/32) = 2752` — exactly the layout `PqcLib`'s strict decoder requires |
| `pqcVerify` with a fresh real ML-DSA-87 signature (key generated + signed in-test via FFI over the exact `qorechain-msg-v1\|qorechain-diana\|0x…` bytes) | returns `1` (valid) |
| `pqcVerify` with a tampered message | returns `0` (invalid) |
| `pqcVerify` with a wrong-key signature | returns `0` (invalid) |

## Conclusion

`PqcLib`'s expectations match the live precompiles exactly: ML-DSA-87 is
algoId 1 with 2592-byte keys and 4627-byte signatures, the key-status layout
is the strict decoder's layout, and verification accepts only genuine
signatures over the `qorechain-msg-v1` message bytes. The contract's PQ layer
is conformant with Diana as deployed. (Precompile *gas* costs are not
measured here — `eth_call` gas is not the on-chain price; PR-03 measures
them from real transactions after the deploy.)
