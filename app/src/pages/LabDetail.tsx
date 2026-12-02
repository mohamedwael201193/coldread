// /lab/:id — the attack lab scoped to the job the attacks actually ran on.
// The job id comes from the lab evidence file (app/src/data/labAttacks.json),
// so this page can only ever describe a job that has a run behind it: any other
// id renders the real 404 page, never the landing page as a stand-in.
import { Link, Navigate, useParams } from 'react-router-dom';
import labData from '../data/labAttacks.json';
import { LabAttacksTable } from './Lab';
import { NotFound } from './NotFound';
import { Tag } from '../components/bits';
import { Banner, BackLink } from '../components/misc';

const JOB_ID = (labData as unknown as { jobId: string | null }).jobId;

export function LabDetail() {
  const { id } = useParams();
  const raw = (id ?? '').trim();
  if (!JOB_ID) return <NotFound />;
  if (raw !== JOB_ID && /^0*\d+$/.test(raw) && BigInt(raw) === BigInt(JOB_ID)) return <Navigate to={`/lab/${JOB_ID}`} replace />;
  if (raw !== JOB_ID) return <NotFound />;
  return (
    <div className="cr-page" data-testid="lab-detail-page">
      <BackLink to="/lab">Attack lab</BackLink>
      <p>
        <Tag kind="LAB" /> <Tag kind="LIVE" />
      </p>
      <h1 className="cr-h1--sm">Attack lab — LAB job #{JOB_ID}</h1>
      <p className="cr-lead--sm">
        The attacks below were sent to this job, one transaction each, with the job's own shortened
        deadlines. Each row states the revert the contract must return and the transaction that returned it.
      </p>
      <Banner kind="info">
        LAB job: Coldread-operated accounts and minute-scale deadlines, so one run covers apply, commit, reveal,
        shortlist and release. The attacks are refused by the same contract code the live jobs use.
      </Banner>
      <LabAttacksTable />
      <p>
        <Link className="cr-btn cr-btn--primary" to={`/job/${JOB_ID}`}>
          <span>Open the LAB job</span>
        </Link>{' '}
        <Link className="cr-btn cr-btn--ghost" to={`/proof/${JOB_ID}`}>
          <span>Read the proof</span>
        </Link>
      </p>
      <p className="cr-fine">
        A17 (wrong-K release) is detected off chain only, by the openers' acks — the chain cannot see inside
        a ciphertext. The <Link to="/lab">attack lab index</Link> lists those ack transactions and the
        key-hash mismatch they flag.
      </p>
    </div>
  );
}
