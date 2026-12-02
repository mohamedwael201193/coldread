// Employer desk: post a real job from QoreX, then open the names the
// shortlist released to you.
//
// Post: connect QoreX -> live key checks for you and the panel (ML-DSA-87
// key with possession proven, ML-KEM-1024 key, signed recipient card) ->
// job text -> QoreX signs D_CREATE -> the relayer sends createJob -> job id.
// Inbox: load your seal-key file (decryption keys only) -> open each released
// key -> check it against the on-chain commitment -> decrypt the name ->
// QoreX signs the ack.
//
// Crypto is dynamic-imported inside the handlers; this page sits on the
// tab-switch path and the boot bundle stays crypto-free.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { Hex } from 'viem';
import { deployed } from '../lib/config';
import { Tag } from '../components/bits';
import { Banner } from '../components/misc';
import { Steps, TxProgress, type Step, type TxPhase } from '../components/Steps';
import { requestReview } from '../components/SignReviewHost';
import { connectQorex, useQorexNative, qorexSignDigest, parseSealFile, type QorexAccount, type SealFile } from '../lib/wallet';
import type { AccountReadiness } from '../lib/accountCheck';
import { useLiveJobs } from '../lib/live';
import { WALLET_PANEL } from '../lib/teamPanel';
import { InboxKeySetup } from '../components/InboxKeySetup';
import type { InboxForJob } from '../lib/postJob';

const QOREX_STORE = 'https://chromewebstore.google.com/detail/qorex/cflpnggbnnifibblifgbeobogdpfjpcg';
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

const PRESETS = {
  quick: { label: 'Short round: apply 10 min, score 8 min, review 40 min', timing: { applyS: 600, commitS: 480, reviewS: 2400, revealS: 3600 } },
  day: { label: 'One day: apply 24 h, score 6 h, review 2 days', timing: { applyS: 86400, commitS: 21600, reviewS: 172800, revealS: 259200 } },
  judging: { label: 'Judging window: apply 14 days, score 1 day, review 4 days', timing: { applyS: 14 * 86400, commitS: 86400, reviewS: 4 * 86400, revealS: 7 * 86400 } },
} as const;
type PresetKey = keyof typeof PRESETS;

function ReadyRow({ who, r }: { who: string; r: AccountReadiness }) {
  const cell = (ok: boolean, why: string) => (
    <td><span className={ok ? 'cr-ok' : 'cr-bad'}>{ok ? 'Ready' : 'Missing'}</span><span className="cr-cellwhy">{why}</span></td>
  );
  return (
    <tr>
      <th scope="row">{who}<span className="cr-mono cr-cellwhy">{r.qor}</span></th>
      {cell(r.pq.ok, r.pq.why)}
      {cell(r.kem.ok, r.kem.why)}
      {cell(r.card.ok, r.card.why)}
    </tr>
  );
}

const EXAMPLE = {
  title: 'Cut a 40-second product film',
  desc: 'We need an editor to cut a 40-second film from 12 minutes of screen recording. Tell us how you would shape it. Your name stays sealed until the panel signs the shortlist on chain.',
  q1: 'In one paragraph, how would you cut this film?',
  q2: 'List the tools you would use, one per line.',
};

