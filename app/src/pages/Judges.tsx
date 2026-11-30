// /judges — requirements table, claim-to-tx table, reverify output,
// independence evidence, threat model link, label legend, relayer status.
// Every row is honest about what exists and what does not yet.
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from '../lib/api';
import { contractAddress, deployed } from '../lib/config';
import { useLiveJobs, type LiveStats } from '../lib/live';
import { markStartStep } from '../lib/progress';
import { Tag } from '../components/bits';
import { Banner } from '../components/misc';

const REQUIREMENTS: [string, string][] = [
  ['ML-KEM-1024 sealing of the skills part to registered, pinned recipient keys', 'seal.ts + cards verified against meta + pqcKeyStatus'],
  ['Hybrid X25519 with verified recipient cards', 'verifyRecipientCard against REST keys + sha256 pin'],
  ['Client-side seal and open', 'QoreSeal seal/open in the browser; no server holds plaintext'],
  ['ML-DSA-87 binding on every state change', 'D_* digests, pqcVerify on chain'],
  ['pqcKeyStatus 4-tuple with PoP', 'keyStatus() strict read; contract fails closed'],
  ['2,592 / 4,627 length checks', 'keyUsable() + contract checkKey'],
  ['Key pinning at job creation', 'panelKemHash + panelPkHash pinned; mismatch refuses to seal'],
  ['Domain separation', 'digests.ts tags coldread/*/v1; AADs per §2'],
];

function requirementStatus(i: number, st: LiveStats | undefined): string {
  const apps = st?.applications ?? 0;
  const jobs = st?.jobs.length ?? 0;
  const live = st ? (apps > 0 ? `Live: ${apps} application${apps === 1 ? '' : 's'} on chain, sealed to the public LAB demo keys of jobs 1 and 2 (the skills part is NOT private)` : jobs > 0 ? `Live: ${jobs} job${jobs === 1 ? '' : 's'} on chain, no application yet` : 'Not yet on chain') : 'Live read unavailable';
  switch (i) {
    case 0: case 1: return `Code + tests. ${live}`;
    case 2: return 'Tested (vitest seal.test.ts)';
    case 3: return apps > 0 ? `Contract deployed. Live: ${apps} application signature${apps === 1 ? '' : 's'} verified by pqcVerify on chain` : 'Contract deployed. No ML-DSA-signed transaction on chain yet';
    case 4: case 5: return 'Code + tests; read live by the apply flow';
    case 6: return jobs > 0 ? `Code + tests. Live: ${jobs} job${jobs === 1 ? '' : 's'} created. On jobs 1 and 2 the pinned hashes are hashes of LAB labels, not real key material (smoke jobs)` : 'Code + tests; no job on chain yet';
    default: return 'Tested (digests.test.ts, pqmessage.test.ts)';
  }
}

