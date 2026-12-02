// Panel desk: review a real job with your own QoreX wallet.
//
// Your seat is found on chain (panelOf). Your seal-key file opens the
// skills envelopes sealed to your ML-KEM-1024 key; identities stay sealed.
// QoreX signs every panel action with your registered ML-DSA-87 key:
// the score commitment, the shortlist, the release ack. The relayer sends
// each call; the contract checks each signature with pqcVerify.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keccak256, type Address, type Hex } from 'viem';
import { Banner } from '../components/misc';
import { Tag } from '../components/bits';
import { Steps, TxProgress, type Step, type TxPhase } from '../components/Steps';
import { requestReview } from '../components/SignReviewHost';
import { connectQorex, useQorexNative, qorexSignDigest, parseSealFile, type QorexAccount, type SealFile } from '../lib/wallet';
import { useLiveJobs } from '../lib/live';
import { useJobDoc } from '../lib/jobMeta';
import { loadJob, openAnswers, openRelease, relay, logsFor, ackOf, CONTRACT, isSet, APP_STATUS, type JobSnapshot } from '../lib/jobOps';
import { digestScoreCommit, digestShortlist, digestAck, scoreCommitHash, scoresRootOf } from '../lib/digests';
import { bytesToHex, hexToBytes } from '../lib/identity';
import { fetchPanelSigs, submitPanelSig, type StoredSig } from '../lib/api';

const errText = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  const hit = /contract would revert: (\w+)/.exec(m);
  return hit ? `The contract refused: ${hit[1]}` : m;
};
const docBytes = (jobId: bigint, memberIdx: number, doc: unknown) =>
  new TextEncoder().encode(JSON.stringify({ v: 1, jobId: String(jobId), memberIdx, doc }));
const lsKey = (j: bigint, i: number) => `coldread-wallet-review/${j}/${i}`;
const DEFAULT_RUBRIC = [
  { id: 'c1', label: 'Clarity of the plan', max: 10 },
  { id: 'c2', label: 'Fit to the brief', max: 10 },
  { id: 'c3', label: 'Feasibility', max: 10 },
];
const asc = (a: Hex, b: Hex) => (BigInt(a) < BigInt(b) ? -1 : 1);

