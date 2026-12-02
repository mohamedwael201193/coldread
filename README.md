# Coldread

![Coldread title card: Judge the work cold](app/public/og.png)

**Blind hiring on QoreChain.** A candidate's name exists only inside one ciphertext, and that ciphertext opens only after a post-quantum signed shortlist is committed on chain.

`Track · Encrypted Apps` `QoreChain · Build Before Q-Day` `Diana testnet · chain id 9800` `MIT`

| What | Where |
| --- | --- |
| App | https://coldread-app-sepia.vercel.app |
| Try it, no wallet needed | [Apply to job #20](https://coldread-app-sepia.vercel.app/apply/20), open until 15 Dec 2026 22:31 UTC |
| A full round on chain | [Proof of job #19](https://coldread-app-sepia.vercel.app/proof/19): posted, reviewed, shortlisted and opened from QoreX wallets. Press **Check job #19 in this tab** to re-verify it in your browser |
| For judges | https://coldread-app-sepia.vercel.app/judges |
| API (health re-checks the deployed code hash on every call) | https://coldread-api.onrender.com/api/health |
| Contract | [`0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133`](https://explore.qore.network/address/0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133) · deploy [`0x92980a9f…65f42d30`](https://coldread-app-sepia.vercel.app/check/0x92980a9fb85fe867ba3dc303acb90be8c1ee00e73b1d6960528cea0165f42d30) · block 10,993,242 |
| Cover image, 16:9 | [`app/public/cover.png`](app/public/cover.png), 1920 by 1080 · share card `app/public/og.png`, 1200 by 630 |
| Demo film | <!-- FILM --> |

Every `0x` link goes to the app's own check page, which reads that transaction straight from the chain RPC (chain 9800). QoreChain's Dashboard explorer also renders them at https://dashboard.qorechain.io/explorer/tx/<0x hash> once its header is switched to Testnet.

The deployed runtime is 17,282 bytes with keccak `0x50f58cf500e4bbb80c9b1d6a93c7e180a8d5aafc1d3527fa560af4afdd42895a`. The API reads that code back on every health call and reports `codeMatch: true`.

## A full round from QoreX wallets: job #19

One job, run end to end through this app from four QoreX wallets on the Diana testnet (an employer and three panel members) and two applicants with throwaway keys. QoreX signed every employer and panel action: its `signArbitrary` produces an ML-DSA-87 signature over `qorechain-msg-v1|qorechain-diana|0x<digest>`, the exact bytes the contract checks with `pqcVerify`, against the key QoreX registered for the account with proof of possession. The applicants are team test runs; the chain checks are the same for anyone.

| Step | Signed by | Block | Transaction |
| --- | --- | --- | --- |
| Job posted (`createJob`) | employer, QoreX | 11,110,770 | [`0x2da285ed…fd944dae`](https://coldread-app-sepia.vercel.app/check/0x2da285ede948752500d351ecc1ad851ddc3870fca23aca6f66fc7c47fd944dae) |
| Application A | throwaway ML-DSA-87 key | 11,110,807 | [`0xd917a665…e8edb2c4`](https://coldread-app-sepia.vercel.app/check/0xd917a6655bd20544c93bf92dbda10fbe3b5cdda64825b1a578110daee8edb2c4) |
| Application B | throwaway ML-DSA-87 key | 11,110,810 | [`0xaa3d0aea…66f48c3b`](https://coldread-app-sepia.vercel.app/check/0xaa3d0aeacb560b7bbdedb7c01a0ee35dbdc78a07ed86958873fd71bf66f48c3b) |
| Score commit, panel 1 | QoreX | 11,111,261 | [`0xa2aaf101…0f162540`](https://coldread-app-sepia.vercel.app/check/0xa2aaf1015439a4d8c8ce95f8ac7f2f1b3e975a49c6910b788b133bb30f162540) |
| Score commit, panel 2 | QoreX | 11,111,276 | [`0xdd301dad…0c6cf42e`](https://coldread-app-sepia.vercel.app/check/0xdd301dad6bed8624b5f9aeb03b097c5636669d77b301412240b2c9f20c6cf42e) |
| Score commit, panel 3 | QoreX | 11,111,291 | [`0xd82ccaaf…2456f2c7`](https://coldread-app-sepia.vercel.app/check/0xd82ccaaf7c128d4dcbace0cf318261711ce4d6ee02bcc6a380e80a462456f2c7) |
| Reveals 1, 2, 3 | none needed, must match a signed commit | 11,111,305 · 11,111,315 · 11,111,326 | [`0x8789affc…89a54526`](https://coldread-app-sepia.vercel.app/check/0x8789affcf96a3595e11e9bd8096bd235110b78e9c0f285ca929ce5e089a54526) · [`0x1217bf42…a23ad92a`](https://coldread-app-sepia.vercel.app/check/0x1217bf4219d939c27db2fbd7570c47be80b0b6b85d30c3491f694548a23ad92a) · [`0x2aa9c72b…5df19fd6`](https://coldread-app-sepia.vercel.app/check/0x2aa9c72b2341c335db0adcf61b5045d75e546ded81e1053b9d0d00f95df19fd6) |
| Shortlist committed, 2 of 3 | panel 1 and 2, QoreX | 11,111,618 | [`0x1ea11372…5f9e39f6`](https://coldread-app-sepia.vercel.app/check/0x1ea11372da5df2e9435ce105cf13ebe448fda04f63e400a804b5f5245f9e39f6) |
| Key released by the shortlisted applicant | throwaway key | 11,111,736 | [`0xc71cc672…a5408e7f`](https://coldread-app-sepia.vercel.app/check/0xc71cc672426a1f26cbf0e016bf285aef4487f409b2266f445503e9a5a5408e7f) |
| Employer opens the name, acks | QoreX | 11,111,763 | [`0xe486358c…3c7994c6`](https://coldread-app-sepia.vercel.app/check/0xe486358cec7d427a438fe7cb28318ac19812e2ec81d3e1b50f12ea7c3c7994c6) |
| Panel 1 opens the name, acks | QoreX | 11,111,777 | [`0x5a63d0a7…36b92ebb`](https://coldread-app-sepia.vercel.app/check/0x5a63d0a7d26157ef920cc3957cebef21358bee87e221c04b36e6afb436b92ebb) |

The applicant who was not shortlisted is never revealable: their key never left their browser. Re-check the whole job from chain logs: `COLDREAD_ADDRESS=0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133 node tools/reverify.mjs --job 19` (9 passed, 0 failed, 3 skipped on 2 Dec 2026).

A second round, job #21, ran on the live site itself on 2 Dec 2026 (00:50 to 01:40 Cairo, UTC+2) with the same wallets: post [`0xb3318b73…0b09e29027`](https://coldread-app-sepia.vercel.app/check/0xb3318b73841b37d18068ec42378a952af70b2bd2bc0caa06b5574b0b09e29027) (block 11,112,852), applications at blocks 11,112,874 and 11,112,924, three QoreX commits and three reveals, the 2-of-3 shortlist [`0xc4943043…33575165`](https://coldread-app-sepia.vercel.app/check/0xc4943043af5065630bc155501b17230827502fc378a02dbd82dd065333575165) (block 11,113,474), the release [`0x9cb64710…0c0cf2f9`](https://coldread-app-sepia.vercel.app/check/0x9cb64710a956ebadff72ed6e6d528c665661371120b38ace6ee3a8eb0c0cf2f9) (block 11,113,497), and acks from the employer [`0x8087ca26…1c9de683f4`](https://coldread-app-sepia.vercel.app/check/0x8087ca26ef6c3093df8890905b978a5465ab629f5ec899691551f51c9de683f4) and panel member 1 [`0x5a7c3125…e3d54fbb`](https://coldread-app-sepia.vercel.app/check/0x5a7c312504b101b0d2737eb932d05cac05a2f8685597dc4880d75ff1e3d54fbb). `tools/reverify.mjs --job 21`: 10 passed, 0 failed. Its title reads "Cut a 40-second product filmEdit a 60-second launch film" because a test script typed into the field without clearing it; the chain keeps it as posted.

The four QoreX wallets, public addresses only:

| Role | qor1 | 0x |
| --- | --- | --- |
| Employer | `qor1lr0cj8paa8spd8kec24d02hvfc3wapugw025ck` | `0xf8dF891C3De9e0169eD9C2aAd7aaEC4E22eE8788` |
| Panel 1 | `qor18gte990kma2u4s3sse0drax6cd0x2tu0jpcefk` | `0x3A179295F6DF55CaC230865eD1F4dAc35E652f8F` |
| Panel 2 | `qor1vn2u4atwxhecpve64ehvup2a80gyfyjwyt75v0` | `0x64d5caF56e35f380B33aaE6EcE055d3bd044924E` |
| Panel 3 | `qor1t3gxknh8ht0un29n6ekh8z8rm00ykf0k9m83sc` | `0x5c506B4ee7bADFc9a8B3D66D7388E3DBDE4b25f6` |

## Use it with QoreX

| Who | Where | What QoreX does | What the page reads from the chain first |
| --- | --- | --- | --- |
| Employer | [/employer](https://coldread-app-sepia.vercel.app/employer) | Signs `D_CREATE` for the job; later signs the ack after opening a released name | Your ML-DSA-87 key and proof of possession (`pqcKeyStatus`), your ML-KEM-1024 key (KEM registry), your recipient card (verified against both), the same for every panel member |
| Panel member | [/panel](https://coldread-app-sepia.vercel.app/panel) | Signs the score commitment, the shortlist vote and the release ack | Your seat on the job (`panelOf`), the sealed answers (event logs), the revealed scores the shortlist is computed from |
| Applicant | [/apply/20](https://coldread-app-sepia.vercel.app/apply/20) | Nothing: applicants use a throwaway key made in the tab, so no wallet links them to the application | The panel's pinned keys and cards; sealing is refused on any mismatch |

QoreX registers the account's ML-DSA-87 key on its first send. It does not let a website register an ML-KEM key ("managed by the wallet itself"), so the KEM key, the recipient card and the decryption-only seal-key file come from one local command run with the same recovery phrase: `node tools/qorex-kit.mjs register-kem | card | seal-file --phrase-file <file>`. The kit checks that the key it derives equals the one QoreX registered before it signs anything, and the phrase never reaches a page.

The [attack lab](https://coldread-app-sepia.vercel.app/lab) has a **Replay all attacks now** button: it re-sends every recorded attack transaction as a free `eth_call` against the latest block (same sender, same calldata, nothing signed). On 2 Dec 2026 at block 11,114,816 it reported 22 of 22 refused. Six give the same error as the recorded run; the rest now stop at an earlier gate, because the deadlines have passed and the shortlists are on chain since.

Every multi-step action shows its real progress: signed (the wallet answered), sent (the relayer's tx hash), on chain (the receipt's block).

## The problem

Hiring reads the name first. That single ordering decision decides what every later judgement is worth: a reviewer who knows the name is no longer scoring the work, and nobody downstream can prove otherwise.

The effect is measured, not anecdotal. Bertrand and Mullainathan sent 4,870 fictitious resumes, identical in content, to more than 1,300 job ads, changing only the name at the top. Resumes with White-sounding names drew a 9.65% callback rate. The same resumes with African-American-sounding names drew 6.45%. A 50% gap, produced by the name alone ([American Economic Review 94(4), 991–1013](https://www.aeaweb.org/articles?id=10.1257%2F0002828042002561), DOI [10.1257/0002828042002561](https://doi.org/10.1257/0002828042002561)).

Policies do not fix this, because a policy is a promise about what happened inside a room. Coldread moves the ordering into a contract that anyone can audit, and keeps the name encrypted until the shortlist is already fixed.

## What it does

A job runs with four parties and no administrator.

| Party | Holds | Does |
| --- | --- | --- |
| Employer | ML-DSA-87 key, ML-KEM-1024 key | Publishes the job, rubric and deadlines as one hashed document, then cannot change them |
| Applicant | A throwaway key pair and one secret master, all generated in the browser | Seals their skills to the panel, encrypts their identity under a key only they hold, signs the application |
| Panel, 3 to 5 members | Registered ML-DSA-87 and ML-KEM-1024 keys | Opens the sealed skills, scores blind with commit-then-reveal, signs the shortlist |
| Contract | No owner, no upgrade path, no balance | Enforces every gate, verifies every signature through the chain's post-quantum precompiles |

![Diagram: who sees what](docs/diagrams/who-sees-what.svg)

The applicant's skills go to the panel, sealed. Their identity goes into a ciphertext that the panel cannot open. The chain stores bytes, hashes and signatures, and holds no plaintext, no name and no money.

Job #2 uses the public LAB demo panel; applicant skills on it are readable by anyone. Identity stays sealed under the applicant's own key. A production job uses a real panel with private keys.

The app also ships a LAB job that runs the same flow entirely in the browser with demo keys, labelled LAB on every screen, so a reviewer can try sealing, scoring and opening without a transaction.

## How a job runs

Each step is one transaction. Six of the seven are authorised by an ML-DSA-87 signature over a digest that names the action, the chain, the contract and the exact arguments; the seventh, a score reveal, is permissionless on purpose, and it can only ever submit a document that reproduces a commit a panel member already signed.

| Step | Call | Digest tag | What the gate enforces |
| --- | --- | --- | --- |
| 1 | `createJob` | `coldread/createJob/v1` | Panel of 3 to 5 distinct keys, threshold at least 2 and a strict majority, caps inside the ceilings, a single-use employer nonce, `metaHash` equal to the published job document |
| 2 | `submitApplication` | `coldread/apply/v1` | Job open, applicant is not the employer or a panel member, envelope sizes inside bounds, one application per address per job |
| 3 | `commitScores` | `coldread/scoreCommit/v1` | Inside the commit window, one commit per member, signature by the member's pinned key |
| 4 | `revealScores` | `coldread/scoreDoc/v1` | Opens only after every member committed or the commit window closed, and only with at least k commits; the salt must reproduce the commit |
| 5 | `commitShortlist` | `coldread/shortlist/v1` | At least `minApplicants` active, app ids strictly ascending and all live, k revealed scores, k signatures from members who revealed, one commit per job, ever |
| 6 | `release` | `coldread/release/v1` | Shortlisted only, strictly after the commit block, before the reveal deadline, envelope bound to the stored `kCommit` |
| 7 | `ackRelease` | `coldread/ack/v1` | A panel member or the employer attests that the released key opens the identity ciphertext. Evidence for the record, not a state gate |

![Diagram: the life of a job](docs/diagrams/job-lifecycle.svg)

Three details carry most of the weight.

The shortlist digest binds `activeCount`, so a signature is only valid for the exact set of live applications. To stop a late withdrawal from invalidating signatures that were already collected, withdrawals lock the moment k scores are revealed, and invariant I13 holds `activeCount` fixed from that point.

A release must land in a block strictly after the commit block, so the ordering is checkable from receipts alone rather than from timestamps that a block producer can nudge.

Signer indices and application ids must be strictly ascending, which makes each list canonical: two different encodings of the same shortlist cannot both verify.

## Where the name lives

![Diagram: key material](docs/diagrams/key-material.svg)

One random 32-byte master is created per application, in the browser, and never leaves it. Three one-way leaves come out of it, each domain-separated, so no leaf reveals the master or another leaf.

- The secp256k1 key becomes the EVM address that applies. It is funded with a small drip and carries no name.
- The ML-DSA-87 key signs every action. Its public key is registered on QoreChain with proof of possession, and the contract pins its hash at job creation.
- K is derived with HKDF-SHA256 from the master and the job id, and encrypts the identity plaintext with AES-256-GCM. The additional authenticated data binds the chain id, the contract address, the job id and the applicant address, so a ciphertext cannot be replayed into another job or another contract.
- The 24-word BIP-39 phrase is the only copy of the master that leaves the tab.

Skills take a different path. They are sealed to the panel's registered cards with QoreSeal, hybrid ML-KEM-1024 and X25519, under an AAD that names the job and the application. Sealing refuses when a recipient card does not match the KEM hash pinned in the job, so an application cannot be sealed to a key the employer swapped in later. On job #2 the recipients are the LAB demo panel, whose keys are public by design, so skills sealed to that job are readable by anyone; the identity ciphertext is unaffected, because it opens only with K.

## Built on QoreChain

![Diagram: QoreChain integration](docs/diagrams/qorechain-stack.svg)

Coldread uses QoreChain's post-quantum layer for authorisation, not as a badge on the front page. The chain verifies the signatures; the application never does.

| QoreChain primitive | How Coldread uses it |
| --- | --- |
| `pqcVerify(bytes,bytes,bytes)` at `0x…0a01` | Every signature check in the contract goes through this precompile: create, apply, withdraw, score commit, shortlist, release, ack |
| `pqcKeyStatus(address)` at `0x…0a02` | Reads the registered key, its algorithm id and its proof-of-possession flag, and compares the key hash to the one pinned at job creation |
| ML-DSA-87, FIPS 204, algorithm id 1 | The only authorisation primitive. 2,592-byte public keys, 4,627-byte signatures, exact lengths checked before any call |
| `MsgRegisterPQCKeyV2` | The one native message the browser is allowed to sign: the applicant registers a fresh key with proof of possession. Any other native message type is refused before signing |
| `MsgOpenEVMWindow` | A hybrid-signed Cosmos transaction opens the EVM lane with scoped limits: 17,000 blocks, 200 transactions, max value 55,875,000 uQOR, opened at height 10,981,862, with no target restriction (`allowed_targets` empty). The relayer's own window is narrower: pinned to the Coldread address, max value 1,500,500 uQOR. The API reads the window's remaining blocks and transactions before it relays |
| Bank `MsgSend` | Funds the deployer with 30 QOR and drips 0.1 QOR to applicant addresses that pass a proof of work |
| Comet RPC and Cosmos REST | Key lookups, panel signature storage and account reads. Both hosts send no CORS headers, so the API proxies an allowlisted subset |
| QoreSeal (`@qorechain/qoreseal`) | Hybrid ML-KEM-1024 and X25519 sealing and opening, plus recipient card verification, in the browser |
| `@qorechain/pqc` | ML-DSA-87 key generation, signing and verification in the browser and in the reviewer kit |
| `@qorechain/sdk` | Unified account derivation, hybrid signing for the funder account, EVM window reads |

The precompile layer is wrapped in one library, `contracts/src/PqcLib.sol`, written against the documented interface rather than copied from another project. It fails closed on every doubt. A failed call, a short return, a non-canonical bytes offset, an unexpected total length or a verify return that is not exactly one 32-byte word equal to 1 all produce `false`, and the caller raises a specific custom error. The registered-key return is decoded by hand against the canonical layout, and anything else is rejected rather than guessed at.

Messages are signed over `qorechain-msg-v1|qorechain-diana|0x<digest>`, so a signature made for one chain or one message shape cannot be replayed into another.

## What the contract guarantees

These are invariants in `contracts/test/Coldread.invariant.t.sol`, checked after every handler call in the invariant suite.

| | Property |
| --- | --- |
| I1 | A released application implies a committed job, a release block strictly after the commit block, and a release before the reveal deadline |
| I2 | `shortlistCount` never exceeds `maxShortlist`, which never exceeds 10, and the number of listed applications always equals `shortlistCount` |
| I3 | A commit is monotone: once committed, the flag never clears, and the commit block and shortlist hash never change |
| I4 | Status only moves forward: a withdrawn application never becomes shortlisted or released, and a released one stays released |
| I5 | Every application lands at or before the apply deadline, and the apply deadline is strictly before the commit |
| I6 | Applications never exceed the cap, `activeCount` always equals applications minus withdrawals, and a commit happens with at least `minApplicants` active |
| I7 | Rejection is permanent: once an application can never be revealed, it never becomes revealable and is never released |
| I8 | A commit exists only with at least k distinct signatures over the exact digest, each from a member who had already revealed |
| I9 | Panel, employer, key pins, caps and deadlines never change after creation, and panel key hashes and KEM hashes are pairwise distinct |
| I10 | The contract's balance is always zero |
| I11 | Reveals never exceed commits, commits never exceed the panel size, and no reveal succeeds with its gate closed |
| I12 | A revealed score document always has a commit behind it |
| I13 | Once k scores are revealed, `activeCount` never changes |

Around those invariants, the contract has no owner, no proxy, no pause, no upgrade path and no value handling. It cannot be pointed at a new implementation, and it cannot hold funds. Authorisation never uses `msg.sender`: the relayer's identity is irrelevant, and a stolen relayer key still cannot sign a shortlist.

**Audit:** an AI contract audit of the deployed contract scored 82/100 (MEDIUM, no critical issues); the PDF is in [`docs/audit/`](docs/audit/). Read the triage in [`docs/AUDIT.md`](docs/AUDIT.md) next to it: the PDF was run with the Ethereum setting and lists one High, and every finding is mapped there to the code and tests as a false positive, real but harmless, or handled.

## Evidence

Everything below is on Diana, or in this repository, and every on-chain row links to the transaction.

### On chain

| Item | Transaction | Block |
| --- | --- | --- |
| Deployer funded, 30 QOR | `0932662B…233B` | 10,981,854 |
| Deployer PQ key registered, proof of possession | `05F14759…324F` | 10,981,859 |
| EVM window opened, hybrid signature | `6F81C378…C981` | 10,981,862 |
| Contract deployed | [`0x92980a9f…65f42d30`](https://coldread-app-sepia.vercel.app/check/0x92980a9fb85fe867ba3dc303acb90be8c1ee00e73b1d6960528cea0165f42d30) | 10,993,242 |
| Job #1 created, LAB demo, 2 of 3 panel | [`0xacc305b8…73aaa357`](https://coldread-app-sepia.vercel.app/check/0xacc305b8c926b884cf3931c8237227fbc158ba83c9f17fb569b74d2e73aaa357) | 10,993,253 |
| Job #2 created, open to applications | [`0x0f01f5dd…03748706`](https://coldread-app-sepia.vercel.app/check/0x0f01f5ddd6b9a3d59c55f7ead160fe20717b0e53179cbdeeac9583eb03748706) | 10,993,677 |

The three Cosmos-form hashes at the top of that table (`0932662B…`, `05F14759…`, `6F81C378…`) are printed as text, not as links: neither QoreChain explorer carries the network in the URL, so a /tx/<hash> link opens on Mainnet and answers "Transaction Not Found" until the visitor switches the header to Testnet. The choice is a cookie in that browser (`qore-network`), not a link parameter: checked on 30 Nov 2026, `?network=`, `?net=` and `?chain=` change nothing, `/testnet/tx/<hash>` is a 404, and no testnet explorer subdomain resolves. To read one: open https://explore.qore.network, click **Testnet** once in the header, and paste the hash. The `0x` EVM hashes open on the app's check page, which reads the transaction from the chain RPC. They also render on QoreChain's own Dashboard explorer at https://dashboard.qorechain.io/explorer/tx/<0x hash> once its header is on Testnet, verified on the deploy transaction below (block 10,993,242). The standalone explorer cannot render a `0x` hash at all: it answers "Transaction not found: encoding/hex: invalid byte: U+0078 'x'".

Job #2 is open now: threshold 2 of 3, shortlist cap 3, minimum 6 applicants, application cap 200, apply until 11 Dec 2026 22:29 UTC, review until 13 Dec 2026 22:29 UTC. It uses the same LAB demo panel as job #1, whose keys are public, so skills applied to it are readable by anyone; identity stays sealed under the applicant's own key. It was created through the same signed path any employer uses, with the job document hash committed at creation.

The accounts behind those transactions:

| Account | Address |
| --- | --- |
| Deployer, employer of jobs 1 and 2 | `0x1E65F11390e22Bb3DB929Bb151790C881699004a` |
| Deployer, Cosmos side | `qor1rejlzyusug4m8kujnwc4z7gv3qtfjqz22l85a6` |
| Panel member 1 | `0x6CB75Ad5B07B4c3a38728375A0c74428494a63a4` |
| Panel member 2 | `0x78744c58B522744561Bf418876Fe62a106b42f9d` |
| Panel member 3 | `0x49F0E600036A9913793B197D070F41697AD6d415` |

An earlier deployment, before the withdraw lock was added, is recorded at `0xff1b4e53d52b8bdd1a2538d9338efe53e7f2dc5e` ([tx](https://coldread-app-sepia.vercel.app/check/0x2bc49dbd1bc903bc47c447a3b160e7c740e2976c7aa664425800119684c08a9d), block 10,981,864, 17,244 bytes). The current contract is the one with the lock, and it is the one the app points at.

### Build and deployment

| Check | Result |
| --- | --- |
| Runtime size | 17,282 bytes, against the 24,576-byte limit |
| Runtime keccak | `0x50f58cf5…42895a`, recorded in `contracts/deployments/diana.json` |
| On-chain code vs build artifact | `/api/health` hashes the deployed bytecode and compares it to the deploy record: `codeMatch: true`. `node contracts/script/deploy.mjs --check` repeats the comparison against the local build |
| Compiler | solc 0.8.28, optimizer 200 runs, `via_ir`, bytecode hash off, metadata off |
| Deploy gas | 3,790,225 |

### Contract test layers

| Layer | Size | What it covers |
| --- | --- | --- |
| Unit, mock precompiles | `forge test` (2026-11-30) prints `Ran 14 test suites in 10.09s: 211 tests passed, 0 failed, 0 skipped (211 total tests)`; the 8 fuzz and 2 invariant tests sit inside that run | Every function and every custom error, per action |
| Fuzz | 8 tests | Shortlist subsets, signer sets, reveal orderings, timestamps, deadlines, envelope sizes |
| Invariants | I1 to I13, 64 runs at depth 30 by default and 256 runs at depth 50 under the `ci` profile | The properties listed above, after every handler call |
| Real crypto | 15 lifecycle tests and 2 fuzz tests, real ML-DSA-87 through FFI | Genuine keys and signatures, including 12 contract-level rejection cases |
| Live precompiles | 5 of 5 on Diana | Real `eth_call` against `0x…0a01` and `0x…0a02` |
| Mutation testing | 26 of 26 mutants killed, plus an accept-all mutant | Every deliberate defect is caught by a named test |

The mutation run is recorded in `contracts/mutations-results.json`. The accept-all mutant makes verification return true unconditionally, and 12 contract-level real-crypto tests fail against it, which is the point: the tests fail when the cryptography stops being real.

### Live precompile conformance

`docs/PRECOMPILE_CONFORMANCE.md` records a run against the live chain at blocks 10,942,860 to 10,942,901, using real `eth_call` and no key.

| Check | Observed |
| --- | --- |
| `pqcKeyStatus` on a registered account | 2,752 bytes, `registered: true`, `algoId: 1`, 2,592-byte key, `possessionProven: true` |
| `pqcKeyStatus` on an unregistered account | 160 bytes, not registered, empty key |
| Raw layout | Four head words plus a length word and the key, exactly the layout the strict decoder requires |
| `pqcVerify` with a fresh signature over the protocol message | 1 |
| `pqcVerify` with a tampered message | 0 |
| `pqcVerify` with a signature from another key | 0 |

A local Foundry fork cannot test these precompiles: the EVM used by the fork reads `0x…0a01` and `0x…0a02` as empty accounts and returns nothing. The suite therefore routes every call through the live RPC, which is why the numbers above are from Diana rather than from a simulation.

### Function and error coverage

`forge coverage` cannot compile this contract: it forces the optimizer and `via_ir` off, and this contract needs `via_ir` to compile at all. Rather than split the contract and change the deployed bytecode, coverage is mapped instead of measured as a percentage. `node contracts/script/coverage-map.mjs` parses the sources and checks that every public and external function and every custom error is referenced by a test.

```
checked 90 items, 0 gap(s)
```

That run is from the current tree: 34 functions and 51 custom errors in `Coldread.sol`, 7 functions and 6 errors in `PqcLib.sol`.

### App and API

The app has 16 test files covering key derivation, sealing, identity encryption, digests, leak checking, native transaction allowlisting, routing and the API contract. The API has 8 test files covering the proxy allowlists, proof of work, rate limits, transaction allowlisting, digests and the Node request adapter. CI runs the API typecheck and tests, the shared digest and ABI parity check, a secret scan, a check that KEM registration exists only in the reviewer kit, and a check that no commit message carries tool attribution.

## What we used

| Area | Choice |
| --- | --- |
| Chain | QoreChain Diana testnet, EVM chain id 9800, Cosmos chain id `qorechain-diana` |
| Contract | Solidity 0.8.28, Foundry, `via_ir` |
| Post-quantum signatures | ML-DSA-87 ([FIPS 204](https://csrc.nist.gov/pubs/fips/204/final)) |
| Post-quantum key encapsulation | ML-KEM-1024 ([FIPS 203](https://csrc.nist.gov/pubs/fips/203/final)), hybrid with X25519 |
| Identity encryption | AES-256-GCM through WebCrypto, key from HKDF-SHA256 |
| Recovery | BIP-39, 24 words |
| Frontend | React 18, Vite 5, TypeScript, Tailwind, TanStack Query, viem |
| API | Node, viem, `@cosmjs/stargate`, zod, deployed on Render behind Vercel |
| Contract tooling | Foundry, `forge`, FFI harnesses for real ML-DSA-87 |

## Run it

```
npm ci

# contracts
cd contracts
forge build
forge test                                  # unit, fuzz, invariants on mock precompiles
FOUNDRY_PROFILE=ci forge test               # 10,000 fuzz runs, 256 x 50 invariants
FOUNDRY_PROFILE=realcrypto forge test       # real ML-DSA-87 via FFI
FOUNDRY_PROFILE=live forge test             # live Diana precompiles, read-only
node script/coverage-map.mjs                # every function and error mapped to a test
node script/mutation-check.mjs              # 26 mutants, each must be killed
node script/deploy.mjs --check              # on-chain runtime vs local build
cd ..

# app and API
npm test -w ./app
npm test -w ./api
npm run build -w ./app
npm run secret-scan
```

### Re-check in the browser

Every live proof page has a **Re-check it here** panel ([job 19](https://coldread-app-sepia.vercel.app/proof/19), [job 21](https://coldread-app-sepia.vercel.app/proof/21)). It reads the job from Diana and recomputes nine checks in the tab, without asking our server:

1. the contract's runtime code hashes to the published build and calls `0x…0a01` and `0x…0a02`;
2. every transaction for the job succeeded and went to the contract;
3. every ML-DSA-87 signature the contract accepted: the digest is rebuilt from the calldata, the signer's key is read from `pqcKeyStatus`, and the signature is verified in the browser over `qorechain-msg-v1|qorechain-diana|0x<digest>` (QoreX `signArbitrary` signatures included);
4. the employer and panel signing keys still hash to the pins set when the job was created;
5. the registered ML-KEM-1024 keys hash to the pins the applicants sealed to;
6. each revealed score sheet, with the salt from its reveal, re-hashes to the commit that landed earlier;
7. the shortlist hash, its cap, and k distinct panel signers;
8. every key release came after the commit block, for a shortlisted application only;
9. the contract's own count of applications that can never be opened.

Then **Change one digit and check again** flips one hex digit of a signed digest and shows the signature refused, **Download the evidence (JSON)** saves every digest, signature and key, and **Open an evidence file** verifies a saved file again offline. A file edited after download reports which signatures no longer verify.

LIVE, 2 Dec 2026 (about 02:15 Cairo, UTC+2), at 1440 and 390 px: jobs 19 and 21 each passed 9 of 9 checks with 11 of 11 signatures verified in the tab in 3 to 4.5 seconds. Job 20, still open, passed every check it has reached, with the other two marked as not reached yet.

### Re-check from a terminal

Re-verify the deployment from chain logs, with no key and no trust in this repository's records:

```
COLDREAD_ADDRESS=0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133 \
COLDREAD_DEPLOY_BLOCK=10993242 \
node tools/reverify.mjs --job 19
```

The verifier checks the deployment, recorded receipts, event replay, ciphertext integrity, signature and key pins, the shortlist rule, KEM pins, the never-revealed set, the multisig anchor, the claims table and the relayer status. It prints one `PASS`, `FAIL` or `SKIP` line per check and exits non-zero on any failure.

The ledger carries the transactions themselves: 17 recorded rows, job 2's three applications, job 4's applications, score commits, score reveals, shortlist, acks and release, and job 5's create transaction, each with its hash, result status and target. Check 2 re-reads every receipt from the chain, so a recorded row that no longer matches the chain fails instead of being skipped.

On the two demo jobs the panel and employer KEM pins are LAB labels (`keccak256("coldread-kem/<role>")`), not registered keys, so check 7 reports them as LAB label pins and does not count them as verified. Real KEM-key pinning is exercised only on a production job with a private panel.

Panel members and employers run their own keys from the command line:

```
node tools/reviewer-kit.mjs init --out reviewer.json
node tools/reviewer-kit.mjs register-pq --secret reviewer.json
node tools/reviewer-kit.mjs register-kem --secret reviewer.json
node tools/reviewer-kit.mjs card --secret reviewer.json
```

KEM registration lives only in this kit. The browser can sign exactly one native message type, the PQ key registration, and the built bundle is grepped in CI to prove the KEM registration path never reaches it.

## Repository map

| Path | Contents |
| --- | --- |
| `contracts/src/Coldread.sol` | The contract: jobs, applications, scoring, shortlist, release, acks |
| `contracts/src/PqcLib.sol` | Fail-closed wrappers around the two precompiles |
| `contracts/test/` | Unit, fuzz and invariant suites, fixtures, digest vectors |
| `contracts/test-real/` | Real ML-DSA-87 suites over FFI |
| `contracts/test-live/` | Precompile conformance against Diana |
| `contracts/deployments/` | Deployment record, ABI, superseded address |
| `app/src/lib/` | Key derivation, sealing, identity, digests, leak check, ledger |
| `app/src/pages/` | Jobs, apply, employer, panel reviewer, release, proof, judges, status |
| `api/src/`, `api/api/` | Relayer, funder, proxies, indexer, panel signature store |
| `tools/` | Re-verifier, reviewer kit, indexer, independence check, secret scan |
| `docs/` | Deployment notes, coverage, mutation record, precompile conformance |
| `ops/` | Operator parameters and the LAB account list |

## Credits

Coldread is built on the QoreChain post-quantum stack: the `pqcVerify` and `pqcKeyStatus` precompiles, the PQ key registry with proof of possession, the hybrid EVM window, and the SDK packages `@qorechain/pqc`, `@qorechain/qoreseal` and `@qorechain/sdk`. The precompile behaviour was checked against the QoreChain precompile documentation and against the live chain, not against assumptions.

Standards: ML-DSA-87 as specified in [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final), ML-KEM as specified in [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final), HKDF in RFC 5869, AES-GCM in NIST SP 800-38D, BIP-39 for recovery phrases.

The problem statement rests on Bertrand, Marianne, and Sendhil Mullainathan. 2004. "Are Emily and Greg More Employable Than Lakisha and Jamal? A Field Experiment on Labor Market Discrimination." *American Economic Review* 94 (4): 991–1013. DOI [10.1257/0002828042002561](https://doi.org/10.1257/0002828042002561).

Tooling: Foundry and `forge`, viem, `@cosmjs/stargate`, React, Vite, Tailwind, TanStack Query, zod, `@scure/bip39`. Hosting: Render for the API, Vercel for the app. The Diana testnet, its faucet and its explorer are run by QoreChain.

AI tool use. The contract, the app, the API and this document were built with AI coding agents working under the owner's direction. On-chain figures were read from the chain. Application keys are generated in the browser or in the CLI kit and never leave the machine that holds them. Where AI was used, and what was checked by other means, is written out in `AI_USAGE.md`.

## Licence

MIT. See `LICENSE`.

Testnet only. QOR on Diana has no monetary value, and nothing here touches mainnet.
