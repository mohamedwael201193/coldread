// Proof page (/proof/:id): process timeline with block numbers, shortlist,
// released list, never-revealed table, ordering proof, independence panel,
// verification box, honesty box. LIVE from the contract when deployed;
// the LAB page shows the demo job honestly with LAB tags and no invented rows.
// Proof index (/proof): the real list of proofs. The bare route used to
// fall through to the landing page (no /proof route existed, only
// /proof/:id) — a judge opening /proof saw the landing, not proof.
import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { LAB_JOB, SNAPSHOT, normalizeJobId } from '../lib/ledger';
import { markStartStep } from '../lib/progress';
import { Tag } from '../components/bits';
import { Banner, IndependencePanel, Timeline, BackLink } from '../components/misc';

export function ProofIndex() {
  // START HERE step 2: opening a proof page is the step.
  useEffect(() => { markStartStep('proof'); }, []);
  return (
    <div className="cr-page" data-testid="proof-index">
      <BackLink to="/jobs">Jobs</BackLink>
      <h1 className="cr-h1--sm">Proof</h1>
      <p className="cr-lead--sm">
        Every claim has a hash behind it — or says so. Each proof page carries a timeline with block
        numbers, the shortlist, the releases and the never-revealed table.
      </p>
      <ul className="cr-jobs" data-testid="proof-list">
        <li className="cr-jobcard">
          <div>
            <h2><Link to="/proof/lab-1">{LAB_JOB.title}</Link></h2>
            <p className="cr-mono">LAB · Open · panel {LAB_JOB.panel.length} reviewers · cap {LAB_JOB.maxShortlist}</p>
            <p>The shape of a live proof page, on the LAB demo job: timeline, never-revealed table,
              independence signals and the verify box. No job exists on chain yet, so the rows are
              the shape, not a live record.</p>
          </div>
          <div className="cr-jobcard__end">
            <Tag kind="LAB" />
            <Link className="cr-btn cr-btn--primary cr-btn--sm" to="/proof/lab-1"><span>Read the proof</span></Link>
          </div>
        </li>
      </ul>
      <Banner kind="info">
        No live proof exists yet — the contract is not deployed. Live proofs appear here the moment
        a job is created on chain. Recorded snapshot {SNAPSHOT.capturedAt}.
      </Banner>
    </div>
  );
}

export function Proof() {
  const { id } = useParams();
  // START HERE step 2: opening a proof page is the step.
  useEffect(() => { markStartStep('proof'); }, []);
  const isLab = normalizeJobId(id) === 'lab-1';
  if (!isLab) {
    return (
      <div className="cr-page" data-testid="proof-page">
        <BackLink to="/jobs">Jobs</BackLink>
        <h1 className="cr-h1--sm">Proof — job {id}</h1>
        <Banner kind="info">No live proof yet — the contract is deploying. The LAB demo proof is open now.</Banner>
      </div>
    );
  }
  const j = LAB_JOB;
  return (
    <div className="cr-page" data-testid="proof-page">
      <BackLink to="/jobs">Jobs</BackLink>
      <p><Tag kind="LAB" /> <Tag kind="SNAPSHOT" title={`Recorded snapshot · ${SNAPSHOT.capturedAt}`} /></p>
      <h1 className="cr-h1--sm cr-h1--long">Proof — {j.title}</h1>
      <p className="cr-lead--sm">
        LAB demo job. No job exists on chain yet, so there is no commit block, no shortlist and no releases
        to show. The rows below are the shape the live page will carry — each with a block number and a tx link.
      </p>
      <Timeline
        rows={[
          { n: 1, title: 'Job created', detail: `Cap ${j.maxShortlist}, panel 2 of 3, deadlines pinned, label LAB.`, tag: 'LAB', done: true },
          { n: 2, title: 'Applications opened and closed', detail: '0 applications on chain — contract deploying.', tag: 'SNAPSHOT', done: false },
          { n: 3, title: 'Score commits and reveals', detail: 'No score public before all committed or the window closed: not yet testable.', tag: 'ILLUSTRATION', done: false },
          { n: 4, title: 'Shortlist committed', detail: 'No shortlist yet. When it lands: appIds, signer indices, block, “matches default rule: yes/no”.', tag: 'ILLUSTRATION', done: false },
          { n: 5, title: 'Keys released', detail: 'No releases yet. Each release must satisfy releasedBlock > committedBlock.', tag: 'ILLUSTRATION', done: false },
          { n: 6, title: 'Never revealed', detail: 'Empty until applications exist. The live neverRevealable view will be called per application here.', tag: 'ILLUSTRATION', done: false },
        ]}
      />
      <section className="cr-card">
        <h2>Never revealed</h2>
        <p>No applications exist yet, so the table is empty — not zero by claim, empty by fact.</p>
        <div className="cr-scrollx">
        <table className="cr-table">
          <thead><tr><th>Application</th><th>Reason</th><th>neverRevealable</th></tr></thead>
          <tbody><tr><td colSpan={3}>No rows yet.</td></tr></tbody>
        </table>
        </div>
      </section>
      <IndependencePanel
        signals={[
          { label: 'Panel keys registered before the job', kind: 'ON_CHAIN', detail: 'Checked at job creation from pqcKeyStatus; not yet testable — no job on chain.' },
          { label: 'Distinct panel addresses, ML-DSA key hashes and KEM hashes', kind: 'ON_CHAIN', detail: 'Enforced by the contract at creation; not yet testable.' },
          { label: 'Reviewers are distinct humans', kind: 'DECLARED', detail: 'The chain cannot prove this. Public identities with attestations are optional and labelled DECLARED.' },
          { label: 'Employer funded and keyed independently of the team', kind: 'DECLARED', detail: 'Funding source traced by tools/independence.mjs once the job exists.' },
        ]}
      />
      <section className="cr-card">
        <h2>Verify it yourself</h2>
        <pre className="cr-receipt">node tools/reverify.mjs --job lab-1</pre>
        <p>Last result: not run yet — no job on chain. The command above is what the judges run; it must end “0 failed”.</p>
      </section>
      <section className="cr-card">
        <h2>Honesty box</h2>
        <p>
          This page proves a <strong>process</strong>: the order of events, the cap on how many identities can
          ever unlock, who signed, and that scoring was committed blind. It does <strong>not</strong> prove that
          no bias happened. The chain cannot see inside a ciphertext, off-chain pressure, panel deliberation,
          or who the reviewers really are.
        </p>
      </section>
    </div>
  );
}