function claimRows(st: LiveStats | undefined): [string, string, string][] {
  const none = st ? 'Not yet on chain' : 'Live read unavailable';
  const jobs = st?.jobs ?? [];
  const ids = jobs.map((j) => `#${j.jobId}`).join(', ');
  return [
    ['Contract deployed; bytecode matches build; literals 0a01/0a02', 'deployments/diana.json + deploy.mjs --check', deployed ? `Live: deployed at ${contractAddress}` : 'Not deployed'],
    ['Job created with a fixed cap and pinned, distinct panel keys', 'createJob tx, job id', jobs.length ? `Live: job${jobs.length === 1 ? '' : 's'} ${ids} on chain` : none],
    ['Panel and employer registered ML-KEM-1024 keys with the kit, outside any web page', 'KEM registration txs + REST read-back', jobs.length ? 'Live: createJob enforces registered ML-DSA-87 keys for the employer and panel. For ML-KEM it only requires non-zero, distinct pinned hashes. Jobs 1 and 2 pin label hashes (no KEM key registered); a real-keys job pins sha256 of the registered ML-KEM key' : none],
    ['N applicants applied from throwaway PoP accounts', 'N apply txs', st && st.applications > 0 ? `Live: ${st.applications} application${st.applications === 1 ? '' : 's'} on chain (see /proof). These include applications sent by the team while testing; none is counted as an outside applicant.` : none],
    ['Scoring was blind: all commits precede every reveal', 'commit + reveal txs and blocks', st && st.commits > 0 ? `Live: ${st.commits} score commit${st.commits === 1 ? '' : 's'}, ${st.reveals} reveal${st.reveals === 1 ? '' : 's'}` : 'Not yet on chain: no score commit has been made'],
    ['Shortlist committed with k-of-n ML-DSA-87 signatures', 'commit tx, block B', st && st.committedJobs > 0 ? `Live: ${st.committedJobs} job${st.committedJobs === 1 ? '' : 's'} committed` : 'Not yet on chain: no shortlist has been committed'],
    ['Shortlisted released after commit', 'release txs, blocks > B', 'Not yet on chain: needs a committed shortlist'],
    ['M applications never revealed', 'neverRevealable list, reverify check 8', 'Not yet on chain: needs a committed or expired job'],
    ['Attacks refused on chain', 'mined txs with decoded reverts', 'Not yet on chain: the attack lab is planned, none mined'],
    ['Coverage, fuzz, invariants, real-crypto layer, live conformance', 'COVERAGE.md, MUTATION.md, conformance doc', 'Recorded in the repository'],
    ['QCAI audit', 'docs/audit/ (PDF) and docs/AUDIT.md', 'Recorded: 82/100, MEDIUM. The PDF lists one High and it says Ethereum; each finding is triaged in docs/AUDIT.md (false positive, real but harmless, or handled). Evidence for Tech only'],
  ];
}

