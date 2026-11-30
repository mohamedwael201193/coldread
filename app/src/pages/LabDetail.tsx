// /lab/:id — attack-lab detail for one LAB job.
// The app has exactly one LAB job (lab-1, from the recorded snapshot).
// Its detail page is the attack plan for that job: the same 22 planned
// attacks the /lab index lists (shared LabAttacksTable, one source), scoped
// to the job, with links to the job and its proof page. No mined tx is
// claimed anywhere: every attack is planned until the lab actually mines it.
// A zero-padded id (lab-01) resolves to the same job; any other id has no
// lab run behind it and renders the real 404 page — never the landing page
// as a stand-in.
import { Link, Navigate, useParams } from 'react-router-dom';
import { LAB_JOB, SNAPSHOT, normalizeJobId } from '../lib/ledger';
import { LabAttacksTable } from './Lab';
import { NotFound } from './NotFound';
import { Tag } from '../components/bits';
import { Banner, BackLink } from '../components/misc';

export function LabDetail() {
  const { id } = useParams();
  // /lab/1 and /lab/01 are the demo job's short names.
  if (/^0*1$/.test((id ?? '').trim())) return <Navigate to={`/lab/${LAB_JOB.jobId}`} replace />;
  if (normalizeJobId(id) !== LAB_JOB.jobId) return <NotFound />;
  const j = LAB_JOB;
  return (
    <div className="cr-page" data-testid="lab-detail-page">
      <BackLink to="/lab">Attack lab</BackLink>
      <p><Tag kind="LAB" /> <Tag kind="SNAPSHOT" title={`Recorded snapshot · ${SNAPSHOT.capturedAt}`} /></p>
      <h1 className="cr-h1--sm">Attack lab — {j.title}</h1>
      <p className="cr-lead--sm">
        The attack plan for the LAB demo job: 22 planned attacks, each with the revert the contract must
        return. No row claims a mined transaction — no attack has been run on chain yet, so every row is
        planned.
      </p>
      <Banner kind="info">
        The contract is deployed on the testnet. None of the 22 attacks has been mined yet, so every row below
        is still planned. Each row states the revert the contract must return, and it will show a mined
        transaction only after the lab actually mines it.
      </Banner>
      <LabAttacksTable />
      <p>
        <Link className="cr-btn cr-btn--primary" to={`/job/${j.jobId}`}><span>Open the LAB demo job</span></Link>{' '}
        <Link className="cr-btn cr-btn--ghost" to={`/proof/${j.jobId}`}><span>Read the proof</span></Link>
      </p>
      <p className="cr-fine">
        The wrong-K release (A17) is detected off chain only, by the openers’ acks — the chain cannot see
        inside a ciphertext. That limit is stated on the <Link to="/proof/lab-1">proof page</Link>, not hidden.
      </p>
    </div>
  );
}
