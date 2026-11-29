# Coldread — deployment

## Live URLs

- **Frontend:** https://coldread-app.vercel.app
- **API:** https://coldread-api.vercel.app (deploy pending — see below)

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

## Notes

- `.vercel/` and `.env.local` are gitignored (CLI-created, hold a
  short-lived OIDC token) and must never be committed.
- The app Content-Security-Policy allows `https://coldread-api.vercel.app`
  as a connect source; the API project name must stay `coldread-api`.