export function Employer() {
  const [acct, setAcct] = useState<QorexAccount | null>(null);
  const [connErr, setConnErr] = useState('');
  const [panelText, setPanelText] = useState<string[]>(WALLET_PANEL.map((p) => p.qor));
  const [checks, setChecks] = useState<{ employer: AccountReadiness; panel: AccountReadiness[] } | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkErr, setCheckErr] = useState('');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [q1, setQ1] = useState('');
  const [q2, setQ2] = useState('');
  const [preset, setPreset] = useState<PresetKey>('day');
  const [phase, setPhase] = useState<TxPhase>('idle');
  const [txHash, setTxHash] = useState('');
  const [txBlock, setTxBlock] = useState('');
  const [txErr, setTxErr] = useState('');
  const [posted, setPosted] = useState<bigint | null>(null);
  const [inbox, setInbox] = useState<InboxForJob | null>(null);
  const [inboxQor, setInboxQor] = useState('');

  const { native, searching: qxSearching } = useQorexNative();
  const qc = useQueryClient();

  const connect = async () => {
    setConnErr('');
    try { setAcct(await connectQorex()); setChecks(null); }
    catch (e) { setConnErr(errText(e)); }
  };

  const runChecks = async () => {
    if (!acct) return;
    setChecking(true); setCheckErr(''); setChecks(null);
    try {
      const { checkAccount } = await import('../lib/accountCheck');
      const list = panelText.map((s) => s.trim()).filter(Boolean);
      if (list.length < 3 || list.length > 5) throw new Error('A panel has 3 to 5 members.');
      const [employer, ...panel] = await Promise.all([checkAccount(acct.qor), ...list.map((a) => checkAccount(a))]);
      setChecks({ employer, panel });
    } catch (e) { setCheckErr(errText(e)); }
    finally { setChecking(false); }
  };

  // The employer is ready with its own KEM key and card, or with its ML-DSA key plus an inbox key made on this page.
  const useInbox = !!checks && !checks.employer.ready && checks.employer.pq.ok && !!inbox;
  const allReady = !!checks && (checks.employer.ready || useInbox) && checks.panel.every((p) => p.ready);
  const textOk = title.trim().length >= 4 && desc.trim().length >= 20 && q1.trim().length >= 8;

  const post = async () => {
    if (!acct || !checks) return;
    setTxErr(''); setTxHash(''); setTxBlock(''); setPosted(null);
    try {
      const { prepareJob, sendJob } = await import('../lib/postJob');
      const doc = {
        title: title.trim(), description: desc.trim(), purpose: 'Blind first round, posted from QoreX',
        rubric: [
          { id: 'c1', label: 'Clarity of the plan', max: 10 },
          { id: 'c2', label: 'Fit to the brief', max: 10 },
          { id: 'c3', label: 'Feasibility', max: 10 },
        ],
        skillsSchema: [
          { id: 'q1', label: q1.trim(), maxChars: 1200 },
          ...(q2.trim() ? [{ id: 'q2', label: q2.trim(), maxChars: 600 }] : []),
        ],
        identityFields: ['name', 'contact', 'payoutAddress'],
      };
      const prep = await prepareJob({ employer: checks.employer, panel: checks.panel, doc, timing: PRESETS[preset].timing, maxShortlist: 1, minApplicants: 2, inbox: useInbox && inbox ? inbox : undefined });
      const ok = await requestReview({
        title: 'Post this job on chain',
        rows: [
          ['Title', doc.title],
          ['Employer', acct.qor],
          ['Panel', `${checks.panel.length} members, ${prep.params.threshold} must sign the shortlist`],
          ['Shortlist', `up to ${prep.params.maxShortlist}, at least ${prep.params.minApplicants} applicants`],
          ['Applications close', new Date(Number(prep.params.applyDeadline) * 1000).toUTCString()],
          ['Names released to', useInbox ? `your inbox key ${inboxQor} (made in this browser)` : `your wallet's ML-KEM key, ${acct.qor}`],
          ['Job text', `${prep.metaBytes.toLocaleString('en-US')} bytes, hash pinned on chain`],
          ['Signed with', 'QoreX, ML-DSA-87 (your registered key)'],
        ],
        raw: `D_CREATE ${prep.digest}\nmetaHash ${prep.params.metaHash}\nnonce ${prep.params.nonce}`,
        approveLabel: 'Sign in QoreX',
      });
      if (!ok) return;
      setPhase('signing');
      const sig = await qorexSignDigest(acct.qor, prep.digest);
      setPhase('relaying');
      const r = await sendJob(prep, sig, (tx) => setTxHash(tx));
      setTxBlock(r.block.toLocaleString('en-US'));
      setPosted(r.jobId);
      setPhase('mined');
      void qc.invalidateQueries({ queryKey: ['live-jobs'] });
    } catch (e) {
      setTxErr(errText(e)); setPhase('failed');
    }
  };

  const steps: Step[] = [
    { label: 'Connect QoreX', state: acct ? 'done' : 'active', detail: acct ? `${acct.qor.slice(0, 10)}…${acct.qor.slice(-4)}` : undefined },
    { label: 'Check keys', state: !acct ? 'todo' : allReady ? 'done' : checks ? 'error' : 'active' },
    { label: 'Write the job', state: !allReady ? 'todo' : textOk ? 'done' : 'active' },
    { label: 'Sign and post', state: posted !== null ? 'done' : phase === 'failed' ? 'error' : allReady && textOk ? 'active' : 'todo', detail: posted !== null ? `job #${posted}` : undefined },
  ];

  return (
    <div className="cr-page" data-testid="employer-page">
      <p className="cr-kicker">Employer</p>
      <h1 className="cr-h1--sm">Post a blind job from your wallet</h1>
      <p className="cr-lead--sm">
        Your QoreX wallet signs the job with its post-quantum key and the contract checks that signature on chain. Applicants seal their skills to the
        panel's ML-KEM-1024 keys. You see names only after the panel signs a shortlist, and only for the people who choose to release.
      </p>
      {!deployed && <Banner kind="warn">This build has no contract address, so posting is off.</Banner>}

      <Steps label="Post a job" steps={steps} />

      <section className="cr-card" data-testid="employer-connect">
        <h2>1 · Connect QoreX</h2>
        {!native && qxSearching ? (
          <p className="cr-muted" data-testid="qorex-searching">Looking for QoreX in this browser…</p>
        ) : !native ? (
          <p>QoreX is not in this browser. <a href={QOREX_STORE} target="_blank" rel="noreferrer">Install QoreX</a>, switch it to the Diana testnet, send one transaction from it (that registers your ML-DSA-87 key), then come back.</p>
        ) : acct ? (
          <p>Connected: <span className="cr-mono">{acct.qor}</span> <span className="cr-mono cr-muted">({acct.evm})</span></p>
        ) : (
          <button className="cr-btn cr-btn--primary" onClick={() => void connect()} data-testid="employer-connect-btn"><span>Connect QoreX</span></button>
        )}
        {connErr && <p className="cr-err" role="alert">{connErr}</p>}
      </section>

      <section className="cr-card" data-testid="panel-checker">
        <h2>2 · Check your keys and the panel</h2>
        <p>Every member needs three things on chain: an ML-DSA-87 key with proof of possession, an ML-KEM-1024 key, and a signed recipient card. Applications seal to these keys, so the page refuses to post until every cell is ready.</p>
        <div className="cr-panelinputs">
          {panelText.map((v, i) => (
            <label key={i} className="cr-field">
              Panel member {i + 1}{WALLET_PANEL[i] && v === WALLET_PANEL[i].qor ? <span className="cr-muted"> · {WALLET_PANEL[i].label}</span> : null}
              <input value={v} onChange={(e) => setPanelText((p) => p.map((x, j) => (j === i ? e.target.value : x)))} spellCheck={false} autoComplete="off" className="cr-mono" />
            </label>
          ))}
        </div>
        <p className="cr-fine">The default panel is three Coldread-operated QoreX test accounts, so a job posted here gets reviewed. Put your own reviewers' addresses here to run the whole round yourselves.</p>
        <button className="cr-btn cr-btn--ghost" onClick={() => void runChecks()} disabled={!acct || checking} data-testid="check-panel-btn">
          <span>{checking ? 'Reading the chain…' : 'Check keys on chain'}</span>
        </button>
        {!acct && <p className="cr-fine">Connect QoreX first.</p>}
        {checkErr && <p className="cr-err" role="alert">{checkErr}</p>}
        {checks && (
          <div className="cr-tablewrap">
            <table className="cr-table cr-readytable">
              <thead><tr><th scope="col">Who</th><th scope="col">ML-DSA-87 key</th><th scope="col">ML-KEM-1024 key</th><th scope="col">Recipient card</th></tr></thead>
              <tbody>
                <ReadyRow who="You (employer)" r={checks.employer} />
                {checks.panel.map((p, i) => <ReadyRow key={p.qor} who={`Panel ${i + 1}`} r={p} />)}
              </tbody>
            </table>
          </div>
        )}
        {checks && !checks.employer.kem.ok && acct && (
          <InboxKeySetup acct={acct} onReady={(i, q) => { setInbox(i); setInboxQor(q ?? ''); }} />
        )}
        {useInbox && <p className="cr-fine" data-testid="inbox-in-use">Your job will name the inbox key {inboxQor} as the employer recipient. QoreX still signs it.</p>}
      </section>

      <section className="cr-card" data-testid="employer-job">
        <h2>3 · Write the job</h2>
        <p className="cr-fine">
          <button type="button" className="cr-btn cr-btn--ghost cr-btn--sm" data-testid="job-example-btn"
            onClick={() => { setTitle(EXAMPLE.title); setDesc(EXAMPLE.desc); setQ1(EXAMPLE.q1); setQ2(EXAMPLE.q2); }}><span>Fill in the example job</span></button>
        </p>
        <label className="cr-field">Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={90} placeholder={EXAMPLE.title} data-testid="job-title" /></label>
        <label className="cr-field">What the job is<textarea rows={4} value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={1500} placeholder={EXAMPLE.desc} /></label>
        <label className="cr-field">Question 1 (sealed answer)<input value={q1} onChange={(e) => setQ1(e.target.value)} maxLength={200} placeholder={EXAMPLE.q1} /></label>
        <label className="cr-field">Question 2 (optional)<input value={q2} onChange={(e) => setQ2(e.target.value)} maxLength={200} placeholder={EXAMPLE.q2} /></label>
        <label className="cr-field">Timing
          <select value={preset} onChange={(e) => setPreset(e.target.value as PresetKey)}>
            {(Object.keys(PRESETS) as PresetKey[]).map((k) => <option key={k} value={k}>{PRESETS[k].label}</option>)}
          </select>
        </label>
        <p className="cr-fine">Fixed rules: 2 of 3 panel members sign the shortlist, the shortlist holds 1 name, and it needs at least 2 applicants. Names are asked for only after the shortlist.</p>
      </section>

      <section className="cr-card" data-testid="employer-post">
        <h2>4 · Sign and post</h2>
        <button className="cr-btn cr-btn--primary" onClick={() => void post()} disabled={!deployed || !allReady || !textOk || phase === 'signing' || phase === 'relaying'} data-testid="post-job-btn">
          <span>{phase === 'signing' ? 'Waiting for QoreX…' : phase === 'relaying' ? 'Posting…' : 'Sign with QoreX and post'}</span>
        </button>
        {!allReady && <p className="cr-fine">Enabled when every key check is ready.</p>}
        <TxProgress phase={phase} hash={txHash} block={txBlock} error={txErr} signer="QoreX" />
        {posted !== null && (
          <Banner kind="info">
            <strong>Job #{posted.toString()} is live.</strong> <Link to={`/job/${posted}`}>Open the job page</Link> · <Link to={`/apply/${posted}`}>apply link to share</Link> · <Link to={`/proof/${posted}`}>proof page</Link>
          </Banner>
        )}
      </section>

      <ReleaseInbox acct={acct} inboxQor={inboxQor} />
    </div>
  );
}

