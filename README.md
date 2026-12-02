<p align="center">
  <img src="docs/media/cover.png" alt="Coldread: judge the work, not the name. Job 19, a QoreX panel signed a 2-of-3 shortlist on chain, then one name opened" width="100%">
</p>

<h1 align="center">Coldread</h1>

<p align="center"><b>Judge the work, not the name.</b><br>Blind hiring on QoreChain: the name stays sealed until a post-quantum signed shortlist is on chain.</p>

<div align="center">

[![Live app](https://img.shields.io/badge/live%20app-coldread--app--sepia.vercel.app-8A2418)](https://coldread-app-sepia.vercel.app)
[![CI](https://github.com/mohamedwael201193/coldread/actions/workflows/ci.yml/badge.svg)](https://github.com/mohamedwael201193/coldread/actions/workflows/ci.yml)
[![Hostile calls on the live contract, hourly](https://github.com/mohamedwael201193/coldread/actions/workflows/hostile-campaign.yml/badge.svg)](https://github.com/mohamedwael201193/coldread/actions/workflows/hostile-campaign.yml)
[![Chain: Diana testnet 9800](https://img.shields.io/badge/chain-Diana%20testnet%209800-1E7A4C)](https://explore.qore.network/address/0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133?network=testnet)
[![Track: Encrypted Apps](https://img.shields.io/badge/track-Encrypted%20Apps-1B1815)](https://build.qorechain.io)
[![QCAI: 78/100](https://img.shields.io/badge/QCAI-78%2F100%20MEDIUM-a16207)](https://dashboard.qorechain.io/audits/QCAIA-1796177899325-808EA7B0)
[![Foundry: 227 tests](https://img.shields.io/badge/foundry-227%20tests%20pass-4b5563)](#contract-test-layers)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)
[![Built on QoreChain](https://build.qorechain.io/badge/coldread.svg)](https://build.qorechain.io/p/coldread)

</div>

<p align="center">
  <a href="https://coldread-app-sepia.vercel.app"><b>Live app</b></a> ·
  <a href="https://coldread-app-sepia.vercel.app/apply/20">Try it (job #20)</a> ·
  <a href="https://coldread-app-sepia.vercel.app/proof/19">Proof of job #19</a> ·
  <a href="https://coldread-app-sepia.vercel.app/judges">Judges page</a> ·
  <a href="docs/media/coldread-demo-film.mp4">Film (2:57)</a> ·
  <a href="https://build.qorechain.io/p/coldread">Submission page</a> ·
  <a href="https://explore.qore.network/address/0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133?network=testnet">Explorer (switch to Testnet)</a> ·
  <a href="#proofs-and-evidence">Proofs</a>
</p>

**Blind hiring on QoreChain.** A candidate's name exists only inside one ciphertext, and that ciphertext opens only after a post-quantum signed shortlist is committed on chain.

| What | Where |
| --- | --- |
| App | https://coldread-app-sepia.vercel.app |
| Try it, no wallet needed | [Apply to job #20](https://coldread-app-sepia.vercel.app/apply/20), open until 15 Dec 2026 22:31 UTC |
| A full round on chain | [Proof of job #19](https://coldread-app-sepia.vercel.app/proof/19): posted, reviewed, shortlisted and opened from QoreX wallets. Press **Check job #19 in this tab** to re-verify it in your browser |
| For judges | https://coldread-app-sepia.vercel.app/judges |
| Who took part so far | Every completed round (jobs #19, #21 and #25) was run by Coldread-operated test accounts: they show the chain checks working, not outside use. Job #23 was posted from an employer key made outside our account list, but we funded it with 1 QOR, so we do not count it as independent ([post tx `0x8bb546ac…`](https://coldread-app-sepia.vercel.app/check/0x8bb546ac5294b2ae76415b21b139cb149cb505a3e61e786f52ba5ff8de453d14)). Who held each role, per job: [`evidence/independence-<job>.json`](evidence/) |
| API (health re-checks the deployed code hash on every call) | https://coldread-api.onrender.com/api/health |
| Contract | [`0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133`](https://explore.qore.network/address/0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133?network=testnet) · deploy [`0x92980a9f…65f42d30`](https://coldread-app-sepia.vercel.app/check/0x92980a9fb85fe867ba3dc303acb90be8c1ee00e73b1d6960528cea0165f42d30) · block 10,993,242 |
| Cover image, 16:9 | [`docs/media/cover.png`](docs/media/cover.png), 1920 by 1080 · share card `app/public/og.png`, 1200 by 630 |
| Film | [`docs/media/coldread-demo-film.mp4`](docs/media/coldread-demo-film.mp4), 2:57, with [subtitles](docs/media/coldread-demo-film.srt). Recorded on the live site: a full round on job #25, posted, applied, scored, shortlisted, released and opened, then re-checked 9 of 9 on [/proof/25](https://coldread-app-sepia.vercel.app/proof/25) |

Every `0x` link goes to the app's own check page, which reads that transaction straight from the chain RPC (chain 9800). QoreChain's Dashboard explorer also renders them at https://dashboard.qorechain.io/explorer/tx/<0x hash> once its header is switched to Testnet.

The deployed runtime is 17,282 bytes with keccak `0x50f58cf500e4bbb80c9b1d6a93c7e180a8d5aafc1d3527fa560af4afdd42895a`. The API reads that code back on every health call and reports `codeMatch: true`.

## Contents

- **[Live right now](#live-right-now)**
- **[Verify in 2 minutes](#verify-in-2-minutes)**
- **[A full round from QoreX wallets: job #19](#a-full-round-from-qorex-wallets-job-19)**
- **[Use it with QoreX](#use-it-with-qorex)**
- **[Screens](#screens)**
- **[The problem](#the-problem)**
- **[Architecture](#architecture)**: [One job, end to end](#one-job-end-to-end)
- **[What it does](#what-it-does)**
- **[How a job runs](#how-a-job-runs)**
- **[Where the name lives](#where-the-name-lives)**
- **[Threat model and failure cases](#threat-model-and-failure-cases)**: [What protects each secret at rest](#what-protects-each-secret-at-rest) · [The KEM combiner](#the-kem-combiner) · [Where plaintext exists](#where-plaintext-exists) · [Failure cases](#failure-cases) · [What binds content, authorship and order](#what-binds-content-authorship-and-order) · [Assumptions](#assumptions) · [A page never sets the wallet's ML-KEM key](#a-page-never-sets-the-wallets-ml-kem-key) · [Measured sizes](#measured-sizes)
- **[Built on QoreChain](#built-on-qorechain)**
- **[What the contract guarantees](#what-the-contract-guarantees)**
- **[Evidence](#evidence)**: [Proof index](#proof-index) · [On chain](#on-chain) · [Build and deployment](#build-and-deployment) · [Contract test layers](#contract-test-layers) · [Live precompile conformance](#live-precompile-conformance) · [1,000 hostile calls on the live contract](#1000-hostile-calls-on-the-live-contract) · [A key rotation cannot take over a panel seat (job 26)](#a-key-rotation-cannot-take-over-a-panel-seat-job-26) · [Function and error coverage](#function-and-error-coverage) · [App and API](#app-and-api)
- **[What we used](#what-we-used)**
- **[Run it](#run-it)**: [Re-check in the browser](#re-check-in-the-browser) · [Re-check from a terminal](#re-check-from-a-terminal)
- **[Repository map](#repository-map)**
- **[Credits](#credits)**
- **[Licence](#licence)**

## Live right now

Read from Diana by [`tools/live-stats.mjs`](tools/live-stats.mjs) at block 11,148,895 (2 Dec 2026, 13:27 UTC). The app's landing page and [/judges](https://coldread-app-sepia.vercel.app/judges) show the same counts, read from the chain in your tab on every visit.

| On chain now | Count | What it means |
| --- | ---: | --- |
| Jobs posted | 25 | each signed by its employer with ML-DSA-87 and checked by the `pqcVerify` precompile (0x0A01) |
| Applications sealed | 31 | 166,224 bytes of ciphertext on chain; no name is stored in plaintext |
| Blind score commits | 33 | 24 revealed so far; a reveal is accepted only if it re-hashes to its signed commit |
| Shortlists committed | 8 | 16 panel ML-DSA-87 signatures, k of n, each against the key pinned at job creation |
| Names opened | 6 | each by its employer, in the browser, in a block after its shortlist |
| Names still sealed | 24 | no key was released: the chain holds ciphertext and a hash, nothing else |
| ML-DSA-87 signatures verified by the chain | 127 | every one inside a successful transaction |
| Attack transactions refused | 21 of 22 | the 22nd (a release with a wrong key) is accepted by design and flagged on chain; [replay them](https://coldread-app-sepia.vercel.app/lab) |

**Check it in 60 seconds, no wallet:**

1. Open https://coldread-app-sepia.vercel.app: the **Live on Diana now** panel counts every contract event from the chain in about 2 seconds.
2. Open [/proof/19](https://coldread-app-sepia.vercel.app/proof/19) and press **Check job #19 in this tab**: 9 of 9 checks and 11 of 11 ML-DSA-87 signatures, rebuilt from calldata, in about 4 seconds. Press **Change one digit** and it refuses.
3. Open [/lab](https://coldread-app-sepia.vercel.app/lab) and press **Replay all attacks now**: 21 of 21 stopped at the check each one aimed at.
4. Terminal (after `npm ci`): `node tools/live-stats.mjs` prints the table above for the current block.

**Why it needs post-quantum crypto:** hiring records are kept for years, and the chain is public forever. A name sealed today with classical key exchange can be copied now and opened after Q-Day. Here the name is AES-256-GCM under a key that leaves the applicant's browser only sealed with ML-KEM-1024 (QoreSeal hybrid), and only after a shortlist that the chain has checked with ML-DSA-87.

## Verify in 2 minutes

Nothing below needs a wallet, a key or an account.

1. Open [/proof/19](https://coldread-app-sepia.vercel.app/proof/19) and press **Check job #19 in this tab**. Nine checks run against Diana in your browser, including all 11 ML-DSA-87 signatures rebuilt from calldata. Then press **Change one digit and check again** and watch the signature refuse.
2. Open [/lab](https://coldread-app-sepia.vercel.app/lab) and press **Replay all attacks now**: each recorded attack is re-sent as a free `eth_call` at the block just before it landed, so it meets the check it was aimed at. A17 (accepted by design) is shown separately, and the honest transactions of the same run are replayed as controls.
3. From a terminal, read-only (Node 20.19 or newer; tested on 20.19 and 22.23. The app's own tests and build need Node 22 or newer):

```
git clone https://github.com/mohamedwael201193/coldread && cd coldread && npm ci --ignore-scripts
curl -s https://coldread-api.onrender.com/api/health          # codeMatch: true
COLDREAD_ADDRESS=0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133 COLDREAD_DEPLOY_BLOCK=10993242 node tools/reverify.mjs --job 19   # must end "0 failed"
```

On 2 Dec 2026 that printed `10 passed, 0 failed, 3 skipped` on Node 22.23 (`11 passed, 0 failed, 2 skipped` with `COLDREAD_API_URL=https://coldread-api.onrender.com` set). The three skips are check 9 (job 19 has no `evidence/independence-19.json`: its employer and panel are Coldread-operated accounts), check 10 (no multisig anchor in this mode) and check 12 (relayer status needs the API URL). Check 13 re-reads `contracts/mutations-results.json`: every mutant killed and each one still applies to the current source.

4. Every transaction link in this README opens the app's `/check/<hash>` page, which reads that transaction from the chain RPC on that visit. In the app, every transaction link also has an **explorer** link beside it to the same hash on QoreChain's own explorer (`https://explore.qore.network/tx/<hash>?network=testnet`), which this site does not run.

## A full round from QoreX wallets: job #19

One job, run end to end through this app from four QoreX wallets on the Diana testnet (an employer and three panel members) and two applicants with throwaway keys. QoreX signed every employer and panel action: its `signArbitrary` produces an ML-DSA-87 signature over `qorechain-msg-v1|qorechain-diana|0x<digest>`, the exact bytes the contract checks with `pqcVerify`, against the key QoreX registered for the account with proof of possession. The applicants are Coldread-operated test accounts; the chain checks are the same for anyone.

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

The applicant who was not shortlisted is never revealable: their key never left their browser. Re-check the whole job from chain logs: `COLDREAD_ADDRESS=0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133 COLDREAD_DEPLOY_BLOCK=10993242 node tools/reverify.mjs --job 19` (9 passed, 0 failed, 3 skipped on 2 Dec 2026; 10 passed, 0 failed, 2 skipped with `COLDREAD_API_URL` set).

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

QoreX registers the account's ML-DSA-87 key on its first send. By design it does not let a website register or replace an ML-KEM key ("managed by the wallet itself"; see [the threat model](#a-page-never-sets-the-wallets-ml-kem-key)). An employer whose wallet has no KEM key has two paths:

- **In the browser (inbox key).** The employer desk makes a separate inbox account in the tab from 24 new words (typed back to confirm, plus a downloadable seal-key file). QoreX sends it 0.25 QOR for fees in one transfer it shows you. The inbox then registers its own ML-DSA-87 key and its own ML-KEM-1024 key, each signed in the tab by the inbox account, never by the wallet. The job meta names the inbox address and its X25519 key, `employerKemHash` pins sha256 of the inbox's ML-KEM key, and QoreX signs `D_CREATE` over both, so the contract's `pqcVerify` binds the inbox to the employer. QoreX still signs every ack. Measured on 2 Dec 2026 from a Coldread-operated test wallet with no KEM key: QoreX funds the inbox (MsgSend, 0.25 QOR) [`D0E1329F…`](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/D0E1329F2EB6E055451E0ACE3BE725EE6B04F9B4D984529DD3BFACC1F28AC35F); the inbox registers its ML-DSA-87 key [`728ADE95…`](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/728ADE957F7C42C9FCE452302693270F13E0D2661F9005992B36265B5A2B02E1); the inbox registers its ML-KEM-1024 key [`C2B32DE0…`](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/C2B32DE029BF05B24357DB31DC0097A6044D3CCBAC58BE70CD60A8A88988977A); then job #22 was posted and signed in QoreX ([`0xbb24120c…`](https://coldread-app-sepia.vercel.app/check/0xbb24120c082ad4987b420a1d73854b03e154fcc3aa25e4c0e37814bdaede10d9)), and both `/proof/22` and `tools/reverify.mjs --job 22` resolve all 4 KEM pins, the employer's through the inbox address.
- **On your machine.** Register the KEM key for the wallet itself, with the recipient card and the decryption-only seal-key file, from the same recovery phrase: `node tools/qorex-kit.mjs register-kem | card | seal-file --phrase-file <file>`. The kit checks that the key it derives equals the one QoreX registered before it signs anything, and the phrase never reaches a page.

The [attack lab](https://coldread-app-sepia.vercel.app/lab) has a **Replay all attacks now** button. It re-sends every recorded attack transaction as a free `eth_call` at the block just before that attack originally landed (same sender, same calldata, nothing signed), where the check it was aimed at is still reachable. It then replays the honest transactions of the same run (one per event type, found from the contract's logs) the same way as controls. Result on 2 Dec 2026: 21 of 21 stopped by the check each was aimed at; A17 accepted, by design, because the chain cannot see inside a ciphertext; 6 of 6 controls accepted.

Every multi-step action shows its real progress: signed (the wallet answered), sent (the relayer's tx hash), on chain (the receipt's block).

## Screens

Captured from the live app on 2 Dec 2026 (Chromium, 1440 × 900).

| | |
| --- | --- |
| [![Landing page](docs/media/screens/landing.webp)](https://coldread-app-sepia.vercel.app/) **Landing**: what Coldread does, with the live counters | [![Proof of job 19](docs/media/screens/proof19.webp)](https://coldread-app-sepia.vercel.app/proof/19) **/proof/19**: every signature of job #19 re-checked in the browser |
| [![Attack lab](docs/media/screens/lab.webp)](https://coldread-app-sepia.vercel.app/lab) **/lab**: the recorded attacks and the replay button | [![Judges page](docs/media/screens/judges.webp)](https://coldread-app-sepia.vercel.app/judges) **/judges**: the reviewer path in one page |
| [![Apply to job 20](docs/media/screens/apply.webp)](https://coldread-app-sepia.vercel.app/apply/20) **Apply to job #20**: what is public and who sees what, before anything is sealed | |

## The problem

Hiring reads the name first. That single ordering decision decides what every later judgement is worth: a reviewer who knows the name is no longer scoring the work, and nobody downstream can prove otherwise.

The effect is measured, not anecdotal. Bertrand and Mullainathan sent 4,870 fictitious resumes, identical in content, to more than 1,300 job ads, changing only the name at the top. Resumes with White-sounding names drew a 9.65% callback rate. The same resumes with African-American-sounding names drew 6.45%. A 50% gap, produced by the name alone ([American Economic Review 94(4), 991–1013](https://www.aeaweb.org/articles?id=10.1257%2F0002828042002561), DOI [10.1257/0002828042002561](https://doi.org/10.1257/0002828042002561)).

Policies do not fix this, because a policy is a promise about what happened inside a room. Coldread moves the ordering into a contract that anyone can audit, and keeps the name encrypted until the shortlist is already fixed.

## Architecture

The chain stores bytes, hashes and signatures; it never sees a name. Every authorising signature is ML-DSA-87 and is verified by the contract through QoreChain's precompiles. The relayer only pays gas: the contract never uses `msg.sender` for authority. The drawn diagrams are in [What it does](#what-it-does), [How a job runs](#how-a-job-runs) and [Where the name lives](#where-the-name-lives).

```mermaid
flowchart LR
    subgraph APPL["Applicant's browser"]
        M["one random master<br/>never leaves the tab"]
        AK["ML-DSA-87 key<br/>signs the application"]
        K["K = HKDF(master, job)<br/>AES-256-GCM over the name"]
    end
    E["Employer<br/>QoreX or inbox key"]
    PN["Panel, 3 to 5 members<br/>ML-DSA-87 + ML-KEM-1024 keys"]
    RL["Coldread API<br/>relayer, drip, REST proxy"]
    subgraph DIANA["QoreChain Diana testnet"]
        C["Coldread contract<br/>no owner, no balance"]
        V["pqcVerify 0x0A01"]
        S["pqcKeyStatus 0x0A02"]
        X["x/pqc registry<br/>ML-DSA-87 and ML-KEM-1024 keys"]
    end
    M --> AK
    M --> K
    AK -->|"register key, proof of possession"| X
    E -->|"createJob: pins panel key and KEM hashes"| C
    AK -->|"skills sealed to the panel (QoreSeal)<br/>+ name ciphertext under K"| C
    PN -->|"blind score commits, k-of-n shortlist"| C
    K -.->|"release: K sealed to the employer,<br/>only after the shortlist"| C
    RL -.->|"submits signed calls, pays gas"| C
    C --> V
    C --> S
    S -.-> X
```

### One job, end to end

```mermaid
sequenceDiagram
    autonumber
    actor E as Employer
    actor A as Applicant (browser)
    participant P as Panel (k of n)
    participant C as Coldread contract
    E->>C: createJob, ML-DSA-87 signed, job document hash and panel keys pinned
    A->>C: submitApplication: skills sealed to the panel, name encrypted under K
    P->>C: commitScores, each signed, blind
    P->>C: revealScores, must reproduce each commit
    P->>C: commitShortlist with k signatures, each checked by pqcVerify
    Note over C: every name is still sealed
    A->>C: release, signed: K sealed to the employer, in a later block
    E->>E: opens the shortlisted name in the browser
    E->>C: ackRelease, signed
    Note over C: names not shortlisted are never released
```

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

Job #2 uses the public LAB sample panel; applicant skills on it are readable by anyone. Identity stays sealed under the applicant's own key. A production job uses a real panel with private keys.

The app also ships a LAB job that runs the same flow entirely in the browser with public sample keys, labelled LAB on every screen, so a reviewer can try sealing, scoring and opening without a transaction.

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

Skills take a different path. They are sealed to the panel's registered cards with QoreSeal, hybrid ML-KEM-1024 and X25519, under an AAD that names the job and the application. Sealing refuses when a recipient card does not match the KEM hash pinned in the job, so an application cannot be sealed to a key the employer swapped in later. On job #2 the recipients are the LAB sample panel, whose keys are public by design, so skills sealed to that job are readable by anyone; the identity ciphertext is unaffected, because it opens only with K.

## Threat model and failure cases

**ML-DSA-87 gives authorship, not confidentiality.** Every signature in Coldread (the employer's job, the panel's score commits and shortlist votes, the applicant's release, the acks, the recipient cards) proves who decided something. None of them hides anything, and none carries a harvest-now-decrypt-later claim. Confidentiality comes from ML-KEM-1024 and AES-256-GCM alone.

**The harvest claim applies here, by construction.** Sealed answers, identity ciphertexts and released key envelopes are calldata and event data on a public chain. They are recorded forever, by anyone who runs a node. So the question is not whether an attacker will hold the ciphertext later: they will. The question is what it takes to open it.

### What protects each secret at rest

| Secret | Where it lives | What protects it at rest | Rides on X25519 alone? |
| --- | --- | --- | --- |
| Applicant master (32 bytes, one per application) | The applicant's browser: IndexedDB, AES-256-GCM under a non-extractable WebCrypto key in the same database (`app/src/lib/store.ts`). Also the 24 recovery words the applicant writes down | The browser profile and the device. The wrap key stops anything that reads the stored bytes, not code running in that profile. The words are only as safe as where they are kept | No. It is never sent anywhere and never sealed to anyone |
| K, the identity key (32 bytes, derived from the master with HKDF-SHA256) | Nowhere until release: it is recomputed from the master. The chain holds only `kCommit = keccak256("coldread/kcommit/v1" ‖ appId ‖ K)` | For an applicant who is not shortlisted, K never exists on chain in any encrypted form, so there is no key exchange to harvest. The identity ciphertext (AES-256-GCM under K) is all that is public | No |
| The released K | On chain, inside the release envelope sealed to every panel member and the employer | QoreSeal hybrid: each recipient entry needs both the ML-KEM-1024 and the X25519 shared secret | No. Breaking X25519 alone does not open it |
| Sealed answers (skills) | On chain, sealed to the panel | QoreSeal hybrid, as above | No |
| Panel member's or employer's ML-KEM-1024 and X25519 secret keys | The seal-key file made by `tools/qorex-kit.mjs seal-file` on their own machine, written with mode 0600. The site reads it into page memory when loaded and never stores it | Only the file system of that machine. The file is not encrypted. Whoever copies it can open everything sealed to that member, past and future, until the member rotates the key and employers pin the new one | No, but a leaked file is a full compromise of that member's reading rights, whichever algorithm |
| A panel member's score sheet and salt, between commit and reveal | That member's browser, `localStorage` | Nothing beyond the browser profile. The scores are made public at reveal anyway; the salt only keeps them hidden until then | Not encrypted |
| ML-DSA-87 signing keys | QoreX for employer and panel; the applicant's browser vault for the throwaway applicant key | The wallet; the vault above | Not applicable: signing keys, not encryption |

No path in Coldread seals with X25519 alone. Every `seal()` call uses QoreSeal's `hybrid` mode (`app/src/lib/seal.ts`, `app/src/pages/Apply.tsx`, `app/src/lib/applicantOps.ts`), and QoreSeal has no X25519-only mode.

### The KEM combiner

The combiner is QoreSeal's (`@qorechain/qoreseal` 0.1.0), not ours. Per recipient, it:

1. encapsulates to the ML-KEM-1024 key, giving a shared secret and a 1,568-byte ciphertext;
2. runs X25519 with a fresh ephemeral key;
3. hashes `SHA3-256("qorechain-qoreseal-hybrid-v1" ‖ ss_ML-KEM ‖ ss_X25519 ‖ X25519 ephemeral public key ‖ recipient X25519 public key)`;
4. derives the key-encryption key with `HKDF-SHA256(ikm = that hash, salt = the envelope salt, info = "qorechain-kem-v1|qorechain-diana|<purpose>")`;
5. wraps a random 32-byte data key with AES-256-GCM, with the envelope header, the recipient hint, the ML-KEM ciphertext and the X25519 ephemeral key as additional data.

The ML-KEM ciphertext is not an input to the hash in step 3. It is bound by the AEAD in step 5, so a changed ciphertext fails to unwrap. The data key encrypts the plaintext with AES-256-GCM, under the AAD Coldread adds: `coldread/skills/v1|<jobId>|<appId>` for answers and `coldread/key/v1|<appId>` for a released key.

### Where plaintext exists

| Place | What it sees in plaintext | What it never sees |
| --- | --- | --- |
| Applicant's browser | Their own name, contact and answers, before sealing; the master and K | Anyone else's data |
| Panel member's browser | Answers, after opening them with the seal-key file, in the tab only. The name, only if that applicant is shortlisted and releases | Any name before release |
| Employer's browser | A shortlisted applicant's name, after they release | Answers, because they are sealed to the panel only. Any name the applicant did not release |
| Relayer and API | Ciphertexts, hashes and signatures, already sealed when they arrive. The funder sees the throwaway address and the requesting IP, which it keeps only as a salted hash in memory for the daily limit | Any plaintext and any key |
| Chain | Bytes, hashes, signatures and block order | Any plaintext and any key |

The panel reads the answers as people and decides. The chain holds only the commitment to what they decided. Coldread makes the order of decisions checkable; it does not make the reading fair.

### Failure cases

| What goes wrong | What happens | Shown where |
| --- | --- | --- |
| An applicant loses their browser data and their 24 words | Their name can never be released, by them or by anyone. This is the design: no one else ever holds K | `/me`, "Check my backup" |
| A panel member loses their seal-key file | It can be made again from their recovery phrase with `tools/qorex-kit.mjs seal-file`. Without the phrase, that member cannot open answers; the other members still can, and the shortlist needs only k of n | `app/src/pages/Panel.tsx` |
| A seal-key file is copied | The copier reads everything sealed to that member. The answers' confidentiality is only as strong as the weakest member's machine | This table |
| The relayer key is stolen | The thief can pay gas, not authorise. The contract never uses `msg.sender` for authority, so no shortlist, release or withdrawal can be forged. Anyone can submit a signed call from any funded address, so a relayer that goes silent stops convenience, not the protocol | Attack lab, A-rows on forged signatures |
| A panel or employer key is rotated after the job is created | Fails closed. The key hashes are pinned at creation, so the old job refuses the new key | Attack lab; invariant I9 |
| An employer swaps a recipient card | Sealing refuses: the card must match the KEM hash pinned in the job | `app/src/lib/seal.ts`, `verifyCard` |
| A shortlisted applicant releases a wrong key | Accepted by design, because the contract cannot see inside a ciphertext. Openers record `ok=false` on chain | Attack lab, A17 |
| A call fails or a deadline passes | The transaction reverts with a named error and the state does not move. A job that misses its review deadline can be marked expired, and its applications can never be revealed | Attack lab; `neverRevealable` |
| k panel members collude | They can shortlist anyone. They still cannot see any name before release, and the shortlist cap bounds how many names can ever unlock | Invariant I2 |

### What binds content, authorship and order

| Property | What provides it |
| --- | --- |
| Content | Hashes: `metaHash` for the job document, `skillsHash` and `identityHash` for each application, `shortlistHash`, `envHash`, and score commitments |
| Authorship | ML-DSA-87 signatures, verified by the contract through `pqcVerify` against keys whose possession was proven (`pqcKeyStatus`) |
| Order | Block height. A release must land in a block strictly after the commit block, and a reveal is refused unless its commit is already on chain. Timestamps set only the deadlines (apply, commit window, review, reveal), and a block producer can move those by seconds, so no ordering claim rests on them |

### Assumptions

ML-KEM-1024 rests on the Module-LWE problem; ML-DSA-87 on Module-LWE and Module-SIS. The X25519 half of the hybrid is the classical hedge: if a flaw is found in the ML-KEM implementation, opening an envelope still needs X25519 broken too. A large quantum computer breaks X25519, which is why the post-quantum half has to carry the harvest claim alone. Nothing here assumes either lattice problem is harder than the published parameter sets state.

If Module-LWE weakens, the formats can move without guessing: QoreSeal envelopes carry a version byte and algorithm and KDF ids, the chain's key registry carries an algorithm id, and every Coldread digest and AAD carries a `v1` domain string. The contract has no upgrade path, so a change means a new deployment and new jobs. Ciphertexts already on chain stay as strong as the scheme they were sealed with.

### A page never sets the wallet's ML-KEM key

QoreX does not let a website register or replace an ML-KEM key. That is a design decision, and the right one: a page that could replace your encryption key could redirect everything sealed to you. Coldread follows the same rule for the wallet. The wallet's own KEM key is registered from the owner's machine with `tools/qorex-kit.mjs register-kem`, which checks that the key it derives matches the account QoreX controls before it signs, and the recovery phrase never reaches a page.

The one KEM registration the app can make is for an inbox account the page created itself (`app/src/lib/inbox.ts`), signed by that account, and it refuses if the inbox address equals the wallet's. Where it can point employer mail is decided by the employer's QoreX signature over the job, not by the page: an inbox the employer did not sign into a job receives nothing. The trade-off: the inbox's words live in this browser's encrypted vault and in whatever backup the employer made, not in QoreX.

### Measured sizes

Read from the job #21 transactions on Diana:

| Item | Bytes |
| --- | --- |
| ML-DSA-87 signature | 4,627 |
| ML-DSA-87 public key | 2,592 |
| ML-KEM-1024 public key, and its ciphertext | 1,568 each |
| Sealed answers, 3 recipients | 5,326 and 5,404 |
| Identity ciphertext | 83 and 87 |
| Release envelope, 4 recipients (3 panel members and the employer) | 6,744 |
| `submitApplication` calldata | 10,404 and 10,468 (about 525,000 to 540,000 gas) |
| `commitShortlist` calldata, 2 signatures | 9,764 (493,333 gas) |
| `release` calldata | 11,588 (448,759 gas) |
| `createJob` calldata | 7,172 (846,155 gas) |
| Deployed runtime | 17,282 of the 24,576-byte limit |

The shortlist carries k signatures, and k is at most 5, the panel ceiling, so its calldata stays below about 25 KB. The largest call measured here used under 0.2% of Diana's 500,000,000 block gas limit. Envelope sizes are bounded by the contract (`BadSize`), so no call can grow without limit.

## Built on QoreChain

![Diagram: QoreChain integration](docs/diagrams/qorechain-stack.svg)

Coldread uses QoreChain's post-quantum layer for authorisation, not as a badge on the front page. The chain verifies the signatures; the application never does.

| QoreChain primitive | How Coldread uses it | One proof on Diana |
| --- | --- | --- |
| `pqcVerify(bytes,bytes,bytes)` at `0x…0a01` | Every signature check in the contract goes through this precompile: create, apply, withdraw, score commit, shortlist, release, ack | 2-of-3 shortlist, job #19: [`0x1ea11372…`](https://coldread-app-sepia.vercel.app/check/0x1ea11372da5df2e9435ce105cf13ebe448fda04f63e400a804b5f5245f9e39f6) |
| `pqcKeyStatus(address)` at `0x…0a02` | Reads the registered key, its algorithm id and its proof-of-possession flag, and compares the key hash to the one pinned at job creation | Rotated-in key refused, job 26: [`0xdc1c4c78…`](https://coldread-app-sepia.vercel.app/check/0xdc1c4c7850b757532004c5b54399645129c9e22ffc3b1ef0bb4d3e0a3a575eca) |
| `MsgRotatePQCKey` | Exercised against the contract on job 26: after a panel member rotates its key on chain, neither the new key nor the retired one can sign for that seat, because the job pinned the key hash at creation ([below](#a-key-rotation-cannot-take-over-a-panel-seat-job-26)) | Rotation A → B: [`195E27ED…` (REST)](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/195E27EDA22530147B452FB78F98A30586DF81B5564A85E4175BFF4EB7EDE185) |
| ML-DSA-87, FIPS 204, algorithm id 1 | The only authorisation primitive. 2,592-byte public keys, 4,627-byte signatures, exact lengths checked before any call | [/proof/19](https://coldread-app-sepia.vercel.app/proof/19): 11 of 11 signatures re-checked in the browser |
| `MsgRegisterPQCKeyV2` | The one native message the browser is allowed to sign: the applicant registers a fresh key with proof of possession. Any other native message type is refused before signing | Deployer key with proof of possession: [`05F14759…` (REST)](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/05F147594B793FB725633EBDB3C606BC056EFF9A4DE324BB82D7BAA1D10C324F) |
| `MsgOpenEVMWindow` | A hybrid-signed Cosmos transaction opens the EVM lane with scoped limits: 17,000 blocks, 200 transactions, max value 55,875,000 uQOR, opened at height 10,981,862, with no target restriction (`allowed_targets` empty) because it deployed the contract, and a contract creation has no target address. That window expired at block 10,998,862, and the later builder and lab windows have expired too (checked at block 11,119,113 via `/qorechain/pqc/v1/evm_window/<address>`: `live: false`). The only live window is the relayer's, pinned to the Coldread address (`allowed_targets: [0x8691…c133]`), with a capped value. The API reads the window's remaining blocks and transactions before it relays | Window opened: [`6F81C378…` (REST)](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/6F81C378FD429F0C85AFE2ECB30E2A2641D3361A1125A6A5D245CC939147C981) |
| Bank `MsgSend` | Funds the deployer with 30 QOR and drips 0.1 QOR to applicant addresses that pass a proof of work | Deployer funded: [`0932662B…` (REST)](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/0932662B34E04D802A1F1E2A18C30EEF39D0DBA1B5110221BD03AC7FD3A6233B) |
| Comet RPC and Cosmos REST | Key lookups, panel signature storage and account reads. Both hosts send no CORS headers, so the API proxies an allowlisted subset | [`/api/health`](https://coldread-api.onrender.com/api/health) |
| QoreSeal (`@qorechain/qoreseal`) | Hybrid ML-KEM-1024 and X25519 sealing and opening, plus recipient card verification, in the browser | Inbox ML-KEM-1024 key registered: [`C2B32DE0…` (REST)](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/C2B32DE029BF05B24357DB31DC0097A6044D3CCBAC58BE70CD60A8A88988977A) |
| `@qorechain/pqc` | ML-DSA-87 key generation, signing and verification in the browser and in the reviewer kit | [`app/package.json`](app/package.json) |
| `@qorechain/sdk` | Unified account derivation, hybrid signing for the funder account, EVM window reads | [`app/package.json`](app/package.json) |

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

**Audit:** two AI contract audits of the deployed contract (Stage 1: 82/100 on 30 Nov; Stage 2: 78/100 on 2 Dec, [dashboard report](https://dashboard.qorechain.io/audits/QCAIA-1796177899325-808EA7B0)), both MEDIUM with no critical issue; the PDFs are in [`docs/audit/`](docs/audit/). Read the triage in [`docs/AUDIT.md`](docs/AUDIT.md) next to them: both runs used the Ethereum setting and list one High (a false positive, because authority is an ML-DSA-87 signature and not `msg.sender`), and every finding is mapped there to the code and tests as a false positive, real but harmless, or handled. Stage 2 raised the withdrawal timing window; four new tests show that no shortlist or release breaks, and one narrow real effect (a withdrawal can push the applicant count under the minimum before k reveals) is documented there with its mitigation. The contract was not changed.

## Evidence

Everything below is on Diana, or in this repository, and every on-chain row links to the transaction.

### Proof index

Each claim made at the top of this README, and where to check it.

| Claim | Proof |
| --- | --- |
| Contract live on Diana at `0x86910dcb…d99c133` | Deploy [`0x92980a9f…`](https://coldread-app-sepia.vercel.app/check/0x92980a9fb85fe867ba3dc303acb90be8c1ee00e73b1d6960528cea0165f42d30), block 10,993,242; `node contracts/script/deploy.mjs --check` compares runtime bytecode |
| A full round signed from QoreX wallets (job #19) | [Job #19 table](#a-full-round-from-qorex-wallets-job-19); [/proof/19](https://coldread-app-sepia.vercel.app/proof/19); `node tools/reverify.mjs --job 19` |
| 227 contract tests pass | [`contracts/test`](contracts/test), [`ci.yml`](.github/workflows/ci.yml); re-run 2 Dec 2026: 227 passed, 0 failed, 17 suites |
| 28 of 28 mutants killed, accept-all caught | [`contracts/mutations-results.json`](contracts/mutations-results.json), [`mutation.yml`](.github/workflows/mutation.yml) |
| 1,000 hostile calls, 724 hostile, 0 accepted | [`evidence/campaign/2026-12-02.json`](evidence/campaign/2026-12-02.json), [`hostile-campaign.yml`](.github/workflows/hostile-campaign.yml) |
| 21 of 22 lab attacks refused, the 22nd flagged on chain | [`evidence/lab.json`](evidence/lab.json); [/lab](https://coldread-app-sepia.vercel.app/lab) replays them |
| A rotated key cannot take a pinned panel seat | [`evidence/rotation-pin.json`](evidence/rotation-pin.json); rotation [`195E27ED…`](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/195E27EDA22530147B452FB78F98A30586DF81B5564A85E4175BFF4EB7EDE185); refusal [`0xdc1c4c78…`](https://coldread-app-sepia.vercel.app/check/0xdc1c4c7850b757532004c5b54399645129c9e22ffc3b1ef0bb4d3e0a3a575eca) |
| Live `pqcVerify` and `pqcKeyStatus` behave as the contract expects | [`docs/PRECOMPILE_CONFORMANCE.md`](docs/PRECOMPILE_CONFORMANCE.md) |
| Every public function and custom error has a test | `node contracts/script/coverage-map.mjs`: 90 items, 0 gaps |
| Inbox ML-KEM-1024 key on chain | [`C2B32DE0…`](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/C2B32DE029BF05B24357DB31DC0097A6044D3CCBAC58BE70CD60A8A88988977A) (`MsgRegisterKEMKey`) |
| Sealed envelopes as stored | [`evidence/ciphertexts`](evidence/ciphertexts) |

### On chain

| Item | Transaction | Block |
| --- | --- | --- |
| Deployer funded, 30 QOR | `0932662B…233B` ([chain record](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/0932662B34E04D802A1F1E2A18C30EEF39D0DBA1B5110221BD03AC7FD3A6233B)) | 10,981,854 |
| Deployer PQ key registered, proof of possession | `05F14759…324F` ([chain record](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/05F147594B793FB725633EBDB3C606BC056EFF9A4DE324BB82D7BAA1D10C324F)) | 10,981,859 |
| EVM window opened, hybrid signature | `6F81C378…C981` ([chain record](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/6F81C378FD429F0C85AFE2ECB30E2A2641D3361A1125A6A5D245CC939147C981)) | 10,981,862 |
| Contract deployed | [`0x92980a9f…65f42d30`](https://coldread-app-sepia.vercel.app/check/0x92980a9fb85fe867ba3dc303acb90be8c1ee00e73b1d6960528cea0165f42d30) | 10,993,242 |
| Job #1 created, LAB sample, 2 of 3 panel | [`0xacc305b8…73aaa357`](https://coldread-app-sepia.vercel.app/check/0xacc305b8c926b884cf3931c8237227fbc158ba83c9f17fb569b74d2e73aaa357) | 10,993,253 |
| Job #2 created, open to applications | [`0x0f01f5dd…03748706`](https://coldread-app-sepia.vercel.app/check/0x0f01f5ddd6b9a3d59c55f7ead160fe20717b0e53179cbdeeac9583eb03748706) | 10,993,677 |

The three Cosmos-form hashes at the top of that table (`0932662B…`, `05F14759…`, `6F81C378…`) link to the raw chain record on the Diana REST endpoint rather than an explorer page: neither QoreChain explorer carries the network in the URL, so a /tx/<hash> link opens on Mainnet and answers "Transaction Not Found" until the visitor switches the header to Testnet. The choice is a cookie in that browser (`qore-network`), not a link parameter: checked on 30 Nov 2026, `?network=`, `?net=` and `?chain=` change nothing, `/testnet/tx/<hash>` is a 404, and no testnet explorer subdomain resolves. To read one: open https://explore.qore.network, click **Testnet** once in the header, and paste the hash. The `0x` EVM hashes open on the app's check page, which reads the transaction from the chain RPC. They also render on QoreChain's own Dashboard explorer at https://dashboard.qorechain.io/explorer/tx/<0x hash> once its header is on Testnet, verified on the deploy transaction below (block 10,993,242). The standalone explorer cannot render a `0x` hash at all: it answers "Transaction not found: encoding/hex: invalid byte: U+0078 'x'".

Job #2 is open now: threshold 2 of 3, shortlist cap 3, minimum 6 applicants, application cap 200, apply until 11 Dec 2026 22:29 UTC, review until 13 Dec 2026 22:29 UTC. It uses the same LAB sample panel as job #1, whose keys are public, so skills applied to it are readable by anyone; identity stays sealed under the applicant's own key. It was created through the same signed path any employer uses, with the job document hash committed at creation.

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
| Unit, mock precompiles | `forge test` (2026-12-02) prints `Ran 17 test suites: 227 tests passed, 0 failed, 0 skipped (227 total tests)`; the 9 fuzz and 2 invariant tests sit inside that run | Every function and every custom error, per action |
| Fuzz | 8 tests | Shortlist subsets, signer sets, reveal orderings, timestamps, deadlines, envelope sizes |
| Invariants | I1 to I13, 64 runs at depth 30 by default and 256 runs at depth 50 under the `ci` profile | The properties listed above, after every handler call |
| Real crypto | 15 lifecycle tests and 2 fuzz tests, real ML-DSA-87 through FFI | Genuine keys and signatures, including 12 contract-level rejection cases |
| Live precompiles | 5 of 5 on Diana | Real `eth_call` against `0x…0a01` and `0x…0a02` |
| Mutation testing | 28 of 28 mutants killed (two break the rotation key pin), plus an accept-all mutant | Every deliberate defect is caught by a named test |

Re-run for this README on 2 Dec 2026: `forge test` in `contracts/` gave 227 passed, 0 failed across 17 suites. Evidence files: mutation [`contracts/mutations-results.json`](contracts/mutations-results.json) (28 of 28 killed, plus the accept-all mutant), hostile replays [`evidence/campaign/2026-12-02.json`](evidence/campaign/2026-12-02.json).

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

### 1,000 hostile calls on the live contract

`node tools/hostile-campaign.mjs` takes the contract's own accepted calls that carry ML-DSA-87 signatures (100 of them on 2 Dec 2026: job posts, applications, score commits, k-of-n shortlists, releases and acks) and replays each with one hostile change, as a free `eth_call` at the block just before the original landed, so the hostile change is the only difference from a call the chain accepted. Changes: one bit flipped in a signature, a 65-byte classical signature, a signature one byte short, random bytes of the right length, a valid signature lifted from another accepted call, and the recorded call replayed today.

| Run (2 Dec 2026, seed 20261202) | Result |
| --- | --- |
| Calls | 1,000 |
| Hostile | 724, **0 accepted**; every signature change refused with `BadSignature`; replays refused by state (`SigExpired`, `NotOpen`, `NotInReview`, `CommitWindowClosed`) |
| Controls | 276, all accepted: the recorded call unchanged, and the same call sent by a random stranger |

The controls matter: they show the real `pqcVerify` precompile is doing the checking, and that who sends the transaction does not matter, only the post-quantum signature. Evidence: `evidence/campaign/2026-12-02.json`. Reproduce: `cd tools && node hostile-campaign.mjs --n 1000 --seed 20261202`. GitHub Actions runs 200 more with a fresh seed every hour (`hostile-campaign.yml`, keyless).

### A key rotation cannot take over a panel seat (job 26)

QoreChain lets an account replace its ML-DSA-87 key with `MsgRotatePQCKey`, signed by the old and the new key, so whoever holds a panel member's key can do it, including someone who stole it. A job does not follow the rotation: `createJob` pins keccak256 of every panel key, and each panel signature must match both the chain's registry (`pqcKeyStatus`) and that pin. Recorded on the live contract with fresh builder-run test accounts (2 Dec 2026):

| Step | What happened | Diana height | Result | Transaction |
|---|---|---|---|---|
| E1 | The employer creates job 26: panel of 3, threshold 2, no applications. The contract pins all four ML-DSA-87 key hashes | 11,152,259 | success | [`0xe1e5603f…`](https://coldread-app-sepia.vercel.app/check/0xe1e5603fd9317da2ce65a33bd0648d0e746da9693fc9cb34facb6bd5631610cf) |
| N7 | Panel member 1 rotates its x/pqc key A → B (`MsgRotatePQCKey`, both keys sign, hybrid tx signed with A) | 11,152,273 | code 0; `pqcKeyStatus` now returns B | [`195E27ED…`](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/195E27EDA22530147B452FB78F98A30586DF81B5564A85E4175BFF4EB7EDE185) |
| E2 | Control: panel member 2 commits its scores with its own key | 11,152,366 | success | [`0xd35a8824…`](https://coldread-app-sepia.vercel.app/check/0xd35a882466290171fea5fd1042ea2f683df6c65cf625628cfd55a7571e8fd374) |
| E3 | Panel member 1 commits, signed with the **new** key B | 11,152,367 | **reverted, `BadSignature`** (`pqcVerify` accepts the signature under B; the seat is pinned to A) | [`0xdc1c4c78…`](https://coldread-app-sepia.vercel.app/check/0xdc1c4c7850b757532004c5b54399645129c9e22ffc3b1ef0bb4d3e0a3a575eca) |
| E4 | Panel member 1 commits, signed with the **retired** key A | 11,152,368 | **reverted, `BadSignature`** (`pqcVerify` accepts it under A; the registry no longer holds A) | [`0x7133b080…`](https://coldread-app-sepia.vercel.app/check/0x7133b0803c71e9913066f2f0b576b3a5b94b3e0735ddc6733664257b0a7adfa5) |

Member 1's score slot is still empty after both attempts; member 2's commit is on chain. Job 26 takes no applications and its KEM pins are placeholders (nothing is ever sealed to them); `tools/reverify.mjs` says so for job 26 and fails if it ever gets an application, and it checks that member 1's pin is still key A while the registry holds key B. Script: [`tools/rotation-pin.mjs`](tools/rotation-pin.mjs) (predicts every EVM step with `eth_call` before sending it). Record: [`evidence/rotation-pin.json`](evidence/rotation-pin.json).

A closed seat does not stall a job while the other members still reach the threshold: the contract requires `k > n/2`, so in a panel of 3 the two remaining members commit, reveal once the commit window ends, and sign the shortlist (`testJobCompletesWithoutTheRotatedSeat` in [`contracts/test/Coldread.rotation.t.sol`](contracts/test/Coldread.rotation.t.sol)). If too many seats are closed, the job expires at `reviewDeadline` and no name is released ([`contracts/KNOWN_ISSUES.md`](contracts/KNOWN_ISSUES.md)). The same pin covers acknowledgements after a release: an employer or panel member who rotates its key can no longer acknowledge, while the other signers still can (`testEmployerAckRefusedAfterEmployerRotation`, `testPanelRotationAfterReleaseBlocksOnlyThatAck`).

The same behaviour is pinned in `contracts/test/Coldread.rotation.t.sol` against the mock precompiles: the retired key and the rotated-in key are both refused with `BadSignature(member)`, the other seats keep working, rotating back to the pinned key restores the seat, and a fuzz test (1,000 runs) puts a random key in the registry and checks the seat stays closed.

### Function and error coverage

`forge coverage` cannot compile this contract: it forces the optimizer and `via_ir` off, and this contract needs `via_ir` to compile at all. Rather than split the contract and change the deployed bytecode, coverage is mapped instead of measured as a percentage. `node contracts/script/coverage-map.mjs` parses the sources and checks that every public and external function and every custom error is referenced by a test.

```
checked 90 items, 0 gap(s)
```

That run is from the current tree: 34 functions (27 public or external) and 51 custom errors in `Coldread.sol`, 7 functions (6 checked) and 6 errors in `PqcLib.sol`: 27 + 51 + 6 + 6 = 90, re-run on 2 Dec 2026.

### App and API

The app has 25 unit test files in `app/test` (plus one end-to-end file) covering key derivation, sealing, identity encryption, digests, leak checking, native transaction allowlisting, routing and the API contract. The API has 11 test files covering the proxy allowlists, proof of work, rate limits, transaction allowlisting, digests and the Node request adapter. CI runs the API typecheck and tests, the shared digest and ABI parity check, a secret scan, a check that KEM registration exists only in the reviewer kit, and a check that no commit message carries tool attribution.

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
node script/mutation-check.mjs              # 28 mutants plus accept-all, each must be killed
node script/deploy.mjs --check              # on-chain runtime vs local build
cd ..

# app and API (the app's unit tests need Node 22 or newer: on Node 20.19 three files fail with ERR_REQUIRE_CYCLE_MODULE)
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
COLDREAD_ADDRESS=0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133 COLDREAD_DEPLOY_BLOCK=10993242 node tools/reverify.mjs --job 19
```

The verifier checks the deployment, recorded receipts, event replay, ciphertext integrity, signature and key pins, the shortlist rule, KEM pins, the never-revealed set, the multisig anchor, the claims table and the relayer status. It prints one `PASS`, `FAIL` or `SKIP` line per check and exits non-zero on any failure.

In network mode it first brings the committed `evidence/ledger.json` up to the chain head: it runs `tools/indexer.mjs` from the ledger's last block onward into a temporary copy, and prints `INFO ledger: committed snapshot to block A, caught up from chain logs to block B`. So applications made after the last commit are checked too. `--offline evidence/ledger.json` uses the committed file as is (that is what CI runs).

Check 9 is per job. It reads `evidence/independence-<job>.json`, written by `node tools/independence.mjs --job <id>`, and prints SKIP when that job has no file. Job 20 and job 22 say that the employer and all three panel seats are Coldread-operated accounts. Job 23 says the employer is not a listed project account but was funded by one (`fundedByTeam: true`, `independentFunding: false`: a key generated outside our app's account list, driven by an independent judge, funded 1 QOR by the project's main test wallet qor1326uun…) and the three panel seats are listed Coldread accounts. The file is a set of signals, not proof that each seat is a different person.

The ledger carries the transactions themselves: 17 recorded rows, job 2's three applications, job 4's applications, score commits, score reveals, shortlist, acks and release, and job 5's create transaction, each with its hash, result status and target. Check 2 re-reads every receipt from the chain, so a recorded row that no longer matches the chain fails instead of being skipped.

On the two LAB smoke jobs (1 and 2) the panel and employer KEM pins are LAB labels (`keccak256("coldread-kem/<role>")`), not registered keys, so check 7 reports them as LAB label pins and does not count them as verified. Real KEM-key pinning is exercised only on a production job with a private panel.

Panel members and employers run their own keys from the command line:

```
node tools/reviewer-kit.mjs init --out reviewer.json
node tools/reviewer-kit.mjs register-pq --secret reviewer.json
node tools/reviewer-kit.mjs register-kem --secret reviewer.json
node tools/reviewer-kit.mjs card --secret reviewer.json
```

KEM registration lives in this kit, `tools/qorex-kit.mjs`, and one app module, `app/src/lib/inbox.ts`, which registers only an inbox account's own key (see above). The wallet is never asked to sign a KEM message: the page asks QoreX for exactly one native message type, a bank transfer that funds the inbox, and the allowlist the app uses to sign key registrations for its own throwaway and inbox accounts still rejects every KEM message; the inbox's KEM message is built only in that module. Source and bundle are grepped in tests and CI, and the KEM type URL may appear only in that module and its own chunk.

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

Coldread is built on the QoreChain post-quantum stack: the `pqcVerify` and `pqcKeyStatus` precompiles, the PQ key registry with proof of possession, the hybrid EVM window, and the SDK packages `@qorechain/sdk`, `@qorechain/pqc`, `@qorechain/qoreseal`, `@qorechain/qoresign` and `@qorechain/evm`. The precompile behaviour was checked against the QoreChain precompile documentation and against the live chain, not against assumptions.

Standards: ML-DSA-87 as specified in [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final), ML-KEM as specified in [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final), HKDF in RFC 5869, AES-GCM in NIST SP 800-38D, BIP-39 for recovery phrases.

The problem statement rests on Bertrand, Marianne, and Sendhil Mullainathan. 2004. "Are Emily and Greg More Employable Than Lakisha and Jamal? A Field Experiment on Labor Market Discrimination." *American Economic Review* 94 (4): 991–1013. DOI [10.1257/0002828042002561](https://doi.org/10.1257/0002828042002561).

Tooling: Foundry and `forge`, viem, `@cosmjs/stargate`, React, Vite, Tailwind, TanStack Query, zod, `@scure/bip39`. Hosting: Render for the API, Vercel for the app. The Diana testnet, its faucet and its explorer are run by QoreChain.

AI tool use. The contract, the app, the API and this document were built with AI coding agents working under the owner's direction. On-chain figures were read from the chain. Application keys are generated in the browser or in the CLI kit and never leave the machine that holds them. Where AI was used, and what was checked by other means, is written out in `AI_USAGE.md`.

## Licence

MIT. See `LICENSE`.

Testnet only. QOR on Diana has no monetary value, and nothing here touches mainnet.