export function Panel() {
  const [params, setParams] = useSearchParams();
  const [acct, setAcct] = useState<QorexAccount | null>(null);
  const [connErr, setConnErr] = useState('');
  const live = useLiveJobs();
  const seats = useMemo(() => {
    if (!acct || !live.data) return [];
    return live.data.jobs
      .map((j) => ({ jobId: j.jobId, state: j.state, idx: j.panel.findIndex((p) => p.toLowerCase() === acct.evm.toLowerCase()) }))
      .filter((s) => s.idx >= 0)
      .reverse();
  }, [acct, live.data]);
  const jobParam = params.get('job');
  const jobId = jobParam && /^\d+$/.test(jobParam) ? BigInt(jobParam) : seats[0] ? BigInt(seats[0].jobId) : null;
  const doc = useJobDoc(jobId);
  const rubric = doc.data?.rubric?.length ? doc.data.rubric : DEFAULT_RUBRIC;

  const [snap, setSnap] = useState<JobSnapshot | null>(null);
  const [seal, setSeal] = useState<SealFile | null>(null);
  const [sealErr, setSealErr] = useState('');
  const [answers, setAnswers] = useState<Record<string, Record<string, string>>>({});
  const [scores, setScores] = useState<Record<string, Record<string, number>>>({});
  const [sigs, setSigs] = useState<Record<string, StoredSig[]>>({});
  const [phase, setPhase] = useState<TxPhase>('idle');
  const [txHash, setTxHash] = useState('');
  const [txBlock, setTxBlock] = useState('');
  const [txErr, setTxErr] = useState('');
  const [action, setAction] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [opened, setOpened] = useState<Record<string, { ok: boolean; identity: Record<string, string> | null; ack: number }>>({});

  const memberIdx = snap && acct ? snap.panel.findIndex((p) => p.toLowerCase() === acct.evm.toLowerCase()) : -1;

  const refresh = useCallback(async () => {
    if (jobId === null) return;
    try {
      const s = await loadJob(jobId);
      setSnap(s);
      setSigs(await fetchPanelSigs(jobId).catch(() => ({})));
    } catch (e) { setErr(errText(e)); }
  }, [jobId]);
  useEffect(() => { setSnap(null); void refresh(); const t = setInterval(() => void refresh(), 20000); return () => clearInterval(t); }, [refresh]);

  const connect = async () => {
    setConnErr('');
    try { setAcct(await connectQorex()); } catch (e) { setConnErr(errText(e)); }
  };
  const loadSeal = async (f: File | undefined) => {
    setSealErr('');
    if (!f) return;
    try {
      const s = parseSealFile(await f.text());
      if (acct && s.address !== acct.qor) throw new Error(`This seal-key file is for ${s.address}, not the connected wallet ${acct.qor}.`);
      setSeal(s);
    } catch (e) { setSealErr(errText(e)); }
  };

  /** Run one on-chain action with the stepper: QoreX signs, the relayer sends, the receipt confirms. */
  const run = async (label: string, sign: (() => Promise<Hex>) | null, send: (sig: Hex | null) => Promise<{ tx: Hex; block: bigint }>) => {
    setAction(label); setErr(''); setMsg(''); setTxErr(''); setTxHash(''); setTxBlock('');
    try {
      let sig: Hex | null = null;
      if (sign) { setPhase('signing'); sig = await sign(); }
      setPhase('relaying');
      const r = await send(sig);
      setTxHash(r.tx); setTxBlock(r.block.toLocaleString('en-US')); setPhase('mined');
      await refresh();
      return r;
    } catch (e) { setTxErr(errText(e)); setPhase('failed'); return null; }
  };

  const applied = snap ? snap.apps.filter((a) => a.status === 1).sort((a, b) => asc(a.appId, b.appId)) : [];

  const decrypt = () => {
    if (!seal || !snap) return;
    setErr('');
    try {
      const out: Record<string, Record<string, string>> = {};
      for (const a of snap.apps) if (a.status !== 2 && a.skillsEnvelope) out[a.appId] = openAnswers(seal.keys, a, snap.jobId);
      setAnswers(out);
      setMsg(`Opened ${Object.keys(out).length} sealed answer set(s) with your ML-KEM-1024 key. Names stay sealed.`);
    } catch (e) { setErr(`Could not open the envelopes: ${errText(e)}`); }
  };

  const scoreDoc = () => applied.map((a) => ({
    appId: a.appId,
    scores: Object.fromEntries(rubric.map((r) => [r.id, scores[a.appId]?.[r.id] ?? 0])),
    recused: false,
  }));

  const commit = async () => {
    if (!snap || !acct || memberIdx < 0) return;
    const d = scoreDoc();
    const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(32))) as Hex;
    const commitHash = scoreCommitHash({ jobId: snap.jobId, memberIdx, doc: docBytes(snap.jobId, memberIdx, d), salt });
    const sigDeadline = BigInt(Math.floor(Date.now() / 1000) + 1800);
    const digest = digestScoreCommit({ contract: CONTRACT, jobId: snap.jobId, memberIdx, member: acct.evm as Address, commitHash, sigDeadline });
    const ok = await requestReview({
      title: 'Commit your scores (hidden until reveal)',
      rows: [['Job', `#${snap.jobId}`], ['Your seat', `panel member ${memberIdx + 1}`], ['Scored', `${d.length} application(s)`], ['Commit hash', commitHash], ['Signed with', 'QoreX, ML-DSA-87']],
      raw: `D_SCORE_COMMIT ${digest}`,
      approveLabel: 'Sign in QoreX',
    });
    if (!ok) return;
    localStorage.setItem(lsKey(snap.jobId, memberIdx), JSON.stringify({ salt, doc: d }));
    await run('Commit scores', () => qorexSignDigest(acct.qor, digest), (sig) => relay('commitScores', [snap.jobId, memberIdx, commitHash, sigDeadline, sig]));
  };

  const reveal = async () => {
    if (!snap || memberIdx < 0) return;
    const saved = JSON.parse(localStorage.getItem(lsKey(snap.jobId, memberIdx)) ?? 'null') as { salt: Hex; doc: unknown[] } | null;
    if (!saved) { setErr('This browser has no saved commitment for your seat. Reveal from the browser you committed in.'); return; }
    await run('Reveal scores', null, () => relay('revealScores', [snap.jobId, memberIdx, bytesToHex(docBytes(snap.jobId, memberIdx, saved.doc)), saved.salt]));
  };

  /** The shortlist every honest member computes from the revealed scores: top maxShortlist by total, ties to the lower id. */
  const computeShortlist = async (s: JobSnapshot) => {
    const logs = await logsFor('ScoresRevealed', { jobId: s.jobId }, s.createdBlock);
    const docs = logs.map((l) => JSON.parse(new TextDecoder().decode(hexToBytes(l.args.doc as Hex))) as { doc: { appId: Hex; scores: Record<string, number> }[] });
    const ids = s.apps.filter((a) => a.status === 1).map((a) => a.appId);
    const total = (id: Hex) => docs.reduce((n, d) => n + Object.values(d.doc.find((x) => x.appId === id)?.scores ?? {}).reduce((x, y) => x + y, 0), 0);
    const top = [...ids].sort((a, b) => total(b) - total(a) || asc(a, b)).slice(0, Math.max(1, s.maxShortlist)).sort(asc);
    const appIdsHash = keccak256(('0x' + top.map((h) => h.slice(2)).join('')) as Hex);
    const digest = digestShortlist({ contract: CONTRACT, jobId: s.jobId, activeCount: s.activeCount, appIdsHash, scoresRoot: scoresRootOf(s.docs), sigDeadline: s.reviewDeadline });
    return { top, digest, totals: Object.fromEntries(ids.map((id) => [id, total(id)])) };
  };

  const signShortlist = async () => {
    if (!snap || !acct || memberIdx < 0) return;
    setAction('Sign shortlist'); setErr(''); setMsg(''); setTxErr(''); setTxHash('');
    try {
      const { top, digest } = await computeShortlist(snap);
      const ok = await requestReview({
        title: 'Sign the shortlist',
        rows: [['Job', `#${snap.jobId}`], ['Shortlist', top.map((t) => `${t.slice(0, 12)}…`).join(', ')], ['Rule', `top ${snap.maxShortlist} by revealed totals`], ['Signed with', 'QoreX, ML-DSA-87']],
        raw: `D_SHORTLIST ${digest}`,
        approveLabel: 'Sign in QoreX',
      });
      if (!ok) { setAction(''); return; }
      setPhase('signing');
      const sig = await qorexSignDigest(acct.qor, digest);
      setPhase('relaying');
      await submitPanelSig(snap.jobId, memberIdx, digest, snap.reviewDeadline, sig);
      setPhase('idle');
      setMsg('Your shortlist signature is stored (the API checked it against your pinned key). It goes on chain with the others once enough members sign.');
      await refresh();
    } catch (e) { setTxErr(errText(e)); setPhase('failed'); }
  };

  const [shortDigest, setShortDigest] = useState<{ digest: string; top: Hex[]; totals: Record<string, number> } | null>(null);
  useEffect(() => {
    if (!snap || snap.stateNum !== 2) { setShortDigest(null); return; }
    if (snap.docs.filter(isSet).length < snap.k) { setShortDigest(null); return; }
    computeShortlist(snap).then(setShortDigest).catch(() => setShortDigest(null));
  }, [snap]);

  const collected = shortDigest ? (sigs[shortDigest.digest.toLowerCase()] ?? sigs[shortDigest.digest] ?? []) : [];
  const signers = [...new Map(collected.map((s) => [s.memberIdx, s])).values()].filter((s) => snap && isSet(snap.docs[s.memberIdx])).sort((a, b) => a.memberIdx - b.memberIdx);

  const commitShortlist = async () => {
    if (!snap || !shortDigest) return;
    const use = signers.slice(0, Math.max(snap.k, signers.length));
    await run('Commit shortlist', null, () => relay('commitShortlist', [snap.jobId, shortDigest.top, use.map((s) => s.memberIdx), use.map((s) => s.signature), snap.reviewDeadline]));
  };

  const openReleased = async () => {
    if (!snap || !seal || memberIdx < 0) return;
    setErr('');
    const out: typeof opened = {};
    for (const a of snap.apps.filter((x) => x.status === 4)) {
      try { const r = await openRelease(seal.keys, a, snap.jobId); out[a.appId] = { ...r, ack: await ackOf(a.appId, memberIdx) }; }
      catch (e) { setErr(errText(e)); }
    }
    setOpened(out);
  };

  const ack = async (appId: Hex) => {
    if (!snap || !acct || memberIdx < 0) return;
    const app = snap.apps.find((a) => a.appId === appId);
    const o = opened[appId];
    if (!app || !o) return;
    const sigDeadline = BigInt(Math.floor(Date.now() / 1000) + 1800);
    const digest = digestAck({ contract: CONTRACT, appId, envHash: app.envHash, signerIdx: memberIdx, ok: o.ok, sigDeadline });
    const r = await run('Ack release', () => qorexSignDigest(acct.qor, digest), (sig) => relay('ackRelease', [appId, memberIdx, o.ok, sigDeadline, sig]));
    if (r) setOpened((p) => ({ ...p, [appId]: { ...o, ack: o.ok ? 1 : 2 } }));
  };

  const committedMine = snap && memberIdx >= 0 && isSet(snap.commits[memberIdx]);
  const revealedMine = snap && memberIdx >= 0 && isSet(snap.docs[memberIdx]);
  const signedMine = signers.some((s) => s.memberIdx === memberIdx);
  const steps: Step[] = [
    { label: 'Connect QoreX', state: acct ? 'done' : 'active' },
    { label: 'Open answers', state: Object.keys(answers).length ? 'done' : acct && seal ? 'active' : 'todo' },
    { label: 'Commit scores', state: committedMine ? 'done' : Object.keys(answers).length ? 'active' : 'todo' },
    { label: 'Reveal', state: revealedMine ? 'done' : committedMine ? 'active' : 'todo' },
    { label: 'Sign shortlist', state: snap?.committed || signedMine ? 'done' : revealedMine ? 'active' : 'todo' },
    { label: 'Ack release', state: Object.values(opened).some((o) => o.ack) ? 'done' : snap?.committed ? 'active' : 'todo' },
  ];

  const { native, searching: qxSearching } = useQorexNative();

  return (
    <div className="cr-page" data-testid="panel-page">
      <nav className="cr-modeswitch" aria-label="Reviewer mode">
        <Link to="/reviewer">Public sample panel</Link>
        <span className="cr-modeswitch__on" aria-current="page">My QoreX wallet</span>
      </nav>
      <p className="cr-kicker">Panel desk</p>
      <h1 className="cr-h1--sm">Review blind, with your own wallet</h1>
      <p className="cr-lead--sm">You read answers without names. QoreX signs your score commitment, your shortlist vote and your release ack with your registered ML-DSA-87 key, and the contract checks every signature on chain.</p>
      <p className="cr-fine">No QoreX? The <Link to="/reviewer">public sample panel</Link> runs the same contract calls with published sample keys.</p>

      <Steps label="Review a job" steps={steps} />

      <section className="cr-card">
        <h2>Your wallet and seat</h2>
        {!native && qxSearching ? (
          <p className="cr-muted" data-testid="qorex-searching">Looking for QoreX in this browser…</p>
        ) : !native ? (
          <p>QoreX is not in this browser. Install it, switch to the Diana testnet, then reload.</p>
        ) : !acct ? (
          <button className="cr-btn cr-btn--primary" onClick={() => void connect()} data-testid="panel-connect-btn"><span>Connect QoreX</span></button>
        ) : (
          <>
            <p>Connected: <span className="cr-mono">{acct.qor}</span></p>
            <p>{live.isLoading ? 'Looking for your seats on chain…' : seats.length ? `You sit on ${seats.length} job panel${seats.length === 1 ? '' : 's'}:` : 'This wallet sits on no job panel yet.'}</p>
            {seats.length > 0 && (
              <div className="cr-seatlist" role="group" aria-label="Your panel seats">
                {seats.map((s) => (
                  <button key={s.jobId} className={`cr-btn cr-btn--sm ${jobId === BigInt(s.jobId) ? 'cr-btn--ink' : 'cr-btn--ghost'}`} aria-pressed={jobId === BigInt(s.jobId)} onClick={() => setParams({ job: String(s.jobId) })}>
                    <span>Job #{s.jobId} · {s.state} · seat {s.idx + 1}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {connErr && <p className="cr-err" role="alert">{connErr}</p>}
        {snap && (
          <p className="cr-mono cr-fine">Job #{snap.jobId.toString()} · <Tag kind="LIVE" /> {snap.state} · {snap.apps.length} application{snap.apps.length === 1 ? '' : 's'} · commits {snap.commits.filter(isSet).length}/{snap.n} · reveals {snap.docs.filter(isSet).length}/{snap.n} · {snap.k} of {snap.n} sign the shortlist{doc.data?.title ? ` · ${doc.data.title}` : ''}</p>
        )}
        {acct && snap && memberIdx < 0 && <Banner kind="warn">The connected wallet is not on job #{snap.jobId.toString()}'s panel. It can read, not act.</Banner>}
      </section>

      <section className="cr-card" data-testid="panel-answers">
        <h2>Open the sealed answers</h2>
        <label className="cr-field">Seal-key file (from <code>tools/qorex-kit.mjs seal-file</code>)
          <input type="file" accept="application/json,.json" onChange={(e) => void loadSeal(e.target.files?.[0])} data-testid="panel-seal-file" />
        </label>
        {seal && <p className="cr-fine">Decryption keys loaded for {seal.address}. They stay in this tab only.</p>}
        {sealErr && <p className="cr-err" role="alert">{sealErr}</p>}
        <button className="cr-btn cr-btn--ghost" onClick={decrypt} disabled={!seal || !snap || memberIdx < 0} data-testid="panel-decrypt-btn"><span>Open answers</span></button>
        {Object.keys(answers).length > 0 && snap && (
          <div className="cr-reviewlist">
            {applied.map((a, i) => (
              <article key={a.appId} className="cr-reviewcard">
                <h3>Applicant {i + 1} <span className="cr-mono cr-muted">{a.appId.slice(0, 12)}…</span></h3>
                {(doc.data?.skillsSchema ?? []).map((q) => (
                  <div key={q.id}><p className="cr-qlabel">{q.label}</p><p className="cr-answer">{answers[a.appId]?.[q.id] || '—'}</p></div>
                ))}
                {!doc.data?.skillsSchema && Object.entries(answers[a.appId] ?? {}).map(([k, v]) => <p key={k} className="cr-answer"><b>{k}</b> {v}</p>)}
                <div className="cr-scoregrid">
                  {rubric.map((r) => (
                    <label key={r.id} className="cr-field">{r.label} (0 to {r.max})
                      <input type="number" min={0} max={r.max} inputMode="numeric" value={scores[a.appId]?.[r.id] ?? 0} disabled={!!committedMine}
                        onChange={(e) => setScores((s) => ({ ...s, [a.appId]: { ...(s[a.appId] ?? {}), [r.id]: Math.max(0, Math.min(r.max, Number(e.target.value) || 0)) } }))} />
                    </label>
                  ))}
                </div>
              </article>
            ))}
            {applied.length === 0 && <p>No active applications on this job.</p>}
          </div>
        )}
      </section>

      <section className="cr-card" data-testid="panel-actions">
        <h2>Commit, reveal, shortlist</h2>
        <p>Scores are committed as a hash first, so no member can copy another. They are revealed after every member committed or the window ended. The shortlist is the top {snap?.maxShortlist ?? 1} by revealed totals; {snap?.k ?? 2} members must sign it.</p>
        <div className="cr-commitgrid">
          <button className="cr-btn cr-btn--primary" onClick={() => void commit()} disabled={!snap || snap.stateNum !== 2 || memberIdx < 0 || !!committedMine || !Object.keys(answers).length || phase === 'signing' || phase === 'relaying'} data-testid="panel-commit-btn"><span>{committedMine ? 'Scores committed' : 'Sign and commit scores'}</span></button>
          <button className="cr-btn cr-btn--ghost" onClick={() => void reveal()} disabled={!committedMine || !!revealedMine || phase === 'relaying'} data-testid="panel-reveal-btn"><span>{revealedMine ? 'Scores revealed' : 'Reveal my scores'}</span></button>
          <button className="cr-btn cr-btn--ghost" onClick={() => void signShortlist()} disabled={!revealedMine || !shortDigest || signedMine || !!snap?.committed || phase === 'signing'} data-testid="panel-sign-shortlist-btn"><span>{signedMine ? 'Shortlist signed' : 'Sign the shortlist'}</span></button>
          <button className="cr-btn cr-btn--ghost" onClick={() => void commitShortlist()} disabled={!snap || snap.committed || !shortDigest || signers.length < (snap?.k ?? 2) || phase === 'relaying'} data-testid="panel-commit-shortlist-btn"><span>{snap?.committed ? 'Shortlist on chain' : `Put the shortlist on chain (${signers.length}/${snap?.k ?? 2} signatures)`}</span></button>
        </div>
        {shortDigest && !snap?.committed && <p className="cr-fine">Shortlist from revealed scores: {shortDigest.top.map((t) => `${t.slice(0, 12)}… (${shortDigest.totals[t]})`).join(', ')}.</p>}
        {action && <p className="cr-fine">{action}</p>}
        <TxProgress phase={phase} hash={txHash} block={txBlock} error={txErr} signer="QoreX" />
        {msg && <p role="status">{msg}</p>}
        {err && <p className="cr-err" role="alert">{err}</p>}
      </section>

      <section className="cr-card cr-inbox" data-testid="panel-inbox">
        <h2>Release inbox</h2>
        <p>After the shortlist, a shortlisted applicant may release their key to the panel and the employer. Open it, check it against the commitment on chain, and ack.</p>
        <button className="cr-btn cr-btn--ghost" onClick={() => void openReleased()} disabled={!seal || !snap || memberIdx < 0 || !snap.apps.some((a) => a.status === 4)}><span>Open released keys</span></button>
        {snap && !snap.apps.some((a) => a.status === 4) && <p className="cr-fine">No release on this job yet.</p>}
        <ul className="cr-inboxlist">
          {Object.entries(opened).map(([appId, o]) => (
            <li key={appId}>
              <p className="cr-mono">{appId.slice(0, 14)}… · {APP_STATUS[4]} · key {o.ok ? 'matches its commitment' : 'does NOT match its commitment'}</p>
              {o.identity && <p><b>{o.identity.name}</b> · {o.identity.contact}</p>}
              {o.ack ? <p className="cr-fine">Your ack is on chain ({o.ack === 1 ? 'key opens' : 'bad key'}).</p> : (
                <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => void ack(appId as Hex)} disabled={phase === 'signing' || phase === 'relaying'}><span>Ack with QoreX</span></button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
