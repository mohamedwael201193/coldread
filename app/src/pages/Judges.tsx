// /judges — requirements table, claim-to-tx table, reverify output,
// independence evidence, threat model link, label legend, relayer status.
// Every row is honest about what exists and what does not yet.
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SNAPSHOT } from '../lib/ledger';
import { markStartStep } from '../lib/progress';
import { Tag } from '../components/bits';
import { Banner } from '../components/misc';

const REQUIREMENTS: [string, string, string][] = [
  ['ML-KEM-1024 sealing of the skills part to registered, pinned recipient keys', 'seal.ts + cards verified against meta + pqcKeyStatus', 'Code + tests; live job pending'],
  ['Hybrid X25519 with verified recipient cards', 'verifyRecipientCard against REST keys + sha256 pin', 'Code + tests; live job pending'],
  ['Client-side seal and open', 'QoreSeal seal/open in the browser; no server holds plaintext', 'Tested in LAB (vitest seal.test.ts)'],
  ['ML-DSA-87 binding on every state change', 'D_* digests, pqcVerify on chain', 'Contract shipped; live txs pending'],
  ['pqcKeyStatus 4-tuple with PoP', 'keyStatus() strict read; contract fails closed', 'Code + tests; live read pending'],
  ['2,592 / 4,627 length checks', 'keyUsable() + contract checkKey', 'Code + tests'],
  ['Key pinning at job creation', 'panelKemHash + panelPkHash pinned; mismatch refuses to seal', 'Code + tests; live job pending'],
  ['Domain separation', 'digests.ts tags coldread/*/v1; AADs per §2', 'Tested (digests.test.ts)'],
];

const CLAIMS: [string, string, string][] = [
  ['Contract deployed; bytecode matches build; literals 0a01/0a02', 'deployments/diana.json + deploy.mjs --check', 'Pending deploy'],
  ['Job created with a fixed cap and pinned, distinct panel keys', 'createJob tx, job id', 'Pending'],
  ['Panel and employer registered ML-KEM-1024 keys with the kit, outside any web page', 'KEM registration txs + REST read-back', 'Pending'],
  ['N outside applicants applied from throwaway PoP accounts', 'N apply txs', 'Pending'],
  ['Scoring was blind: all commits precede every reveal', 'commit + reveal txs and blocks', 'Pending'],
  ['Shortlist committed with k-of-n ML-DSA-87 signatures', 'commit tx, block B', 'Pending'],
  ['Shortlisted released after commit', 'release txs, blocks > B', 'Pending'],
  ['M applications never revealed', 'neverRevealable list, reverify check 8', 'Pending'],
  ['Attacks refused on chain', 'mined txs with decoded reverts', 'Pending'],
  ['Coverage, fuzz, invariants, real-crypto layer, live conformance', 'COVERAGE.md, MUTATION.md, conformance doc', 'Contract track'],
  ['QCAI Stage 1 and Stage 2', 'audit ids, PDFs, answered findings', 'Contract track'],
];

export function Judges() {
  // START HERE step 3: opening the judges page is the step.
  useEffect(() => { markStartStep('judges'); }, []);
  return (
    <div className="cr-page" data-testid="judges-page">
      <h1 className="cr-h1--sm">For judges</h1>
      <p className="cr-lead--sm">Requirements, claims, and the evidence behind each — with the gaps stated, not hidden.</p>
      <Banner kind="info">
        Status on {SNAPSHOT.capturedAt}: the contract is written and the app is built; deployment and the live
        job are pending. Nothing on this page claims a live result that does not exist yet.
      </Banner>

      <h2>Encrypted-track requirements</h2>
      <div className="cr-scrollx">
      <table className="cr-table" data-testid="requirements-table">
        <thead><tr><th>Requirement</th><th>Artifact</th><th>Status</th></tr></thead>
        <tbody>
          {REQUIREMENTS.map(([r, a, s]) => (
            <tr key={r}><td>{r}</td><td>{a}</td><td>{s}</td></tr>
          ))}
        </tbody>
      </table>
      </div>

      <h2>Claim to transaction</h2>
      <div className="cr-scrollx">
      <table className="cr-table" data-testid="claims-table">
        <thead><tr><th>Claim</th><th>Evidence</th><th>Status</th></tr></thead>
        <tbody>
          {CLAIMS.map(([c, e, s]) => (
            <tr key={c}><td>{c}</td><td>{e}</td><td>{s}</td></tr>
          ))}
        </tbody>
      </table>
      </div>

      <h2>Labels</h2>
      <p>
        <Tag kind="LIVE" /> read from the chain or API on this visit. <Tag kind="RECORDED" /> taken verbatim
        from committed files or mined logs. <Tag kind="ILLUSTRATION" /> an explanatory drawing, no data claim.{' '}
        <Tag kind="LAB" /> shortened-timing test job. <Tag kind="SNAPSHOT" /> recorded snapshot with its timestamp.
      </p>

      <h2>Relayer status</h2>
      <p>
        The relayer API is not live yet. When it is, this page shows its window state and balances live.
        The relayer can censor or delay, never forge: every action is ML-DSA-signed by its actor, and anyone
        may run another relayer (tools/relay.mjs).
      </p>

      <h2>Reverify</h2>
      <pre className="cr-receipt">node tools/reverify.mjs --job &lt;id&gt;   # must end "0 failed"</pre>
      <p>Last result: not run yet — no job on chain.</p>

      <p>
        Threat model: <Link to="/lab">attack lab</Link>. One-line departure from the founder’s vault demo:
        Coldread <strong>pins</strong> key hashes at job creation, so a rotated key fails closed instead of
        being re-read from the chain on every call. QoreSeal’s specification “has not yet had an external
        review” (spec, line 3). QCAI results are evidence for Tech only — never a PQ point.
      </p>
    </div>
  );
}
