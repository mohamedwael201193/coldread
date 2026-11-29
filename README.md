# Coldread

Blind hiring on QoreChain. Applicant names stay sealed until a post-quantum
signed shortlist is committed on chain. Track: Encrypted Apps, QoreChain
"Build Before Q-Day" (Diana testnet only, chain id 9800).

- App: https://coldread-app.vercel.app
- API: https://coldread-api.onrender.com
- Licence: MIT (see `LICENSE`)

## What is deployed

| Item | Value |
| --- | --- |
| Contract | `0xff1b4e53d52b8bdd1a2538d9338efe53e7f2dc5e` |
| Deploy tx | `0x2bc49dbd1bc903bc47c447a3b160e7c740e2976c7aa664425800119684c08a9d` (block 10981864) |
| LAB job #1 tx | `0xd19961cfbbf4c25e3f895880a8fa9cee362921bb453ad2efd2227d9884725b55` (block 10981880) |
| Deployer | `0x1E65F11390e22Bb3DB929Bb151790C881699004a` |

The on-chain runtime code is checked against the local build:

```
cd contracts && node script/deploy.mjs --check   # prints MATCH
```

Testnet QOR has no monetary value. Nothing here touches mainnet.

## Layout

- `contracts/` Solidity (Foundry, `via_ir`), deploy scripts, `KNOWN_ISSUES.md`
- `app/` frontend (Vite + TypeScript)
- `api/` relayer and read API
- `tools/` re-verification and indexer scripts
- `docs/` deployment notes, judge reviews, post-quantum checklist
- `ops/` operator parameters and the public LAB account list

## Build and test

```
npm ci
cd contracts && forge build && forge test
```

See `docs/DEPLOY.md` for deployment and `contracts/KNOWN_ISSUES.md` for open
items and accepted limits.
