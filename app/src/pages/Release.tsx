// Release page (/me/release/:appId): the candidate releases K for a
// shortlisted application. K is sealed to every panel member plus the
// employer (each key checked against the pins stored at job creation),
// D_RELEASE is signed in this tab with the throwaway ML-DSA-87 key, and the
// relayer submits release(). Nothing happens unless the candidate clicks.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Hex } from 'viem';
import { listLocalApps, updateLocalApp, vaultKeyFor, type LocalApp } from '../lib/localApps';
import { vaultGet } from '../lib/store';
import { deployed } from '../lib/config';
import { Tag } from '../components/bits';
import { Banner, BackLink } from '../components/misc';
import { Steps, TxProgress, type TxPhase } from '../components/Steps';
import { requestReview } from '../components/SignReviewHost';

const STATUS = ['None', 'Applied', 'Withdrawn', 'Shortlisted', 'Released'];
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function Release() {
  const { appId } = useParams();
  const [app, setApp] = useState<LocalApp | null | undefined>(undefined);
  const [backup, setBackup] = useState<boolean | null>(null);
  const [chain, setChain] = useState<string | null>(null);
  const [words, setWords] = useState('');
  const [phase, setPhase] = useState<TxPhase>('idle');
  const [hash, setHash] = useState('');
  const [block, setBlock] = useState('');
  const [err, setErr] = useState('');
  const [prep, setPrep] = useState('');

  useEffect(() => {
    const found = listLocalApps().find((a) => a.appId.toLowerCase() === (appId ?? '').toLowerCase()) ?? null;
    setApp(found);
    if (found) vaultGet(vaultKeyFor(found.appId)).then((m) => setBackup(!!m)).catch(() => setBackup(false));
    if (found && found.mode === 'LIVE' && deployed) {
      import('../lib/applicantOps').then((o) => o.chainApp(found.appId)).then((c) => {
        setChain(STATUS[c.status] ?? 'Unknown');
        if (STATUS[c.status] && STATUS[c.status] !== found.status) updateLocalApp(found.appId, { status: STATUS[c.status] as LocalApp['status'] });
      }).catch(() => setChain(null));
    }
  }, [appId]);

  const status = chain ?? app?.status;

  const release = async () => {
    if (!app) return;
    setErr(''); setHash(''); setBlock('');
    try {
      const [{ planRelease, sendRelease }, kd] = await Promise.all([import('../lib/applicantOps'), import('../lib/keyderive')]);
      let masterHex = await vaultGet(vaultKeyFor(app.appId));
      const master = masterHex ? kd.masterFromHex(masterHex) : kd.wordsToMaster(words.trim());
      masterHex = null;
      setPrep('Sealing your key to the panel and the employer, checking every key against the job pins…');
      const plan = await planRelease(app.appId as Hex, BigInt(app.jobId), master);
      setPrep('');
      const ok = await requestReview({
        title: 'Release your name to this job',
        rows: [
          ['Application', app.appId],
          ['Sealed to', `${plan.recipients - 1} panel members and the employer (ML-KEM-1024 + X25519)`],
          ['Envelope', `${plan.envelope.length.toLocaleString('en-US')} bytes, hash ${plan.envHash.slice(0, 18)}…`],
          ['Window closes', new Date(Number(plan.revealDeadline) * 1000).toUTCString()],
          ['Signed with', 'your throwaway ML-DSA-87 key, in this tab'],
        ],
        raw: `D_RELEASE ${plan.digest}`,
        approveLabel: 'Sign and release',
      });
      if (!ok) return;
      setPhase('signing');
      const r = await sendRelease(app.appId as Hex, master, plan, (tx) => { setHash(tx); setPhase('relaying'); });
      setBlock(r.block.toLocaleString('en-US'));
      setPhase('mined');
      updateLocalApp(app.appId, { status: 'Released' });
      setChain('Released');
    } catch (e) { setPrep(''); setErr(errText(e)); setPhase('failed'); }
  };

  return (
    <div className="cr-page" data-testid="release-page">
      <BackLink to="/me">My applications</BackLink>
      <h1 className="cr-h1--sm">Release my name</h1>
      {app === undefined && <p className="cr-lead--sm">Looking up the application in this browser…</p>}
      {app === null && (
        <>
          <p className="cr-lead--sm">No application with id {appId} in this browser.</p>
          <Banner kind="info">Applications live only in the browser that made them. Open this page in the browser you applied from.</Banner>
          <Link className="cr-btn cr-btn--ghost" to="/me"><span>Back to My applications</span></Link>
        </>
      )}
      {app && (
        <>
          <p className="cr-lead--sm">
            Application <span className="cr-mono">{app.appId.slice(0, 18)}…</span> · Job {app.jobId} · {status}{' '}
            {app.mode === 'LAB' ? <Tag kind="LAB" /> : <Tag kind="LIVE" />}
          </p>
          <Steps label="Release" steps={[
            { label: 'Shortlisted', state: status === 'Shortlisted' || status === 'Released' ? 'done' : 'todo', detail: chain ? 'read from the contract' : undefined },
            { label: 'Sealed and signed', state: phase === 'mined' || status === 'Released' ? 'done' : phase === 'failed' ? 'error' : status === 'Shortlisted' ? 'active' : 'todo' },
            { label: 'Released on chain', state: status === 'Released' ? 'done' : 'todo', detail: block ? `block ${block}` : undefined },
          ]} />
          <section className="cr-card">
            <h2>What releasing does</h2>
            <p>Your identity is locked under a key K that only you hold. Releasing seals K to the panel members and the employer, each to the ML-KEM-1024 key pinned when the job was created, and signs the release on chain. Only then can they open your name. Everyone not shortlisted is never revealed.</p>
            <dl className="cr-review__rows">
              <div><dt>Throwaway address</dt><dd className="cr-mono">{app.applicant}</dd></div>
              <div><dt>kCommit</dt><dd className="cr-mono">{app.kCommit}</dd></div>
              <div><dt>Recovery backup</dt><dd>{backup === null ? 'Checking this browser’s vault…' : backup ? 'Found in this browser’s encrypted vault.' : 'Not in this browser. Type your 24 recovery words below.'}</dd></div>
            </dl>
          </section>
          {status !== 'Shortlisted' && status !== 'Released' && (
            <Banner kind="info">This application is {status}, not Shortlisted. Only a shortlisted application can release, and a shortlisted candidate who does nothing is never revealed.</Banner>
          )}
          {status === 'Released' && phase !== 'mined' && <Banner kind="info">Your key is already released for this application.</Banner>}
          {(status === 'Shortlisted' || phase === 'mined') && app.mode === 'LIVE' && deployed && (
            <section className="cr-card" data-testid="release-action">
              <h2>Release</h2>
              {backup === false && (
                <label className="cr-field">Your 24 recovery words<textarea rows={3} value={words} onChange={(e) => setWords(e.target.value)} autoComplete="off" spellCheck={false} /></label>
              )}
              <button className="cr-btn cr-btn--primary" onClick={() => void release()} disabled={phase === 'signing' || phase === 'relaying' || (backup === false && words.trim().split(/\s+/).length !== 24)} data-testid="release-btn">
                <span>{phase === 'signing' || phase === 'relaying' ? 'Releasing…' : 'Seal and release my name'}</span>
              </button>
              {prep && <p className="cr-fine" role="status">{prep}</p>}
              <TxProgress phase={phase} hash={hash} block={block} error={err} signer="your throwaway key" />
            </section>
          )}
          {err && phase !== 'failed' && <p className="cr-err">{err}</p>}
          <p className="cr-fine">Keep your 24 recovery words: they are the only way to release from another browser.</p>
        </>
      )}
    </div>
  );
}
