// Release page (/me/release/:appId) — the candidate releases K for a
// shortlisted application (plan §2.8): K is sealed to all panel members
// plus the employer, D_RELEASE is signed, anyone submits release().
//
// F-10 (Round 1, still open in J2 Round 2): this route did not exist —
// the link in Me.tsx landed on the landing page through the catch-all.
// This page is real: it finds the local application, verifies the
// recovery backup is in this browser's vault, and states the release
// state honestly. Today the contract is not deployed, so no shortlist can
// be committed on chain and no release can be submitted — the page says
// exactly that, with what release will do once the contract is live.
// It never pretends a release happened.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { listLocalApps, vaultKeyFor, type LocalApp } from '../lib/localApps';
import { vaultGet } from '../lib/store';
import { deployed } from '../lib/config';
import { Tag } from '../components/bits';
import { Banner, BackLink } from '../components/misc';

export function Release() {
  const { appId } = useParams();
  const [app, setApp] = useState<LocalApp | null | undefined>(undefined);
  const [backup, setBackup] = useState<boolean | null>(null);
  useEffect(() => {
    const found = listLocalApps().find((a) => a.appId.toLowerCase() === (appId ?? '').toLowerCase()) ?? null;
    setApp(found);
    if (found) {
      vaultGet(vaultKeyFor(found.appId)).then((m) => setBackup(!!m)).catch(() => setBackup(false));
    }
  }, [appId]);

  return (
    <div className="cr-page" data-testid="release-page">
      <BackLink to="/me">My applications</BackLink>
      <h1 className="cr-h1--sm">Release my name</h1>
      {app === undefined && <p className="cr-lead--sm">Looking up the application in this browser…</p>}
      {app === null && (
        <>
          <p className="cr-lead--sm">No application with id {appId} in this browser.</p>
          <Banner kind="info">
            Applications live only in the browser that made them. If you applied in another browser or
            deleted local secrets, this browser cannot release that application — use your 24 recovery
            words in the browser that holds the vault.
          </Banner>
          <Link className="cr-btn cr-btn--ghost" to="/me"><span>Back to My applications</span></Link>
        </>
      )}
      {app && (
        <>
          <p className="cr-lead--sm">
            Application <span className="cr-mono">{app.appId}</span> · Job {app.jobId} · {app.status}{' '}
            {app.mode === 'LAB' ? <Tag kind="LAB" /> : <Tag kind="LIVE" />}
          </p>
          <section className="cr-card">
            <h2>What releasing does</h2>
            <p>
              Releasing seals K — the key that locks your identity — to the panel members and the
              employer, and signs the release on chain. Only then can they open who you are. Everyone
              who is not shortlisted is never revealed: their K never leaves their device.
            </p>
            <dl className="cr-review__rows">
              <div><dt>Throwaway address</dt><dd className="cr-mono">{app.applicant}</dd></div>
              <div><dt>kCommit</dt><dd className="cr-mono">{app.kCommit}</dd></div>
              <div><dt>Identity hash</dt><dd className="cr-mono">{app.identityHash}</dd></div>
              <div><dt>Recovery backup</dt><dd>{backup === null ? 'Checking this browser’s vault…' : backup ? 'Found in this browser’s encrypted vault.' : 'Not found in this browser — use your 24 recovery words.'}</dd></div>
            </dl>
          </section>
          {app.status !== 'Shortlisted' && (
            <Banner kind="info">
              This application is {app.status}, not Shortlisted. Only a shortlisted application can
              release — and a shortlisted candidate who does nothing is never revealed. That is
              consent, not a bug.
            </Banner>
          )}
          {app.status === 'Shortlisted' && !deployed && (
            <Banner kind="info">
              Release is not available in this build — no contract address is configured, so no shortlist can be
              committed on chain and no release can be submitted. Once a contract is configured and
              this job’s shortlist is committed, this page submits the release: seal K to the panel
              plus the employer, sign it, send it through the relayer.
            </Banner>
          )}
          {app.status === 'Shortlisted' && deployed && (
            <Banner kind="warn">
              The contract is deployed and this application is shortlisted. The release submit step
              lands with the contract deployment — this page will seal K and sign the release here.
            </Banner>
          )}
          <p className="cr-fine">
            Keep your 24 recovery words — they are the only way to release your name if this
            browser’s vault is lost. Releasing is your choice, after the shortlist is signed.
          </p>
        </>
      )}
    </div>
  );
}
