// /me — the candidate's local applications (IndexedDB vault + localStorage
// records). LIVE status from the contract when deployed, LAB status locally.
// Release appears only when Shortlisted and inside the window; Withdraw
// while open; Delete local secrets crypto-shreds the master.
import { useEffect, useState } from 'react';
import type { Hex } from 'viem';
import { deployed } from '../lib/config';
import { Link } from 'react-router-dom';
import { deleteLocalApp, listLocalApps, updateLocalApp, vaultKeyFor } from '../lib/localApps';
import { vaultDel, vaultGet } from '../lib/store';
import { Tag } from '../components/bits';
import { Banner, TxLink } from '../components/misc';

/** A stored ISO time, shown in the reader's own time zone. */
const fmtWhen = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
};

export function Me() {
  const [apps, setApps] = useState(listLocalApps);
  const [msg, setMsg] = useState('');
  const [passed, setPassed] = useState<Record<string, true>>({});
  const refresh = () => setApps(listLocalApps());

  // LIVE status comes from the contract on every visit; the local record only caches it.
  useEffect(() => {
    if (!deployed) return;
    const live = listLocalApps().filter((a) => a.mode === 'LIVE');
    if (!live.length) return;
    const names = ['None', 'Applied', 'Withdrawn', 'Shortlisted', 'Released'] as const;
    Promise.all([import('../lib/applicantOps'), import('../lib/jobOps')]).then(async ([o, j]) => {
      const shut: Record<string, true> = {};
      for (const a of live) {
        try {
          const c = await o.chainApp(a.appId);
          const st = names[c.status];
          if (st && st !== 'None' && st !== a.status) updateLocalApp(a.appId, { status: st });
          // An application still 'Applied' after the shortlist is on chain was not picked.
          if (st === 'Applied' && (await j.loadJob(c.jobId)).committed) shut[a.appId] = true;
        } catch { /* keep the cached status */ }
      }
      setPassed(shut);
      setApps(listLocalApps());
    }).catch(() => {});
  }, []);

  const [busy, setBusy] = useState('');
  const withdraw = async (appId: string) => {
    const a = listLocalApps().find((x) => x.appId === appId);
    if (!a) return;
    if (a.mode === 'LAB') {
      updateLocalApp(appId as never, { status: 'Withdrawn' });
      setMsg(`LAB application ${appId.slice(0, 10)}… withdrawn locally (LAB makes no chain call).`);
      refresh();
      return;
    }
    setBusy(appId); setMsg('');
    try {
      const [{ withdrawApp }, kd] = await Promise.all([import('../lib/applicantOps'), import('../lib/keyderive')]);
      const hex = await vaultGet(vaultKeyFor(appId as never));
      if (!hex) throw new Error('No key for this application in this browser.');
      const r = await withdrawApp(appId as Hex, kd.masterFromHex(hex));
      updateLocalApp(appId as never, { status: 'Withdrawn' });
      setMsg(`Withdrawn on chain at block ${r.block.toLocaleString('en-US')} (tx ${r.tx}). Your sealed work stays sealed and your name is never revealable.`);
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(''); refresh(); }
  };

  const shred = async (appId: string) => {
    await vaultDel(vaultKeyFor(appId as never));
    deleteLocalApp(appId as never);
    setMsg('Local secrets deleted. Destroying the master makes the identity ciphertext unreadable forever (crypto-shredding).');
    refresh();
  };

  const restoreCheck = async (appId: string) => {
    const master = await vaultGet(vaultKeyFor(appId as never));
    setMsg(master ? 'Recovery words backup found in this browser’s encrypted vault.' : 'No local backup in this browser — use your 24 recovery words.');
  };

  return (
    <div className="cr-page" data-testid="me-page">
      <h1 className="cr-h1--sm">My applications</h1>
      <p className="cr-lead--sm">Applications made in this browser. Your master keys never leave this browser’s encrypted vault.</p>
      {msg && <Banner kind="info">{msg}</Banner>}
      {apps.length === 0 && (
        <section className="cr-empty" data-testid="me-empty">
          <span className="cr-empty__icon" aria-hidden>
            <svg viewBox="0 0 48 48" width="44" height="44"><rect x="5" y="11" width="38" height="27" rx="4" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M5 14l19 14 19-14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" /></svg>
          </span>
          <h2>No applications in this browser yet</h2>
          <p>When you apply, the sealed application and its keys stay here. Nothing is uploaded until you release your name.</p>
          <div className="cr-empty__actions">
            <Link className="cr-btn cr-btn--primary cr-btn--sm" to="/apply/lab-1"><span>Apply cold — LAB</span></Link>
            <Link className="cr-btn cr-btn--ghost cr-btn--sm" to="/jobs"><span>Browse jobs</span></Link>
          </div>
        </section>
      )}
      <ul className="cr-jobs">
        {apps.map((a) => (
          <li key={a.appId} className="cr-jobcard">
            <div>
              <h2 className="cr-mono">{a.appId.slice(0, 18)}…</h2>
              <p>Job {a.jobId} · {passed[a.appId] ? 'Not shortlisted: the shortlist is on chain and your name stays sealed' : a.status} {a.mode === 'LAB' ? <Tag kind="LAB" /> : <Tag kind="LIVE" />}</p>
              <p className="cr-mono">applicant {a.applicant}<br />applied {fmtWhen(a.createdAt)}</p>
              {(a.fundTx || a.registerTx || a.tx) && (
                <p className="cr-mono" data-testid="me-txs">
                  {a.fundTx && <>funding <TxLink hash={a.fundTx} /><br /></>}
                  {a.registerTx && <>key registration <TxLink hash={a.registerTx} /><br /></>}
                  {a.tx && <>application <TxLink hash={a.tx} /></>}
                </p>
              )}
            </div>
            <div className="cr-jobcard__end">
              {a.status === 'Shortlisted' && (
                <Link className="cr-btn cr-btn--primary cr-btn--sm" to={`/me/release/${a.appId}`}><span>Release my name</span></Link>
              )}
              {a.status === 'Applied' && !passed[a.appId] && (
                <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => void withdraw(a.appId)} disabled={!!busy}>{busy === a.appId ? 'Withdrawing…' : 'Withdraw'}</button>
              )}
              <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => restoreCheck(a.appId)}>Check my backup</button>
              <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => shred(a.appId)}>Delete local secrets</button>
            </div>
          </li>
        ))}
      </ul>
      <p className="cr-fine">
        Release appears only when an application is Shortlisted and inside the reveal window, and it builds an
        envelope for all panel members plus the employer (n+1 recipients). A shortlisted candidate who does
        nothing is never revealed — that is consent, not a bug.
      </p>
    </div>
  );
}