export function Judges() {
  // START HERE step 3: opening the judges page is the step.
  useEffect(() => { markStartStep('judges'); }, []);
  const live = useLiveJobs();
  const health = useQuery({ queryKey: ['health'], queryFn: fetchHealth, retry: 1, staleTime: 30_000 });
  const st: LiveStats | undefined = live.data;
  const w = health.data?.window as { live?: boolean; remainingBlocks?: string; remainingTxs?: string; remainingValue?: string; maxValueUqor?: string } | undefined;
  return (
    <div className="cr-page" data-testid="judges-page">
      <h1 className="cr-h1--sm">For judges</h1>
      <p className="cr-lead--sm">Requirements, claims, and the evidence behind each — with the gaps stated, not hidden.</p>
      {st ? (
        <Banner kind="info">
          Read from Diana on this visit ({st.readAt}): contract {contractAddress}, {st.jobs.length} job{st.jobs.length === 1 ? '' : 's'},{' '}
          {st.applications} application{st.applications === 1 ? '' : 's'} on chain, {st.commits} score commit{st.commits === 1 ? '' : 's'},{' '}
          {st.committedJobs} committed shortlist{st.committedJobs === 1 ? '' : 's'}. Each row below says what exists on chain and what does not.
        </Banner>
      ) : (
        <Banner kind="warn">
          {deployed && !live.isError ? 'Reading the contract…' : 'The live chain read did not answer, so no live count is shown.'} Nothing on this page claims a live result it could not read.
        </Banner>
      )}

      <h2>Encrypted-track requirements</h2>
      <div className="cr-scrollx cr-status-cards">
      <table className="cr-table" data-testid="requirements-table">
        <thead><tr><th>Requirement</th><th>Artifact</th><th>Status</th></tr></thead>
        <tbody>
          {REQUIREMENTS.map(([r, a], i) => (
            <tr key={r}><td data-label="Requirement">{r}</td><td data-label="Artifact">{a}</td><td data-label="Status">{requirementStatus(i, st)}</td></tr>
          ))}
        </tbody>
      </table>
      </div>

      <h2>Claim to transaction</h2>
      <div className="cr-scrollx cr-status-cards">
      <table className="cr-table" data-testid="claims-table">
        <thead><tr><th>Claim</th><th>Evidence</th><th>Status</th></tr></thead>
        <tbody>
          {claimRows(st).map(([c, e, s2]) => (
            <tr key={c}><td data-label="Claim">{c}</td><td data-label="Evidence">{e}</td><td data-label="Status">{s2}</td></tr>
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
        {w ? (
          <>
            <Tag kind="LIVE" /> The relayer API answered on this visit: scoped window {w.live ? 'live' : 'not live'}
            {w.remainingBlocks ? `, ${Number(w.remainingBlocks).toLocaleString('en-US')} blocks left` : ''}
            {w.remainingTxs ? `, ${w.remainingTxs} relayed transactions left` : ''}
            {health.data?.relayerBalance ? `, balance ${(Number(health.data.relayerBalance) / 1e6).toFixed(2)} QOR` : ''}.{' '}
          </>
        ) : (
          <>The relayer API did not answer on this visit, so no window state is shown. </>
        )}
        The relayer can censor or delay, never forge: every action is ML-DSA-signed by its actor, and anyone
        may run another relayer (tools/relay.mjs).
      </p>

      <h2>Jobs 1 and 2 are smoke jobs with demo keys</h2>
      <p data-testid="judges-lab-keys-caveat">
        Job 1 is the LAB smoke job and job 2 is the demo job (its on-chain meta label is DEMO). Both were created to
        prove the contract works, and both use label-hash pins: the KEM hashes pinned on them are hashes of label
        strings, not of registered ML-KEM keys. Applications on them are sealed to the public LAB demo keys (a public
        BIP-39 test mnemonic), so anyone can decrypt the skills part. They show that the contract, the signatures and
        the flow work; they do not show private sealing. A job with real, team-held keys is the one to judge for
        sealing: job 5, below. The QCAI report is triaged finding by finding in{' '}
        <a href="https://github.com/mohamedwael201193/coldread/blob/main/docs/AUDIT.md">docs/AUDIT.md</a>.
      </p>

      <h2>Jobs 3 and 4: real, team-held keys (team tests)</h2>
      <p data-testid="judges-real-keys-jobs">
        Job 3 was created first and is superseded: its meta pinned recipient cards that were later found not to verify
        (they were signed with the wrong key type), and a job meta cannot be edited, so job 3 takes no applications.
        Job 4 is the evidence job for sealing: it carries the recorded lifecycle. Its panel and employer are four team-held accounts with registered
        ML-DSA-87 and ML-KEM-1024 keys, and the job meta pins the sha256 of each recipient card. The Apply page reads
        the meta from the chain, checks every pin, and refuses to seal if any check fails. Every application and
        transaction on job 4 comes from the team or from our own test agents: they are labelled team tests and are not
        outside participants. Applications from outside people belong on job 5.
      </p>

      <h2>Job 5 is the try-it job</h2>
      <p data-testid="judges-try-it-job">
        Job 5 is open to real applications from outside people. It is team-created, and its panel and employer are the
        same four team-held accounts with registered ML-DSA-87 and ML-KEM-1024 keys; every KEM pin on it is the sha256
        of the registered key (4/4, checked against the registry on 30 Nov 2026). Its apply window runs until 17 Dec
        2026 00:19 UTC, so there is time to apply and to watch the shortlist and the reveal. Job 4 remains the evidence
        job for the lifecycle already recorded, and every transaction on job 4 is a labelled team test.
      </p>

      <h2>Reverify</h2>
      <pre className="cr-receipt">node tools/reverify.mjs --job &lt;id&gt;   # must end "0 failed"</pre>
      <p>This page does not run the script. Run it against any job id above; it must end “0 failed”.</p>

      <p>
        Threat model: <Link to="/lab">attack lab</Link>. One-line departure from the founder’s vault demo:
        Coldread <strong>pins</strong> key hashes at job creation, so a rotated key fails closed instead of
        being re-read from the chain on every call. QoreSeal’s specification “has not yet had an external
        review” (spec, line 3). QCAI results are evidence for Tech only — never a PQ point.
      </p>
    </div>
  );
}
