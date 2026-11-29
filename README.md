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
| Contract | `0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133` |
| Deploy tx | `0x92980a9fb85fe867ba3dc303acb90be8c1ee00e73b1d6960528cea0165f42d30` (block 10993242) |
| LAB job #1 tx | `0xacc305b8c926b884cf3931c8237227fbc158ba83c9f17fb569b74d2e73aaa357` (block 10993253) |
| Demo job #2 tx (apply open until 11 Dec 2026 22:29 UTC) | `0x0f01f5ddd6b9a3d59c55f7ead160fe20717b0e53179cbdeeac9583eb03748706` (block 10993677) |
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
