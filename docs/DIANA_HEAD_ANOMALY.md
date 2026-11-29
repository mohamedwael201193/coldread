# Diana head anomaly — the Round 3 value 10,973,698 was a bad read, not a rollback

Date: 2026-11-29 (investigation ~15:09–15:15 UTC, i.e. ~17:09–17:15 EET).
Status: **resolved by evidence** — cause (a) below. No testnet reset/rollback,
no endpoint change.

## The anomaly (parent Round 6 re-test, 2026-11-29 12:19–12:25 EET)

The live Diana head on the site (~10,964,025) sat ~9,673 blocks BELOW the
Round 3 frozen value 10,973,698. Today's values were internally monotonic,
which suggested either a testnet reset/rollback or a different endpoint
since Round 3 — or that the Round 3 value itself was wrong.

## Endpoint (unchanged)

The site reads one endpoint, the Diana EVM RPC, from `app/src/lib/config.ts`:

- `EVM_RPC = env.VITE_EVM_RPC || 'https://evm-testnet.qore.host'`
- `chainId` 9800, `COSMOS_CHAIN_ID` `qorechain-diana`.

`git log -S 'evm-testnet.qore.host' -- app/src/lib/config.ts` shows the
endpoint has been `https://evm-testnet.qore.host` since the first commit
that introduced it. The relayer API fallback (`https://coldread-api.vercel.app`
`/api/health`, `lastBlock`) agrees with the RPC within seconds (see below).
**Cause (c), a different endpoint, is ruled out.**

## Live reads (all `eth_blockNumber` POSTs to the endpoint above, curl)

| When (UTC) | Head | Source |
|---|---|---|
| 2026-11-28 23:35:54 | **10,973,698 claimed** (no hex on file) | `snapshot.json` at commit `9c8fda0` |
| 2026-11-29 05:33:05 | 10,952,050 | snapshot refresh, commit `e5344b0` (curl) |
| 2026-11-29 ~06–07 | 10,956,687 (`0xa72f8f`) | J2 Round 3 curl (§0.2) |
| 2026-11-29 ~07–08 | 10,957,606 | J2 Round 4 curl (§0.2) |
| 2026-11-29 ~09–10 | 10,959,744 | J2 Round 5 curl |
| 2026-11-29 08:11:05 | 10,958,538 | snapshot refresh, commit `f3d7da2` (curl) |
| 2026-11-29 ~10:19–10:25 | 10,963,801 → 10,963,925 → 10,964,025 | parent Round 6 re-test (cloud browser, live site) |
| 2026-11-29 15:09:39 | 10,975,661 (`0xa779ad`) | curl, this investigation |
| 2026-11-29 15:09:51 | 10,975,670 (`0xa779b6`) | curl, +9 in 12 s |
| 2026-11-29 15:10:03 | 10,975,678 (`0xa779be`) | curl, +8 in 12 s |
| 2026-11-29 ~15:10 | 10,975,688 (`lastBlock`) | `GET https://coldread-api.vercel.app/api/health` (`rpcOk: true`) |

Chain rate: ~0.7–0.75 blocks/s (9 and 8 blocks per 12 s in the reads
above; consistent with the ~1 block/s seen across the day). `eth_chainId`
returns `0x2648` = 9800, as configured.

## Why the Round 3 value was wrong — the arithmetic

Every live read except the 23:35 claim is monotonic and fits one chain
advancing ~0.7 blocks/s. The 23:35 claim does not fit:

- The claim (10,973,698) is **21,648 blocks above** the 05:33 read
  (10,952,050) taken only 5 h 58 m later. A monotonic chain advancing
  ~0.7/s can only move ~15–16k blocks in that window — and it moved
  forward, so the 23:35 head must have been *below* 10,952,050, not
  21,648 above it. The claim would require the chain to run ~21,648
  blocks backwards and then forwards again, with no other read showing
  any dip.
- The claim disagrees with its own cited curl hex, `0xa6e402`
  (= **10,937,346**, verified by direct conversion). That hex *does* fit
  the trajectory: back-extrapolating the 05:33 read at ~0.7/s over
  5 h 58 m gives a 23:35 head of ~10,936,000, within ~1,400 blocks of
  10,937,346 (rate uncertainty). The decimal written into `snapshot.json`
  (10,973,698, hex `0xa77202`) is ~36,352 above the hex that was actually
  read. This is the same hex-to-decimal error family already documented
  in `app/src/lib/liveBlock.ts` (0xa71b3b is 10,951,483, not 10,985,275).
- The chain first genuinely reached 10,973,698 only on 2026-11-29 in the
  early afternoon: from 10,964,025 at ~10:22 UTC, +9,673 blocks at
  ~0.7/s is ~3 h 50 m, i.e. ~14:12 UTC — and the 15:09 read
  (10,975,661) is past it, as expected with no rollback.

## Conclusion

**(a) The Round 3 snapshot was itself a bad read.** The value 10,973,698
recorded at 2026-11-28 23:35:54Z was never the live head at that time;
the hex actually read then (`0xa6e402` = 10,937,346) fits the chain's
trajectory, and the decimal in `snapshot.json` was mis-transcribed /
mis-converted. **(b) No testnet reset/rollback:** all live reads from
05:33 UTC to 15:10 UTC are monotonic with no dip, and the API's
`lastBlock` agrees with the RPC. **(c) No endpoint change:** the RPC URL
is unchanged since its first commit.

## What would have settled it sooner / residual notes

- The 23:35 curl output itself (hex + timestamp) was never filed — only
  the decimal in `snapshot.json` and the hex in the `liveBlock.ts`
  header comment. Keep the raw hex next to any future snapshot refresh.
- J2 Round 3's filed decimal for `0xa72f8f` (10,956,689) is 2 above the
  true conversion (10,956,687) — immaterial, same chain position.
- Nothing in the app needs to change for this finding: the snapshot
  anchor has already been refreshed twice since (10,952,050 at 05:33
  UTC, 10,958,538 at 08:11 UTC), and `displayBlock`'s clamp can no
  longer hide the live value behind an above-head snapshot.
