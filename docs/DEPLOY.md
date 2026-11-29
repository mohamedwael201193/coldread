# Coldread — deployment

## Live URLs

- **Frontend:** https://coldread-app.vercel.app
- **API:** https://coldread-api.vercel.app — **FIXED 2026-11-29 ~03:24 EET**:
  `/api/health` answers HTTP 200 with a live block; every endpoint answers
  with its correct status (see history). Root cause was the Vercel Node
  launcher calling handlers as `listener(req, res)`, not with a web
  Request — fixed with `dualHandler` in `api/src/http.ts`.
- **API (Render):** https://coldread-api.onrender.com — **FIXED 2026-11-29
  ~03:23 EET**: deploy `dep-dc5pl229lscs73fo7ik0` (commit `e465700`) is
  `live`; `/` and `/api/health` answer HTTP 200. Root cause was the
  build command running no install step — fixed with
  `npm install && npm run build` (service config + `render.yaml`).

## Vercel projects (account: user's active account, holds `pocket-drop` + `regent-app`)

| Project | Vercel project | Root directory | GitHub link | Production branch |
| --- | --- | --- | --- | --- |
| Frontend | `coldread-app` | `app` | `mohamedwael201193/coldread` | `main` |
| API | `coldread-api` | `api` | `mohamedwael201193/coldread` | `main` |

Pushes to `main` auto-deploy both projects (GitHub webhook).
Manual deploys are the exception, not the path.

## History

- 2026-11-29 ~03:16 EET: first manual production deploy of the frontend
  (build `tsc --noEmit && vite build`, 1,061 modules) — live at
  `https://coldread-app.vercel.app`, HTTP 200, title
  "Coldread — Judge the work cold".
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

## Notes

- `.vercel/` and `.env.local` are gitignored (CLI-created, hold a
  short-lived OIDC token) and must never be committed.
- The app Content-Security-Policy allows `https://coldread-api.vercel.app`
  as a connect source; the API project name must stay `coldread-api`.
