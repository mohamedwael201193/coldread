// Eager-path guard (tab-switch latency): the boot bundle — everything
// reachable from App.tsx without a dynamic import — must never statically
// import the crypto stack (viem / @qorechain / bip39 / @cosmjs / @scure /
// @noble). Those modules live in the 706 kB qore chunk, which loads only
// on demand: dynamic import in useLiveBlock (idle), in the Employer click
// handlers, and behind React.lazy for Apply + Reviewer. A static import
// here would silently re-attach the whole chunk to first paint and to
// every /jobs <-> /employer tab switch.
//
// `import type` from viem is allowed (erased at compile, zero runtime).
// Dynamic `await import(...)` / `lazy(() => import(...))` is the mechanism,
// not a violation — the scan only matches static `import ... from` lines.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

// Files reachable from the boot bundle without a dynamic import. The
// deferred modules (chain / digests / keyderive / seal / recipient /
// contract) are excluded on purpose — they load via import() only — as
// are the lazy pages (Apply / Reviewer).
const EAGER = [
  'App.tsx',
  'main.tsx',
  'polyfill.ts',
  'vite-env.d.ts',
  'components/AppShell.tsx',
  'components/EnvelopeField.tsx',
  'components/InboxKeySetup.tsx',
  'components/FlowDiagram.tsx',
  'components/Footer.tsx',
  'components/Nav.tsx',
  'components/SignReviewHost.tsx',
  'components/Steps.tsx',
  'components/bits.tsx',
  'components/ProofRecheck.tsx',
  'components/misc.tsx',
  'components/LiveNow.tsx',
  'pages/Landing.tsx',
  'pages/Jobs.tsx',
  'pages/JobDetail.tsx',
  'pages/Employer.tsx',
  'pages/Lab.tsx',
  'pages/LabDetail.tsx',
  'pages/Me.tsx',
  'pages/NotFound.tsx',
  'pages/Proof.tsx',
  'pages/Judges.tsx',
  'pages/Check.tsx',
  'pages/Status.tsx',
  'pages/Release.tsx',
  'lib/accountCheck.ts',
  'lib/api.ts',
  'lib/config.ts',
  'lib/identity.ts',
  'lib/leakcheck.ts',
  'lib/jobLedger.ts',
  'lib/jobMeta.ts',
  'lib/ledger.ts',
  'lib/live.ts',
  'lib/liveBlock.ts',
  'lib/liveStats.ts',
  'lib/localApps.ts',
  'lib/nativeTx.ts',
  'lib/progress.ts',
  'lib/qorex.ts',
  'lib/store.ts',
  'lib/teamPanel.ts',
  'lib/wallet.ts',
];

const CRYPTO_STATIC_IMPORT =
  /^\s*import\s+(?!type\b)(?:[^'"]*\sfrom\s+)?['"](viem[^'"]*|@qorechain[^'"]*|bip39|@cosmjs[^'"]*|@scure[^'"]*|@noble[^'"]*)['"]/m;

describe('eager path stays crypto-free', () => {
  it('every eager file exists', () => {
    for (const rel of EAGER) {
      expect(statSync(join(SRC, rel)).isFile(), rel).toBe(true);
    }
  });

  it('no eager file statically imports the crypto stack', () => {
    const hits: string[] = [];
    for (const rel of EAGER) {
      const text = readFileSync(join(SRC, rel), 'utf8');
      const m = text.match(CRYPTO_STATIC_IMPORT);
      if (m) hits.push(`${rel}: static import of '${m[1]}'`);
    }
    expect(hits).toEqual([]);
  });

  it('Apply + Reviewer load lazily, never statically', () => {
    const app = readFileSync(join(SRC, 'App.tsx'), 'utf8');
    for (const p of ['./pages/Apply', './pages/Reviewer']) {
      expect(app).toContain(`lazy(() => import('${p}')`);
      expect(app).toContain(`import('${p}')`);
      expect(app).not.toContain(`from '${p}'`);
    }
    expect(app).toContain('Suspense');
  });

  it('the eager set covers every non-lazy source file', () => {
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) out.push(...walk(p));
        else if (/\.(ts|tsx)$/.test(p)) out.push(p.slice(SRC.length + 1));
      }
      return out;
    };
    const deferred = new Set([
      'lib/applicantOps.ts',
      'lib/chain.ts',
      'lib/demoPanel.ts',
      'lib/contract.ts',
      'lib/digests.ts',
      'lib/jobOps.ts',
      'lib/labReplay.ts',
      'lib/inbox.ts',
      'lib/proofCheck.ts',
      'lib/postJob.ts',
      'pages/Panel.tsx',
      'lib/keyderive.ts',
      'lib/liveRecipients.ts',
      'lib/recipient.ts',
      'lib/seal.ts',
      'pages/Apply.tsx',
      'pages/Reviewer.tsx',
    ]);
    const uncovered = walk(SRC).filter((f) => !EAGER.includes(f) && !deferred.has(f));
    expect(uncovered).toEqual([]);
  });
});
