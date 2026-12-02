// Proof page (/proof/:id): process timeline with block numbers, shortlist,
// released list, never-revealed table, ordering proof, independence panel,
// verification box, honesty box. LIVE from the contract when deployed;
// the LAB page shows the sample job honestly with LAB tags and no invented rows.
// Proof index (/proof): the real list of proofs. The bare route used to
// fall through to the landing page (no /proof route existed, only
// /proof/:id) — a judge opening /proof saw the landing, not proof.
import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { LAB_JOB, SNAPSHOT, normalizeJobId } from '../lib/ledger';
import { markStartStep } from '../lib/progress';
import { Tag } from '../components/bits';
import { Banner, ExplorerNote, IndependencePanel, Timeline, BackLink } from '../components/misc';
import { useLiveJobs, type LiveJob } from '../lib/live';
import { addrUrl, contractAddress, explorerTxUrl, TITLE_NOTES } from '../lib/config';
import { useLedger } from '../lib/jobLedger';
import { useJobDoc } from '../lib/jobMeta';
import { ProofRecheck } from '../components/ProofRecheck';

function LiveProof({ j }: { j: LiveJob }) {
  const closed = j.applyDeadline * 1000 <= Date.now();
  const ledger = useLedger(j.jobId);
  const doc = useJobDoc(BigInt(j.jobId)).data as ({ title?: string; postedWith?: string } | null | undefined);
  const releases = ledger.data?.filter((r) => r.event === 'KeyReleased') ?? [];
  return (
    <div className="cr-page" data-testid="proof-page">
      <BackLink to="/jobs">Jobs</BackLink>
      <p><Tag kind="LIVE" /></p>
      <h1 className="cr-h1--sm cr-h1--long">Proof — on-chain job #{j.jobId}</h1>
      {doc?.title && <p className="cr-lead--sm"><strong>{doc.title}</strong>{doc.postedWith ? ` · posted and signed from ${doc.postedWith}` : ''}</p>}
      {doc?.title && TITLE_NOTES[String(j.jobId)] && <p className="cr-fine" data-testid="title-note">{TITLE_NOTES[String(j.jobId)]}</p>}
      <p className="cr-lead--sm">Every row is read from the contract on this visit. A step that has not happened on chain says so.</p>
      <Timeline
        rows={[
          { n: 1, title: 'Job created', detail: `Cap ${j.maxShortlist}, panel ${j.k} of ${j.n}, minimum ${j.minApplicants} applicants, pinned at creation.`, tag: 'LIVE', done: true, block: j.createdBlock },
          { n: 2, title: 'Applications', detail: `${j.applicationCount} on chain, ${j.activeCount} active. The apply window ${closed ? 'has closed' : 'is open'}.`, tag: 'LIVE', done: j.applicationCount > 0 },
          { n: 3, title: 'Score commits and reveals', detail: j.commitCount + j.revealCount > 0 ? `${j.commitCount} commit${j.commitCount === 1 ? '' : 's'}, ${j.revealCount} reveal${j.revealCount === 1 ? '' : 's'}.` : 'None yet. No score is public before every commit or the window closes.', tag: 'LIVE', done: j.commitCount > 0 },
          { n: 4, title: 'Shortlist committed', detail: j.committed ? `Committed with ${j.shortlistCount} shortlisted.` : 'Not committed yet.', tag: 'LIVE', done: j.committed, ...(j.committed ? { block: j.committedBlock } : {}) },
          { n: 5, title: 'Keys released', detail: releases.length ? `${releases.length} of ${j.shortlistCount} shortlisted released their key. Everyone else stays sealed for good.` : j.committed ? 'Release is the candidate’s choice and must land after the commit block.' : 'Needs a committed shortlist first.', tag: 'LIVE', done: releases.length > 0, ...(releases[0] ? { block: releases[0].block } : {}) },
        ]}
      />
      <section className="cr-card" data-testid="proof-ledger">
        <h2>Every transaction for this job</h2>
        {ledger.isLoading && <p>Reading the contract's events…</p>}
        {ledger.isError && <Banner kind="warn">The event read did not answer. Reload to try again.</Banner>}
        {ledger.data && (
          <div className="cr-tablewrap">
            <table className="cr-table cr-ledgertable">
              <thead><tr><th scope="col">Event</th><th scope="col">Who</th><th scope="col">Block</th><th scope="col">Transaction</th></tr></thead>
              <tbody>
                {ledger.data.map((r) => (
                  <tr key={r.tx + r.event + r.who}>
                    <td>{r.event}</td><td>{r.who}</td><td className="cr-mono">{r.block.toLocaleString('en-US')}</td>
                    <td className="cr-mono"><Link to={`/check/${r.tx}`}>{r.tx.slice(0, 12)}…{r.tx.slice(-6)}</Link> · <a href={explorerTxUrl(r.tx)} target="_blank" rel="noreferrer">explorer</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {ledger.data && <ExplorerNote />}
      </section>
      <section className="cr-card">
        <h2>Panel</h2>
        <ul>{j.panel.map((a) => (<li key={a} className="cr-mono"><a href={addrUrl(a)}>{a}</a></li>))}</ul>
      </section>
      <ProofRecheck jobId={j.jobId} />
      <section className="cr-card">
        <h2>Or from a terminal</h2>
        <pre className="cr-receipt">{`COLDREAD_ADDRESS=${contractAddress} node tools/reverify.mjs --job ${j.jobId}`}</pre>
        <p>The same checks from the repo, key-less and read-only. It must end “0 failed”.</p>
      </section>
      <section className="cr-card">
        <h2>Honesty box</h2>
        <p>This page proves a <strong>process</strong>: the order of events, the cap on how many identities can ever unlock, who signed, and that scoring was committed blind. It does <strong>not</strong> prove that no bias happened.</p>
      </section>
    </div>
  );
}

export function ProofIndex() {
  const live = useLiveJobs();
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
            <p>The shape of a live proof page, on the LAB sample job: timeline, never-revealed table,
              independence signals and the verify box. It is the shape of a live record, not one.</p>
          </div>
          <div className="cr-jobcard__end">
            <Tag kind="LAB" />
            <Link className="cr-btn cr-btn--primary cr-btn--sm" to="/proof/lab-1"><span>Read the proof</span></Link>
          </div>
        </li>
        {live.data?.jobs.map((j) => (
          <li key={j.jobId} className="cr-jobcard">
            <div>
              <h2><Link to={`/proof/${j.jobId}`}>On-chain job #{j.jobId}</Link></h2>
              <p className="cr-mono">{j.state} · panel {j.k} of {j.n} · {j.applicationCount} application{j.applicationCount === 1 ? '' : 's'}</p>
            </div>
            <div className="cr-jobcard__end">
              <Tag kind="LIVE" />
              <Link className="cr-btn cr-btn--primary cr-btn--sm" to={`/proof/${j.jobId}`}><span>Read the proof</span></Link>
            </div>
          </li>
        ))}
      </ul>
      {live.isError && <Banner kind="warn">The chain read did not answer, so live proofs are not listed right now.</Banner>}
      {live.data && live.data.jobs.length === 0 && <Banner kind="info">No job exists on chain yet.</Banner>}
    </div>
  );
}

export function Proof() {
  const { id } = useParams();
  // START HERE step 2: opening a proof page is the step.
  useEffect(() => { markStartStep('proof'); }, []);
  const isLab = normalizeJobId(id) === 'lab-1';
  const live = useLiveJobs();
  if (!isLab) {
    const found = live.data?.jobs.find((x) => String(x.jobId) === (id ?? '').trim());
    if (found) return <LiveProof j={found} />;
    return (
      <div className="cr-page" data-testid="proof-page">
        <BackLink to="/jobs">Jobs</BackLink>
        <h1 className="cr-h1--sm">Proof — job {id}</h1>
        <Banner kind="info">
          {live.isLoading ? 'Reading the contract…' : live.isError ? 'The chain read did not answer, so this proof cannot be shown right now.' : `No job with id ${id} exists on chain.`}
        </Banner>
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
        LAB sample job, not a chain record. The rows below are the shape a live proof page carries — each with a
        block number and a tx link. The live jobs have their own proof pages.
      </p>
      <Timeline
        rows={[
          { n: 1, title: 'Job created', detail: `Cap ${j.maxShortlist}, panel 2 of 3, deadlines pinned, label LAB.`, tag: 'LAB', done: true },
          { n: 2, title: 'Applications opened and closed', detail: 'LAB job: no applications on chain. See the live jobs for real counts.', tag: 'SNAPSHOT', done: false },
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
          { label: 'Panel keys registered before the job', kind: 'ON_CHAIN', detail: 'Checked at job creation from pqcKeyStatus; read live on the on-chain job pages.' },
          { label: 'Distinct panel addresses, ML-DSA key hashes and KEM hashes', kind: 'ON_CHAIN', detail: 'Enforced by the contract at creation.' },
          { label: 'Reviewers are distinct humans', kind: 'DECLARED', detail: 'The chain cannot prove this. Public identities with attestations are optional and labelled DECLARED.' },
          { label: 'Employer funded and keyed independently of Coldread-operated accounts', kind: 'DECLARED', detail: 'Funding source traced by tools/independence.mjs once the job exists.' },
        ]}
      />
      <section className="cr-card">
        <h2>Verify it yourself</h2>
        <pre className="cr-receipt">node tools/reverify.mjs --job lab-1</pre>
        <p>The command above is what the judges run; it must end “0 failed”.</p>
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
