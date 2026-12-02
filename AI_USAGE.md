# AI usage

Where AI was used in Coldread, and what was checked by other means.

## Tools

An AI coding agent worked on this repository under the owner's direction.
The owner set the requirements, made the product and design decisions, holds
the accounts and keys, and decides what is submitted.

## What the agent produced

- `contracts/src/Coldread.sol` and `contracts/src/PqcLib.sol`, with the unit, fuzz, invariant, real-crypto and live test suites
- the React app in `app/`, including key derivation, sealing, identity encryption and the digest builders
- the relayer API in `api/`, the CLI tools in `tools/`, and the deploy and re-verification scripts in `contracts/script/`
- the documentation in `docs/`, the operator record in `ops/`, the README and its diagrams

## What the agent also did

- Ran the live tests on the Diana testnet: it drove a browser with QoreX holding Coldread-operated test wallets (employer and three panel members) and created the test applicants for jobs 19 to 21. Those are team test identities, labelled as such in the README, and their recovery phrases are kept in local files outside this repository.
- Measured the byte sizes, gas figures and transaction hashes quoted in the README by reading them back from the chain.
- Did not post, submit or message anything on the owner's behalf.

The contract audit in `docs/audit/` was produced by a separate AI audit tool, not by this agent. Its findings were triaged by hand in `docs/AUDIT.md`.

## What runs in the product

Coldread itself runs no AI model. No applicant, panel or employer data is sent to any AI service: the app, the API and the contract do not call one.

## What was verified independently of the agent's own claims

- On-chain figures in the README were read from the Diana EVM RPC and the Cosmos REST API: transaction receipts, event logs, bytecode, balances and EVM window state.
- Contract behaviour was checked by the test layers listed in the README, by a mutation run recorded in `contracts/mutations-results.json`, by the function and error map in `contracts/script/coverage-map.mjs`, and by the live precompile conformance suite in `contracts/test-live/`.
- Code and claims were reviewed by separate reviewer passes before delivery, and the review findings were applied.
- The owner reviews the delivered work and approves what is submitted.

## What no model receives

- Application keys: the master, the secp256k1 key, the ML-DSA-87 key and K are generated in the browser or in the CLI kit, and stay on the machine that holds them.
- Job plaintext: skills are sealed to the panel and identities are encrypted under K before anything leaves the applicant's browser.

## Testnet operational keys

Job #1 and job #2 use the LAB demo panel, whose keys are public by design.
The deployer key is kept in a local file outside this repository. The relayer
and funder keys are set as secrets in the API host's environment. None of the private keys is in
the repository or in the web app bundle.

## Accountable party

The owner is accountable for every claim and every transaction in this
repository.
