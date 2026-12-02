// Jobs list (LIVE from the API when it answers, else the recorded snapshot).
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useJobDoc } from '../lib/jobMeta';
import { fetchJobs } from '../lib/api';
import { deployed, isArchivedJob, OPEN_JOB_ID, SHOWCASE_JOB_ID } from '../lib/config';
import { SNAPSHOT, snapshotLabel } from '../lib/ledger';
import { localAppCountForJob, readStartProgress, type StartProgress } from '../lib/progress';
import { Tag } from '../components/bits';
import { Banner } from '../components/misc';

export function Jobs() {
  // No live jobs can exist before the contract is deployed, so do not even
  // ask the API until then: a failed fetch logs a browser network error on
  // every page load, and the snapshot is the correct source meanwhile.
  const q = useQuery({
    queryKey: ['jobs'],
    queryFn: fetchJobs,
    enabled: deployed,
    retry: 1,
    staleTime: 60_000,
  });
  const allJobs = q.data ? [...SNAPSHOT.jobs, ...q.data] : SNAPSHOT.jobs;
  const [showArchived, setShowArchived] = useState(false);
  const archivedCount = allJobs.filter((j) => isArchivedJob(j.jobId)).length;
  const jobs = showArchived ? allJobs : allJobs.filter((j) => !isArchivedJob(j.jobId));
  const live = !!q.data;
  // START HERE progress reads the SAME local store the apply flow writes
  // (progress.ts): step 1 is done when a sealed application exists in this
  // browser; steps 2–3 were marked when their pages were visited. Re-read
  // on every mount and whenever this tab's store changes, so coming back
  // from an apply shows the new count without a reload.
  const [progress, setProgress] = useState<StartProgress>(() => readStartProgress());
  useEffect(() => {
    const refresh = () => setProgress(readStartProgress());
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  const doneCount = progress.doneCount;
  return (
    <div className="cr-page" data-testid="jobs-page">
      <h1 className="cr-h1--sm">Jobs</h1>
      <p className="cr-lead--sm">Open jobs, judged cold. Names unlock only after the shortlist is signed on chain.</p>

      <section className="cr-start" data-testid="start-here">
        <p className="cr-start__k">START HERE · {doneCount} OF 3 DONE</p>
        <h2>Three steps, about two minutes</h2>
        <div className="cr-start__grid">
          <div className="cr-start__step">
            <span className="cr-start__n">1</span>
            <h3>Apply to the open job</h3>
            {progress.apply && <span className="cr-start__done">✓ Done — application sealed in this browser</span>}
            <p>No wallet needed: the page makes a throwaway key, seals your answers to the panel and puts the application on chain. Or try it locally first.</p>
            <Link className="cr-btn cr-btn--primary cr-btn--sm" to={`/apply/${OPEN_JOB_ID}`}><span>Apply to job #{OPEN_JOB_ID}</span></Link>
            <Link className="cr-btn cr-btn--ghost cr-btn--sm" to="/apply/lab-1"><span>Apply cold — LAB</span></Link>
          </div>
          <div className="cr-start__step">
            <span className="cr-start__n">2</span>
            <h3>Read a proof page</h3>
            {progress.proof && <span className="cr-start__done">✓ Done — proof page visited</span>}
            <p>A full round run from QoreX wallets: every step and transaction, read from the contract, each with its block.</p>
            <Link className="cr-btn cr-btn--ghost cr-btn--sm" to={`/proof/${SHOWCASE_JOB_ID}`}><span>Proof of job #{SHOWCASE_JOB_ID}</span></Link>
          </div>
          <div className="cr-start__step">
            <span className="cr-start__n">3</span>
            <h3>Check the judges page</h3>
            {progress.judges && <span className="cr-start__done">✓ Done — judges page visited</span>}
            <p>Requirements, claim-to-tx table, reverify output and the honest limits, in one place.</p>
            <Link className="cr-btn cr-btn--ghost cr-btn--sm" to="/judges"><span>For judges</span></Link>
          </div>
        </div>
      </section>

      {q.isError && (
        <Banner kind="warn">
          The chain read for the jobs list failed — showing the recorded snapshot from {SNAPSHOT.capturedAt}. {snapshotLabel(SNAPSHOT)}
        </Banner>
      )}
      {/* No skeleton here, ever: the snapshot list below renders instantly
          on mount, and live data swaps in silently when it arrives. A
          loading card above real content is a loading state on navigation,
          and navigation must be instant (standing UX rule 2026-11-29). */}
      {archivedCount > 0 && (
        <p className="cr-fine" data-testid="archive-toggle">
          <label>
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />{' '}
            Show {archivedCount} archived job{archivedCount === 1 ? '' : 's'} (early smoke and test runs, and the inbox-key check #22). They stay on chain and open by link.
          </label>
        </p>
      )}
      <ul className="cr-jobs" data-testid="jobs-list">
        {jobs.map((j) => {
          // LAB counts come from the SAME local store the apply flow writes
          // (progress.ts), split honestly from the on-chain count: the
          // snapshot's applicationCount is what is on chain (0 until the
          // contract is deployed); the local figure is LAB-only, sealed in
          // this browser, and labelled so — never added into the on-chain
          // number. Live jobs keep the plain on-chain line.
          const local = localAppCountForJob(j.jobId);
          return (
          <li key={j.jobId} className="cr-jobcard">
            <div>
              <h2><Link to={`/job/${j.jobId}`}><JobTitle id={String(j.jobId)} fallback={j.title} /></Link></h2>
              <p className="cr-mono">{j.label} · {j.state} · {`panel: ${j.k} of ${j.n}`} · cap {j.maxShortlist}</p>
              {j.label === 'LAB' ? (
                <ul className="cr-chips">
                  <li><b>{j.applicationCount}</b> on-chain application{j.applicationCount === 1 ? '' : 's'}</li>
                  <li><b>{local}</b> local application{local === 1 ? '' : 's'} <span className="cr-chips__note">(LAB, not on chain yet)</span></li>
                  <li><b>{j.activeCount}</b> active</li>
                </ul>
              ) : (
                <ul className="cr-chips">
                  <li><b>{j.applicationCount}</b> application{j.applicationCount === 1 ? '' : 's'}</li>
                  <li><b>{j.activeCount}</b> active</li>
                </ul>
              )}
              <p className="cr-jobcard__fee">Fee: {j.fee}</p>
            </div>
            <div className="cr-jobcard__end">
              <Tag kind={j.label === 'LAB' ? 'LAB' : live ? 'LIVE' : 'SNAPSHOT'} />
              {j.label === 'LAB' || (j.state === 'Open' && j.applyDeadline * 1000 > Date.now()) ? (
                <Link className="cr-btn cr-btn--primary cr-btn--sm" to={`/apply/${j.jobId}`}><span>Apply</span></Link>
              ) : (
                <span className="cr-chips__note" data-testid="job-closed">
                  {j.state === 'Expired' || j.applyDeadline * 1000 <= Date.now()
                    ? 'Closed: the apply deadline has passed'
                    : `Closed: the job is ${j.state}`}
                </span>
              )}
            </div>
          </li>
          );
        })}
      </ul>
      {jobs.length === 0 && (
        <Banner kind="info">No jobs listed yet. The first job appears here once a job is created on the deployed contract.</Banner>
      )}
    </div>
  );
}

/** A live job's title from its pinned meta; the plain fallback until it loads or when the meta has none. */
function JobTitle({ id, fallback }: { id: string; fallback: string }) {
  const doc = useJobDoc(/^\d+$/.test(id) ? BigInt(id) : null).data;
  return <>{doc?.title ? `${doc.title} · #${id}` : fallback}</>;
}