interface InboxRow { jobId: bigint; appId: Hex; applicant: string; status: number; opened?: { ok: boolean; identity: Record<string, string> | null }; ack?: number; ackTx?: string; err?: string }

function ReleaseInbox({ acct, inboxQor }: { acct: QorexAccount | null; inboxQor: string }) {
  const live = useLiveJobs();
  const mine = useMemo(() => (acct && live.data ? live.data.jobs.filter((j) => j.employer.toLowerCase() === acct.evm.toLowerCase()) : []), [acct, live.data]);
  const [seal, setSeal] = useState<SealFile | null>(null);
  const [sealErr, setSealErr] = useState('');
  const [rows, setRows] = useState<InboxRow[] | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const loadSeal = async (f: File | undefined) => {
    setSealErr('');
    if (!f) return;
    try {
      const s = parseSealFile(await f.text());
      if (acct && s.address !== acct.qor && s.address !== inboxQor) throw new Error(`This seal-key file is for ${s.address}, not the connected wallet or its inbox key.`);
      setSeal(s);
    } catch (e) { setSealErr(errText(e)); }
  };

  const scan = async () => {
    setBusy('scan'); setErr('');
    try {
      const ops = await import('../lib/jobOps');
      const out: InboxRow[] = [];
      for (const j of mine) {
        const snap = await ops.loadJob(BigInt(j.jobId));
        for (const a of snap.apps.filter((x) => x.status === 3 || x.status === 4)) {
          const row: InboxRow = { jobId: snap.jobId, appId: a.appId, applicant: a.applicant, status: a.status };
          if (a.status === 4) {
            row.ack = await ops.ackOf(a.appId, snap.n);
            if (seal) { try { row.opened = await ops.openRelease(seal.keys, a, snap.jobId); } catch (e) { row.err = errText(e); } }
          }
          out.push(row);
        }
      }
      setRows(out);
    } catch (e) { setErr(errText(e)); }
    finally { setBusy(''); }
  };

  const ack = async (r: InboxRow) => {
    if (!acct || !r.opened) return;
    setBusy(r.appId); setErr('');
    try {
      const [ops, { digestAck }] = await Promise.all([import('../lib/jobOps'), import('../lib/digests')]);
      const snap = await ops.loadJob(r.jobId);
      const app = snap.apps.find((a) => a.appId === r.appId);
      if (!app) throw new Error('Application not found.');
      const sigDeadline = BigInt(Math.floor(Date.now() / 1000) + 1800);
      const digest = digestAck({ contract: ops.CONTRACT, appId: r.appId, envHash: app.envHash, signerIdx: snap.n, ok: r.opened.ok, sigDeadline });
      const sig = await qorexSignDigest(acct.qor, digest);
      const res = await ops.relay('ackRelease', [r.appId, snap.n, r.opened.ok, sigDeadline, sig]);
      setRows((rs) => rs?.map((x) => (x.appId === r.appId ? { ...x, ack: r.opened!.ok ? 1 : 2, ackTx: res.tx } : x)) ?? null);
    } catch (e) { setErr(errText(e)); }
    finally { setBusy(''); }
  };

  return (
    <section className="cr-card cr-inbox" data-testid="release-inbox">
      <h2>5 · Release inbox</h2>
      <p>Names reach you only when a shortlisted applicant releases their key. Your seal-key file opens the key in this tab; the page checks it against the commitment stored on chain before it shows a name. Then QoreX signs your ack.</p>
      {!acct ? <p className="cr-fine">Connect QoreX to see the jobs you posted.</p> : (
        <>
          <p>{live.isLoading ? 'Reading your jobs…' : `${mine.length} job${mine.length === 1 ? '' : 's'} posted by this wallet: ${mine.map((j) => `#${j.jobId}`).join(', ') || 'none yet'}.`}</p>
          <label className="cr-field">Seal-key file (from the inbox setup, or <code>tools/qorex-kit.mjs seal-file</code>)
            <input type="file" accept="application/json,.json" onChange={(e) => void loadSeal(e.target.files?.[0])} data-testid="seal-file" />
          </label>
          {inboxQor && !seal && (
            <p className="cr-fine"><button type="button" className="cr-btn cr-btn--ghost cr-btn--sm" data-testid="inbox-use-btn" onClick={() => void (async () => {
              try { const m = await import('../lib/inbox'); const i = acct && (await m.loadInbox(acct.qor)); if (i) setSeal({ address: i.qor, evm: i.evm, keys: i.keys }); }
              catch (e) { setSealErr(errText(e)); }
            })()}><span>Use my inbox key from this browser</span></button></p>
          )}
          {seal && <p className="cr-fine">Seal keys loaded for {seal.address}. They stay in this tab and are gone on reload.</p>}
          {sealErr && <p className="cr-err" role="alert">{sealErr}</p>}
          <button className="cr-btn cr-btn--ghost" onClick={() => void scan()} disabled={!!busy || mine.length === 0} data-testid="scan-inbox-btn"><span>{busy === 'scan' ? 'Reading…' : seal ? 'Open released names' : 'List shortlisted applications'}</span></button>
        </>
      )}
      {err && <p className="cr-err" role="alert">{err}</p>}
      {rows && rows.length === 0 && <p>No releases yet.</p>}
      {rows && rows.length > 0 && (
        <ul className="cr-inboxlist">
          {rows.map((r) => (
            <li key={r.appId}>
              <p className="cr-mono">Job #{r.jobId.toString()} · application {r.appId.slice(0, 14)}… · <Tag kind="LIVE" /> {r.status === 3 ? 'shortlisted, not released yet' : 'released'}</p>
              {r.opened?.identity && (
                <dl className="cr-identity">
                  <div><dt>Name</dt><dd>{r.opened.identity.name}</dd></div>
                  <div><dt>Contact</dt><dd>{r.opened.identity.contact}</dd></div>
                  {r.opened.identity.payoutAddress && <div><dt>Payout</dt><dd className="cr-mono">{r.opened.identity.payoutAddress}</dd></div>}
                </dl>
              )}
              {r.opened && !r.opened.ok && <p className="cr-err">The released key does not match the commitment on chain. Ack it as bad.</p>}
              {r.err && <p className="cr-err">{r.err}</p>}
              {r.status === 4 && r.opened && (r.ack ? <p className="cr-fine">Ack on chain: {r.ack === 1 ? 'key opens' : 'bad key'}{r.ackTx ? <> · <Link to={`/check/${r.ackTx}`}>{r.ackTx.slice(0, 18)}…</Link></> : null}</p> : (
                <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => void ack(r)} disabled={!!busy}><span>{busy === r.appId ? 'Waiting for QoreX…' : 'Ack with QoreX'}</span></button>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
