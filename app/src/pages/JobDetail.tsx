// Public job page: description, rubric, fee wording exactly as in meta.fee,
// panel with registration and independence signals, deadlines, state, Apply button.
import { Link, useParams } from 'react-router-dom';
import { LAB_JOB, SNAPSHOT, feeLine, normalizeJobId } from '../lib/ledger';
import { Tag } from '../components/bits';
import { Banner, BackLink } from '../components/misc';
import { useLiveJobs, type LiveJob } from '../lib/live';
import { addrUrl, TITLE_NOTES } from '../lib/config';
import { useJobDoc } from '../lib/jobMeta';

const when = (unix: number) => new Date(unix * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

function LiveJobView({ j }: { j: LiveJob }) {
  const open = j.state === 'Open' && j.applyDeadline * 1000 > Date.now();
  const doc = useJobDoc(BigInt(j.jobId)).data;
  return (
    <div className="cr-page" data-testid="job-page">
      <BackLink to="/jobs">Jobs</BackLink>
      <p><Tag kind="LIVE" /></p>
      <h1 className="cr-h1--sm">{doc?.title ?? `On-chain job #${j.jobId}`}</h1>
      {doc?.title && TITLE_NOTES[String(j.jobId)] && <p className="cr-fine" data-testid="title-note">{TITLE_NOTES[String(j.jobId)]}</p>}
      {doc?.description && <p className="cr-lead--sm" data-testid="job-description">{doc.description}</p>}
      <p className="cr-fine">Job #{j.jobId} · state {j.state} · read from the contract on this visit.{doc ? ' The text above is the job meta; its keccak256 hash is pinned on chain and checked before it is shown.' : ' This job pins a meta hash; its text carries no title.'}</p>
      {doc?.skillsSchema && doc.skillsSchema.length > 0 && (
        <section className="cr-card" data-testid="job-questions">
          <h2>What you answer (sealed to the panel)</h2>
          <ol>{doc.skillsSchema.map((q) => <li key={q.id}>{q.label}</li>)}</ol>
          {doc.rubric && <p className="cr-fine">Scored on: {doc.rubric.map((r) => `${r.label} (0 to ${r.max})`).join(', ')}.</p>}
        </section>
      )}
      <div className="cr-jobgrid">
        <section>
          <h2>Counts on chain</h2>
          <ul className="cr-chips">
            <li><b>{j.applicationCount}</b> application{j.applicationCount === 1 ? '' : 's'}</li>
            <li><b>{j.activeCount}</b> active</li>
            <li><b>{j.commitCount}</b> score commit{j.commitCount === 1 ? '' : 's'}</li>
            <li><b>{j.revealCount}</b> reveal{j.revealCount === 1 ? '' : 's'}</li>
            <li><b>{j.shortlistCount}</b> shortlisted</li>
          </ul>
          <h2>Rules pinned at creation</h2>
          <p>Panel {j.k} of {j.n} must sign the shortlist. Shortlist cap {j.maxShortlist}. Minimum applicants {j.minApplicants}. Maximum applications {j.maxApplications}. Created at block {j.createdBlock.toLocaleString('en-US')}.</p>
          <p><Link to={`/proof/${j.jobId}`}>Proof page for this job</Link></p>
        </section>
        <aside>
          <h2>Panel</h2>
          <ul>{j.panel.map((a) => (<li key={a} className="cr-mono"><a href={addrUrl(a)}>{a}</a></li>))}</ul>
          <h2>Deadlines</h2>
          <p className="cr-mono">Apply by {when(j.applyDeadline)}<br />Review by {when(j.reviewDeadline)}</p>
          {open ? (
            <Link className="cr-btn cr-btn--primary" to={`/apply/${j.jobId}`}><span>Apply cold</span></Link>
          ) : (
            <Banner kind="info">Applications are closed for this job ({j.state}, apply deadline {when(j.applyDeadline)}).</Banner>
          )}
          <p className="cr-fine">Names unlock only after the shortlist is signed on chain. You decide whether to release.</p>
        </aside>
      </div>
    </div>
  );
}

export function JobDetail() {
  const { id } = useParams();
  const isLab = normalizeJobId(id) === 'lab-1';
  const live = useLiveJobs();
  if (!isLab) {
    const found = live.data?.jobs.find((x) => String(x.jobId) === (id ?? '').trim());
    if (found) return <LiveJobView j={found} />;
    return (
      <div className="cr-page" data-testid="job-page">
        <BackLink to="/jobs">Jobs</BackLink>
        <h1 className="cr-h1--sm">Job {id}</h1>
        <Banner kind="info">
          {live.isLoading ? 'Reading the contract…' : live.isError ? 'The chain read did not answer, so this job cannot be shown right now.' : `No job with id ${id} exists on chain.`}
        </Banner>
        <Link className="cr-btn cr-btn--primary" to="/jobs"><span>All jobs</span></Link>
      </div>
    );
  }
  const j = LAB_JOB;
  return (
    <div className="cr-page" data-testid="job-page">
      <BackLink to="/jobs">Jobs</BackLink>
      <p><Tag kind="LAB" /> <Tag kind="SNAPSHOT" title={`Recorded snapshot · ${SNAPSHOT.capturedAt}`} /></p>
      <h1 className="cr-h1--sm">{j.title}</h1>
      <p className="cr-lead--sm">{j.description}</p>
      <div className="cr-jobgrid">
        <section>
          <h2>What the panel scores</h2>
          <ul className="cr-rubric">
            {j.rubric.map((r) => (
              <li key={r.id}><strong>{r.label}</strong> — 0–{r.max} points</li>
            ))}
          </ul>
          <h2>What you write (Part 1 — the panel sees this)</h2>
          <ul>
            {j.skillsSchema.map((q) => (
              <li key={q.id}>{q.label} <span className="cr-mono">max {q.maxChars} chars</span></li>
            ))}
          </ul>
          <h2>Who you are (Part 2 — locked until you release)</h2>
          <p>Fields: {j.identityFields.join(', ')}. {j.identityWhy}</p>
          <h2>Fee</h2>
          <p>Fee: {feeLine(j.fee)} · payer: {j.fee.payer}</p>
        </section>
        <aside>
          <h2>Panel</h2>
          <ul>
            {j.panel.map((p) => (
              <li key={p.address} className="cr-mono">{p.handle}<br />{p.address}</li>
            ))}
          </ul>
          <p>Threshold: 2 of 3 must sign the shortlist. Shortlist cap: {j.maxShortlist}. Minimum applicants: {j.minApplicants}.</p>
          <h2>Deadlines</h2>
          <p className="cr-mono">Apply by {j.timing.applyDeadline}<br />Review by {j.timing.reviewDeadline}<br />Score commit window {j.timing.scoreCommitWindowS}s · Reveal window {j.timing.revealWindowS}s</p>
          <p>Reviewers delete decrypted skills after {j.retention}.</p>
          <Link className="cr-btn cr-btn--primary" to={`/apply/${j.jobId}`}><span>Apply cold</span></Link>
          <p className="cr-fine">Names unlock only after the shortlist is signed on chain. You decide whether to release.</p>
        </aside>
      </div>
    </div>
  );
}
