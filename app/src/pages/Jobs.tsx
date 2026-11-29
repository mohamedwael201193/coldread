// Jobs list (LIVE from the API when it answers, else the recorded snapshot).
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchJobs } from '../lib/api';
import { deployed } from '../lib/config';
import { SNAPSHOT, snapshotLabel } from '../lib/ledger';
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
  const jobs = q.data ?? SNAPSHOT.jobs;
  const live = !!q.data;
  const done = { sample: false, apply: false, verify: false };
  const doneCount = Object.values(done).filter(Boolean).length;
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
            <h3>Try the LAB apply flow</h3>
            <p>Make a throwaway key in this browser, seal a demo application, get a LAB receipt. Nothing leaves this tab.</p>
            <Link className="cr-btn cr-btn--primary cr-btn--sm" to="/apply/lab-1"><span>Apply cold — LAB</span></Link>
          </div>
          <div className="cr-start__step">
            <span className="cr-start__n">2</span>
            <h3>Read a proof page</h3>
            <p>Timeline, shortlist, releases and the never-revealed table — each row with a block number.</p>
            <Link className="cr-btn cr-btn--ghost cr-btn--sm" to="/proof/lab-1"><span>Read the proof</span></Link>
          </div>
          <div className="cr-start__step">
            <span className="cr-start__n">3</span>
            <h3>Check the judges page</h3>
            <p>Requirements, claim-to-tx table, reverify output and the honest limits, in one place.</p>
            <Link className="cr-btn cr-btn--ghost cr-btn--sm" to="/judges"><span>For judges</span></Link>
          </div>
        </div>
      </section>

      {q.isError && (
        <Banner kind="warn">
          The jobs API did not answer — showing the recorded snapshot from {SNAPSHOT.capturedAt}. {snapshotLabel(SNAPSHOT)}
        </Banner>
      )}
      {/* No skeleton here, ever: the snapshot list below renders instantly
          on mount, and live data swaps in silently when it arrives. A
          loading card above real content is a loading state on navigation,
          and navigation must be instant (standing UX rule 2026-11-29). */}
      <ul className="cr-jobs" data-testid="jobs-list">
        {jobs.map((j) => (
          <li key={j.jobId} className="cr-jobcard">
            <div>
              <h2><Link to={`/job/${j.jobId}`}>{j.title}</Link></h2>
              <p className="cr-mono">{j.label} · {j.state} · {`panel: ${j.k} of ${j.n}`} · cap {j.maxShortlist}</p>
              <p>{j.applicationCount} applications · {j.activeCount} active · fee: {j.fee}</p>
            </div>
            <div className="cr-jobcard__end">
              <Tag kind={live ? 'LIVE' : j.label === 'LAB' ? 'LAB' : 'SNAPSHOT'} />
              <Link className="cr-btn cr-btn--primary cr-btn--sm" to={`/apply/${j.jobId}`}><span>Apply</span></Link>
            </div>
          </li>
        ))}
      </ul>
      {jobs.length === 0 && (
        <Banner kind="info">No jobs listed yet. The first job appears here once the contract is deployed and a job is created.</Banner>
      )}
    </div>
  );
}
