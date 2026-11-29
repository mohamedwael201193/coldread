// Public job page: description, rubric, fee wording exactly as in meta.fee,
// panel with registration and independence signals, deadlines, state, Apply button.
import { Link, useParams } from 'react-router-dom';
import { LAB_JOB, SNAPSHOT, feeLine, normalizeJobId } from '../lib/ledger';
import { Tag } from '../components/bits';
import { Banner, BackLink } from '../components/misc';

export function JobDetail() {
  const { id } = useParams();
  const isLab = normalizeJobId(id) === 'lab-1';
  if (!isLab) {
    return (
      <div className="cr-page" data-testid="job-page">
        <BackLink to="/jobs">Jobs</BackLink>
        <h1 className="cr-h1--sm">Job {id} not found here yet</h1>
        <Banner kind="info">
          Live jobs appear once the contract is deployed. The LAB demo job is open now.
        </Banner>
        <Link className="cr-btn cr-btn--primary" to="/job/lab-1"><span>Open the LAB demo job</span></Link>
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
