# Coldread — deployment

## Live URLs

- **Frontend:** https://coldread-app.vercel.app
- **API:** https://coldread-api.vercel.app — build now succeeds
  (deployment READY) but every function returns
  `FUNCTION_INVOCATION_FAILED` at runtime — see below, needs a dashboard
  look at the function logs.
- **API (Render):** https://coldread-api.onrender.com — service created,
  first deploys `build_failed` in ~7 s — see below, needs a dashboard
  look at the build log.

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
