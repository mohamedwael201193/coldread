// Guided in-page setup of an employer inbox key, for a QoreX wallet that has
// no ML-KEM-1024 key. The heavy module (lib/inbox.ts) loads only on use.
import { useEffect, useMemo, useState } from 'react';
import { addrUrl } from '../lib/config';
import type { QorexAccount } from '../lib/wallet';
import type { InboxForJob } from '../lib/postJob';
import { Steps, type Step } from './Steps';

type Inbox = Awaited<ReturnType<typeof import('../lib/inbox')['inboxFromWords']>>;
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const pick3 = () => { const s = new Set<number>(); while (s.size < 3) s.add(Math.floor(Math.random() * 24)); return [...s].sort((a, b) => a - b); };

export function InboxKeySetup({ acct, onReady }: { acct: QorexAccount; onReady: (i: InboxForJob | null, inboxQor?: string) => void }) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [saved, setSaved] = useState(false);
  const [quiz, setQuiz] = useState<number[]>([]);
  const [answers, setAnswers] = useState<string[]>(['', '', '']);
  const [funded, setFunded] = useState<boolean | null>(null);
  const [fundTx, setFundTx] = useState('');
  const [pqTx, setPqTx] = useState('');
  const [kemTx, setKemTx] = useState('');
  const [pqDone, setPqDone] = useState(false);
  const [stage, setStage] = useState<'idle' | 'funding' | 'pq' | 'kem' | 'ready'>('idle');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const refresh = async (i: Inbox) => {
    const m = await import('../lib/inbox');
    const kem = await m.inboxKemState(i);
    if (kem === 'this-key') { setStage('ready'); onReady({ pin: m.inboxPin(i), kemHash: m.inboxKemHash(i) }, i.qor); return; }
    const pq = await m.inboxPqRegistered(i).catch(() => false);
    setPqDone(pq);
    if (kem === 'other-key') setErr('This inbox address already has a different ML-KEM key. Make a new inbox key.');
    setFunded((await m.balanceUqor(i.qor)) >= m.inboxFeesNeeded(pq));
  };

  // A key made earlier in this browser for this wallet comes back from the vault.
  useEffect(() => {
    let off = false;
    void (async () => {
      const m = await import('../lib/inbox');
      const i = await m.loadInbox(acct.qor).catch(() => null);
      if (off || !i) return;
      setInbox(i); setSaved(true);
      await refresh(i).catch((e) => setErr(errText(e)));
    })();
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acct.qor]);

  const make = async () => {
    setBusy('make'); setErr('');
    try {
      const m = await import('../lib/inbox');
      setInbox(await m.inboxFromWords(m.newInboxWords()));
      setQuiz(pick3()); setAnswers(['', '', '']);
    } catch (e) { setErr(errText(e)); } finally { setBusy(''); }
  };

  const words = useMemo(() => inbox?.words.split(' ') ?? [], [inbox]);
  const quizOk = quiz.length === 3 && quiz.every((q, k) => answers[k].trim().toLowerCase() === words[q]);

  const download = async () => {
    if (!inbox) return;
    const m = await import('../lib/inbox');
    const url = URL.createObjectURL(new Blob([m.sealFileOf(inbox)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `coldread-inbox-seal-keys-${inbox.qor.slice(0, 12)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const keep = async () => {
    if (!inbox) return;
    setBusy('keep'); setErr('');
    try { const m = await import('../lib/inbox'); await m.saveInbox(acct.qor, inbox); setSaved(true); await refresh(inbox); }
    catch (e) { setErr(errText(e)); } finally { setBusy(''); }
  };

  const fund = async () => {
    if (!inbox) return;
    setBusy('fund'); setErr(''); setStage('funding');
    try {
      const m = await import('../lib/inbox');
      setFundTx(await m.fundFromQorex(acct.qor, inbox.qor));
      const need = m.inboxFeesNeeded(pqDone);
      for (let t = 0; t < 15 && (await m.balanceUqor(inbox.qor)) < need; t++) await new Promise((r) => setTimeout(r, 2000));
      setFunded((await m.balanceUqor(inbox.qor)) >= need);
      setStage('idle');
    } catch (e) { setErr(errText(e)); setStage('idle'); } finally { setBusy(''); }
  };

  const register = async () => {
    if (!inbox) return;
    setBusy('reg'); setErr(''); setStage('pq');
    try {
      const m = await import('../lib/inbox');
      await m.registerInbox(inbox, acct.qor, (s, tx) => { if (s === 'pq') { if (tx) setPqTx(tx); setPqDone(true); setStage('kem'); } else if (tx) setKemTx(tx); });
      await refresh(inbox);
    } catch (e) { setErr(errText(e)); setStage('idle'); } finally { setBusy(''); }
  };

  const steps: Step[] = [
    { label: 'Inbox key made here', state: saved ? 'done' : inbox ? 'active' : 'todo', detail: inbox ? 'backed up' : '24 new words' },
    { label: 'Fees from QoreX', state: funded || stage === 'ready' ? 'done' : stage === 'funding' ? 'active' : 'todo', detail: stage === 'funding' ? 'Approve the transfer in QoreX' : '0.25 QOR', tx: fundTx || undefined },
    { label: 'ML-DSA-87 key', state: pqDone || stage === 'kem' || stage === 'ready' ? 'done' : stage === 'pq' ? 'active' : 'todo', detail: 'signed by the inbox', tx: pqTx || undefined },
    { label: 'ML-KEM-1024 key', state: stage === 'ready' ? 'done' : stage === 'kem' ? 'active' : 'todo', detail: 'signed by the inbox', tx: kemTx || undefined },
  ];

  return (
    <div className="cr-inboxkey" data-testid="inbox-key-setup">
      <h3>Your wallet has no ML-KEM-1024 key yet. Set up an inbox key here.</h3>
      <p>
        QoreX does not let a website register an encryption key for your wallet, and that is right: a page that could replace your
        key could redirect everything sealed to you. So this page leaves your wallet's keys alone and makes a separate <b>inbox key</b> in
        this tab. QoreX stays your identity: it pays the inbox's fees, signs the job (which names this inbox and pins its key hash),
        and signs every ack. The inbox only decrypts the names applicants release to you.
      </p>
      <Steps label="Inbox key setup" steps={steps} />

      {!inbox && (
        <button className="cr-btn cr-btn--primary" onClick={() => void make()} disabled={!!busy} data-testid="inbox-make-btn">
          <span>{busy === 'make' ? 'Making…' : 'Make an inbox key in this browser'}</span>
        </button>
      )}

      {inbox && !saved && (
        <>
          <p><b>Write these 24 words down.</b> With the seal-key file, they are the only way to open released names on another device.</p>
          <ol className="cr-words" data-testid="inbox-words">{words.map((w, i) => <li key={i}><span>{i + 1}</span> {w}</li>)}</ol>
          <p className="cr-fine">
            <button type="button" className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => void download()} data-testid="inbox-sealfile-btn"><span>Download the seal-key file</span></button>
          </p>
          <p>To continue, type back words {quiz.map((i) => i + 1).join(', ')}:</p>
          <div className="cr-quiz">
            {quiz.map((idx, k) => (
              <label key={idx}>Word {idx + 1}
                <input value={answers[k]} autoComplete="off" spellCheck={false} data-testid={`inbox-quiz-${k}`}
                  onChange={(e) => setAnswers(answers.map((a, j) => (j === k ? e.target.value : a)))} />
              </label>
            ))}
          </div>
          <button className="cr-btn cr-btn--primary" disabled={!quizOk || !!busy} onClick={() => void keep()} data-testid="inbox-keep-btn"><span>I saved them, keep this inbox key</span></button>
        </>
      )}

      {inbox && saved && stage !== 'ready' && (
        <>
          <p className="cr-fine">Inbox address <a className="cr-mono" href={addrUrl(inbox.qor)} target="_blank" rel="noreferrer">{inbox.qor}</a>. Its words are kept in this browser's encrypted vault for this wallet.</p>
          {!funded ? (
            <button className="cr-btn cr-btn--primary" onClick={() => void fund()} disabled={!!busy} data-testid="inbox-fund-btn">
              <span>{busy === 'fund' ? 'Waiting for QoreX…' : 'Send 0.25 QOR for fees from QoreX'}</span>
            </button>
          ) : (
            <button className="cr-btn cr-btn--primary" onClick={() => void register()} disabled={!!busy} data-testid="inbox-register-btn">
              <span>{busy === 'reg' ? 'Registering…' : 'Register the inbox keys'}</span>
            </button>
          )}
        </>
      )}

      {stage === 'ready' && inbox && (
        <p data-testid="inbox-ready"><b>Inbox key ready.</b> Jobs you post now seal names to <span className="cr-mono">{inbox.qor}</span>; release them in the inbox below.</p>
      )}
      {err && <p className="cr-err" role="alert">{err}</p>}
      <details className="cr-fine">
        <summary>Prefer the command line?</summary>
        Register the ML-KEM key for the wallet itself from its recovery phrase, on your machine:
        <code className="cr-codeline">node tools/qorex-kit.mjs register-kem --phrase-file my-phrase.txt</code>
        then <code className="cr-codeline">node tools/qorex-kit.mjs card --phrase-file my-phrase.txt</code>, and check the keys again.
      </details>
    </div>
  );
}
