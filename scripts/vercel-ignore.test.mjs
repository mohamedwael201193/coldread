// node --test scripts/vercel-ignore.test.mjs
// Drives scripts/vercel-ignore.sh in a throwaway git repo with the same layout (app/, api/, root package files).
// Exit 0 = Vercel skips the build, exit 1 = it builds. A real source change must always build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'vercel-ignore.sh');
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } }).trim();
const put = (root, f, s = 'x') => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), s); };

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'vignore-'));
  git(root, 'init', '-q');
  for (const f of ['package.json', 'package-lock.json', 'app/src/main.ts', 'app/README.md', 'api/src/server.ts', 'api/scripts/bundle-server.mjs', 'api/scripts/refill.mjs', 'docs/a.md']) put(root, f);
  mkdirSync(join(root, 'scripts'));
  copyFileSync(script, join(root, 'scripts', 'vercel-ignore.sh'));
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', 'base');
  return { root, base: git(root, 'rev-parse', 'HEAD') };
}

function run(root, project, base, files) {
  for (const f of files) put(root, f, String(Math.random()));
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', 'change');
  const r = spawnSync('bash', ['../scripts/vercel-ignore.sh', project], { cwd: join(root, project), encoding: 'utf8', env: { ...process.env, VERCEL_GIT_PREVIOUS_SHA: base } });
  return r.status;
}

const cases = [
  ['app', ['app/README.md'], 0, 'app README only: skip'],
  ['app', ['docs/a.md'], 0, 'docs outside app: skip'],
  ['app', ['app/test/x.test.ts', 'app/e2e/y.spec.ts'], 0, 'app tests and e2e specs: skip'],
  ['app', ['app/scripts/render-og.mjs'], 0, 'app helper script (not run by the build): skip'],
  ['app', ['app/src/main.ts'], 1, 'app source: build'],
  ['app', ['app/vercel.json'], 1, 'app config: build'],
  ['app', ['package-lock.json'], 1, 'root lockfile: build'],
  ['api', ['api/scripts/refill.mjs'], 0, 'api ops script: skip'],
  ['api', ['api/scripts/bundle-server.mjs'], 1, 'api bundle script (run by the build): build'],
  ['api', ['api/src/server.ts', 'api/README.md'], 1, 'api source plus a README: build'],
];

for (const [project, files, want, name] of cases) {
  test(name, () => {
    const { root, base } = repo();
    try { assert.equal(run(root, project, base, files), want); } finally { rmSync(root, { recursive: true, force: true }); }
  });
}

test('unknown base commit: build (never skip a real change)', () => {
  const { root } = repo();
  try { assert.equal(run(root, 'app', 'f'.repeat(40), ['app/README.md']), 1); } finally { rmSync(root, { recursive: true, force: true }); }
});
