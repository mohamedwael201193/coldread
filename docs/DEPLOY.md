# Coldread — deployment

## Live URLs

- **Frontend (canonical):** https://coldread-app-sepia.vercel.app — the Vercel
  project `coldread-app` on team `mohamedwael201193s-projects`
  (`prj_xGq7ZpAUE2DkTpdhwAR9bvhC20bU`), deployed with `vercel build --prod`
  plus `vercel deploy --prebuilt --prod`.
- **Frontend (second host):** https://coldread-app.vercel.app — the same app in
  the project of the same name on team `mo-91f6`. It carries the older bundle
  while that team is over its daily deploy limit (100 per day, "Resource is
  limited — try again in 1 day"); it is refreshed when the limit resets, and
  until then the canonical URL above is the one to use.
- **API:** https://coldread-api.vercel.app — the proxy endpoints answer, but
  on 2026-11-30 its `/api/health` reports `ok: false` with an empty `contract`
  and `deployBlock: 0`: that Vercel project has no contract address
  configured, so its health line is not evidence. The canonical API, and the
  health link in the README, are the Render service below.
- **API (Render):** https://coldread-api.onrender.com — **PAID 2026-11-29
  ~06:15 EET**: service `coldread-api` (`srv-dc5qcnec6qcc73a1ibl0`,
  Starter plan, $7/mo, never sleeps), deploy `dep-dc5qcnmc6qcc73a1icbg`
  (commit `8b3c2b1`) `live`; `/` and `/api/health` answer HTTP 200 in
  ~2–3 s. The old free service (`srv-dc5o98d6e07s73bgsfd0`) was deleted;
  the URL is unchanged. See history for the upgrade path (the Render API
  refuses free→paid plan changes, so the service was recreated).

## Vercel projects (account: user's active account, holds `pocket-drop` + `regent-app`)

| Project | Vercel project | Root directory | GitHub link | Production branch |
| --- | --- | --- | --- | --- |
| Frontend | `coldread-app` | `app` | `mohamedwael201193/coldread` | `main` |
| API | `coldread-api` | `api` | `mohamedwael201193/coldread` | `main` |

Pushes to `main` auto-deploy both projects (GitHub webhook).
Manual deploys are the exception, not the path.

### When a push builds

Both projects run `scripts/vercel-ignore.sh` as their Ignored Build Step (`ignoreCommand` in `app/vercel.json` and
`api/vercel.json`). A push builds only if something the deployed output is made from changed since the last deployed
commit: the project's sources and configs, `api/scripts/bundle-*.mjs` / `common.mjs` for the API, or the root
`package.json` / `package-lock.json`. README and docs (`*.md`), contracts, evidence, unit tests and e2e specs do not
build, and production stays on the previous deployment. If the base commit is unknown, it builds.
Vercel still records a skipped build as a deployment, so this saves build time, not the daily deployment count.
Cases are tested in `scripts/vercel-ignore.test.mjs` (`node --test`, also in CI).

## History

- 2026-11-29 ~03:16 EET: first manual production deploy of the frontend
  (build `tsc --noEmit && vite build`, 1,061 modules) — live at
  `https://coldread-app.vercel.app`, HTTP 200, title
  "Coldread — Judge the work cold" (that URL is now the second host; the
  canonical URL is `https://coldread-app-sepia.vercel.app`).
- First auto-deploy attempt (push `59b9b9a`) ERRORed on both projects:
  the Git-triggered build ran at the repo root, which has no `build`
  script (`npm error Missing script: "build"`). Fixed by setting the
  root directories (`app` / `api`); this commit is the re-verification
  push.
- API auto-deploy: pending re-verification after the root-directory fix
  (API deploy + Render probe remain Builder 2's open items). Update
  2026-11-29 ~03:27 EET: the api auto-deploy for push `457a53f` ERRORed
  with `STATIC_BUILD_NO_OUT_DIR` — the api build (`node
  scripts/bundle-signer.mjs`) produces no static output directory and
  Vercel expects `public`. Builder 2 re-spawned to fix the api project
  config (vercel.json / output directory) and verify via auto-deploy.
- 2026-11-29 ~03:30–04:00 EET (Builder 2, HEAD `49f4207`): the output-dir
  fix landed (`api/vercel.json`: `outputDirectory: public`, build
  creates it) and the GitHub status for the api deployment is `success`
  (deployment READY) — but **every** endpoint (`/api/health`,
  `/api/status`, `/api/fund`) answers HTTP 500
  `FUNCTION_INVOCATION_FAILED`. The same handler answers 200 locally
  (vitest harness and an esbuild-bundled copy, live block read), so the
  code is not the suspect: the function log in the Vercel dashboard is
  needed to see the load-time error. A latent crash was fixed along the
  way: both esbuild ESM bundles threw `Dynamic require of "events"` on
  import (ws via @cosmjs) — fixed with a `createRequire` banner in both
  bundle scripts. CI is green on `49f4207` and later (the root lockfile
  was missing `buffer@6.0.3`/`ieee754@1.2.1`, which failed every `npm ci`
  run until `908c9dd` synced it).
- 2026-11-29 ~03:49 EET: Render service `coldread-api`
  (`srv-dc5o98d6e07s73bgsfd0`, free, Oregon, Ffcvv's workspace) created
  via the Render API at https://coldread-api.onrender.com, rootDir `api`,
  build `npm run build`, start `node dist/server.mjs`. The server is a
  thin adapter over the same 9 Vercel handlers (`api/server.entry.ts`,
  verified live locally on all 7 probed routes including a real
  `eth_blockNumber` through `/api/rpc`). First two deploys
  (`dep-dc5o98l6e07s73bgsg60`, `dep-dc5ob049v7es73bbu0r0`) failed at
  build in ~7 s each; a fresh clone passes `npm ci` + `npm run build`
  locally, so the failure is environmental (leading suspect: the
  Render GitHub app may not cover this repo, so the build clone fails —
  unverified). The Render API exposes no build logs; the dashboard build
  log is needed. `render.yaml` at the repo root records the service.
- 2026-11-29: `pqcKeyStatus` fixed in `api/src/chain.ts` and
  `tools/lib/chain.mjs` (`8b13c4c`): calldata now carries the
  `0x850dfe51` selector (bare address was rejected with "unknown method
  selector") and the decoder reads the real `(bool, uint8, bytes, bool)`
  layout. Verified live both ways: unregistered address returns the
  160-byte layout; registered `0x392f50b1…` returns 2752 bytes,
  `registered=true, algoId=1, possessionProven=true`, 2592-byte key
  `0xae6d961c…` — matching the independent conformance record in
  `docs/PRECOMPILE_CONFORMANCE.md`.
- 2026-11-29 ~03:16–03:26 EET (Builder 2, HEAD `e465700`): **both dead
  backends fixed and verified live.**
  - **Vercel 500 — root cause found by reading the runtime, not the
    dashboard.** `@vercel/node`'s launcher (`serverless-handler.mjs`,
    `compileUserCode`) invokes a default-export function as a Node
    listener — `listener(req, res)` with an `http.IncomingMessage` /
    `ServerResponse` — never with a web `Request`. All 9 handlers
    assumed a web Request, so the first `jsonResponse`/`errorResponse`
    threw `req.headers.get is not a function` (`IncomingMessage.headers`
    is a plain object) and every endpoint 500d with
    `FUNCTION_INVOCATION_FAILED`; the same handlers answered 200 to a
    real `Request`, which is why local tests passed. Reproduced locally
    through the real launcher path (health threw the exact TypeError
    at `src/http.ts` `corsHeaders`). **Fix** (`e10929d`):
    `src/http.ts` gains `nodeRequestToWebRequest` /
    `writeWebResponse` / `dualHandler`; all 9 `api/*.ts` handlers are
    wrapped (one-arg web calls keep returning a `Response`; two-arg
    Node calls write to the `ServerResponse`); `server.entry.ts`
    reuses the shared adapter. Also fixed `readJsonBody` throwing a
    plain `Error` (mapped to 500 by `errorBody`) — malformed JSON now
    correctly returns 400 `InvalidJson`. Regression test
    `api/test/node-handler.test.ts` pins the Node-listener shape.
    Suite 40/40 (36 + 4 new), tsc clean, CI green on `e465700`.
    **Verified live after push** (auto-deploy went live ~03:24):
    `/api/health` 200 (live blocks 10946757 → 10946779 → 10946797,
    `rpcOk:true`), `/api/status` 404 `NoStatus`, `/api/fund` 400
    `InvalidParams`, POST `/api/tx` 403 `SelectorNotAllowed`, POST
    `/api/rpc` 200 with a real block (`0xa708fb`), `/api/index/1`
    503 `ContractNotConfigured` (no contract deployed yet — expected).
  - **Render build_failed — root cause proven in a fresh clone.**
    Render runs ONLY the build command; there is no automatic install
    step. `npm run build` alone died in ~3 s with
    `ERR_MODULE_NOT_FOUND: Cannot find package 'esbuild'` — exactly
    the ~7 s `build_failed` of all three earlier deploys
    (`dep-dc5o98l6e07s73bgsg60`, `dep-dc5ob049v7es73bbu0r0`,
    `dep-dc5oh63rjlhs73987i5g`). The GitHub-App-coverage suspect is
    dead: Render fetches the repo fine (deploy records carry the
    commit messages). **Fix** (`e465700` + live service PATCH via the
    Render API): build command is now
    `npm install && npm run build` (service config verified by GET;
    `render.yaml` records it); health check path set to `/`.
    Proven in a fresh clone end-to-end (~49 s, both bundles built).
    **Verified live:** deploy `dep-dc5pl229lscs73fo7ik0` (commit
    `e465700`) status `live` (03:22:48 → 03:23:25); `/` 200
    `{"ok":true,"service":"coldread-api"}`, `/api/health` 200 (live
    block 10946822, `rpcOk:true`), `/api/status` 404 `NoStatus`.
  - Caveats: the stored Vercel API credential cannot see this project
    (list/get deployment → 403 with team `team_7CgD1sbV7vl6bmVWqaTUa2vo`,
    404 without it; it lists projects under a different team) — so
    deployment status was verified by polling the live URL, not the
    API. The Render API exposes no build logs (dashboard-only), but
    none were needed: the failure was reproduced locally.
- GitHub secrets/vars (2026-11-29): **none set** — `gh secret list` and
  `gh variable list` are empty, so the `renew-window` (needs
  `RELAYER_SECRET_JSON`, `COLDREAD_ADDRESS`), `refill-relayer` (needs
  `REFILL_SECRET`) and `watch` (needs `STATUS_HMAC`, `COLDREAD_ADDRESS`,
  `COLDREAD_DEPLOY_BLOCK`, `COLDREAD_API_URL`) workflows cannot run.
  Owner-only setup.
- 2026-11-29 ~06:07–06:20 EET (Builder 2): **Render upgraded free →
  Starter ($7/mo) — by recreating the service, not by PATCH.**
  - Why: the free instance spins down after 15 min idle; the coordinator
    measured an 18.6 s cold start on first hit after idle (then 1.7 s
    warm). A judge's first hit would look dead.
  - The Render API refuses an in-place free→paid change: PATCH
    `{"serviceDetails":{"plan":"starter"}}` returns HTTP 400
    `cannot change between free and paid plans` (a top-level
    `{"plan":"starter"}` is silently ignored, HTTP 200, plan unchanged).
    In-place upgrade is dashboard-only; this session has no browser, so
    the API path was: create a new paid service → verify it live →
    delete the old free service → recreate under the original name.
  - Sequence (all via the Render API, Ffcvv's workspace, Oregon):
    created `coldread-api-paid` (`srv-dc5qa66i0phs73enpg4g`, plan
    `starter`, HTTP 201 — no 402, so the workspace already has billing)
    with the same repo/branch/rootDir `api`/build
    `npm install && npm run build`/start `node dist/server.mjs`/health
    path `/`; deploy `dep-dc5qa6mi0phs73enph50` (commit `8b3c2b1`) went
    `live` in ~2 min. Verified live on its own URL first (`/api/health`
    200 in 2.4 s, `rpcOk:true`, block 10948609; `/api/status` 404
    `NoStatus`; `/api/index/1` 503 `ContractNotConfigured`; POST
    `/api/rpc` 200 block `0xa71081` in 1.8 s). Then deleted the old free
    service `srv-dc5o98d6e07s73bgsfd0` (GET → 404) and recreated the
    service as `coldread-api` (`srv-dc5qcnec6qcc73a1ibl0`, deploy
    `dep-dc5qcnmc6qcc73a1icbg`, commit `8b3c2b1`, `live`); the temporary
    `-paid` service was then deleted (204), so exactly one coldread
    Render service remains, at the unchanged URL
    https://coldread-api.onrender.com.
  - Lesson recorded: a service rename does NOT move its
    `*.onrender.com` URL — the slug is sticky (`name: coldread-api`
    still served `coldread-api-paid.onrender.com`). The original URL was
    recovered only by deleting and recreating under the original name.
  - Cost: Starter = 0.5 CPU / 512 MB, **$7/mo**, billed per second
    (Render pricing page, confirmed 2026-11-29). No other paid service
    was provisioned; the workspace plan is unchanged (Hobby $0).
  - **Database: NONE provisioned — deliberate.** The code has no
    Postgres integration at all; the designed durable store is Upstash
    Redis REST (`UPSTASH_REDIS_REST_URL`/`TOKEN`, see `api/src/panelSig.ts`
    and `api/src/status.ts` — KV-backed when configured, in-memory
    otherwise), so a Render Postgres (~$6/mo Basic 256MB) would sit
    unused. No Upstash credentials exist in the repo or env, and there
    is nothing to persist yet anyway: no contract is deployed, so there
    are no panel signatures and no watch posts (the watch workflow needs
    secrets that are still empty); rate-limit counters are intentionally
    ephemeral. When the contract deploys, the durable-store step is
    setting the Upstash env vars on both API backends (owner-provisioned
    Upstash account), not a Postgres.
  - **Verified live on the final paid service, original URL**
    (2026-11-29 ~06:14 UTC): `/` 200 in 2.7 s; `/api/health` 200 in
    2.6 s (`rpcOk:true`, block 10948826); `/api/status` 404 `NoStatus`
    (expected — no watch post yet); `/api/index/1` 503
    `ContractNotConfigured` (expected — no contract deployed yet);
    POST `/api/rpc` 200 block `0xa710f0` (one call took 27.8 s and one
    earlier call timed out at 60 s; the Vercel control answered the same
    upstream in 1.2 s at that moment, and immediate repeats on both
    backends were 1.2–2.4 s — transient upstream chain-RPC stalls, not
    the Render service). Vercel `/api/health` control: 200 in 3.1 s,
    block 10948851.
  - Honest caveat: "never sleeps" is established by the paid plan +
    Render's docs (paid instances have no idle spin-down), not by a
    15+ min idle-gap observation yet. That observation, and the
    parent's live verification from the user's Chrome, are still the
    completion gate per the 2026-11-29 ~06:07 standing order — a local
    curl green is a checkpoint, not a completion.

## Notes

- `.vercel/` and `.env.local` are gitignored (CLI-created, hold a
  short-lived OIDC token) and must never be committed.
- The app Content-Security-Policy allows `https://coldread-api.vercel.app`
  as a connect source; the API project name must stay `coldread-api`.

## Diana deploy (2026-11-29, ~19:41 EET)

- Deployer: fresh LAB account `0x1E65F11390e22Bb3DB929Bb151790C881699004a`,
  funded with 30 QOR (testnet) by tx
  `0932662B34E04D802A1F1E2A18C30EEF39D0DBA1B5110221BD03AC7FD3A6233B`.
  Its keys are in a 0600 file outside the repo.
- PQ key registration `05F147594B793FB725633EBDB3C606BC056EFF9A4DE324BB82D7BAA1D10C324F`;
  EVM window open `6F81C378FD429F0C85AFE2ECB30E2A2641D3361A1125A6A5D245CC939147C981`.
- Coldread deployed at `0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133`, tx
  `0x92980a9fb85fe867ba3dc303acb90be8c1ee00e73b1d6960528cea0165f42d30`, block
  10993242. Runtime keccak `0x50f58cf500e4bbb80c9b1d6a93c7e180a8d5aafc1d3527fa560af4afdd42895a`
  equals the local build (`deploy.mjs --check`: MATCH).
- LAB job #1: tx `0xacc305b8c926b884cf3931c8237227fbc158ba83c9f17fb569b74d2e73aaa357`,
  block 10993253. Three lab panel accounts were funded and PQ-registered.
- Demo job #2 (long deadlines for reviewers): tx `0x0f01f5ddd6b9a3d59c55f7ead160fe20717b0e53179cbdeeac9583eb03748706`, block 10993677. Apply deadline 11 Dec 2026 22:29 UTC, review deadline 13 Dec 2026. Created by `contracts/script/create-job.mjs`.
- Env set on the app and the API: `COLDREAD_ADDRESS`, `COLDREAD_DEPLOY_BLOCK=10993242`.
- Note: LAB job #1 has short deadlines (apply deadline 1795994332 = 29 Nov 2026 23:18:52 UTC, review deadline 1796001532, unix seconds, read from chain via the ledger). It is a sample job, expected to expire.
