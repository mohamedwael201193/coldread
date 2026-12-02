// Candidate apply flow (plan §8.4): consent → recovery words → funding +
// PoP → two-part form with leak check → review → submit → receipt.
//
// Two modes. LAB (job lab-1): the full local crypto runs for real (keygen,
// seal to sample panel keys, AES identity lock, ML-DSA signature, hashes) and
// the receipt is labelled LAB — no chain transaction is made, and the page
// says so. LIVE: the same code funds the throwaway account, registers the
// key with PoP, and submits through /api/tx.
//
// Secrets (master, K) live only in memory and in the encrypted vault.
// They never enter a request body, URL, log or localStorage.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { keccak256, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { LAB_JOB, feeLine } from '../lib/ledger';
import { keyMaterial, masterToWords, newMaster } from '../lib/keyderive';
import { appIdOf, digestApply, kCommitOf } from '../lib/digests';
import { decryptIdentity, encryptIdentity, bytesToHex } from '../lib/identity';
import { sealSkills, sealKeysFromMnemonic, type SealRecipient } from '../lib/seal';
import { loadLiveRecipients } from '../lib/liveRecipients';
import { leakCheck, leakBlocksSubmit, leakNeedsAck, type LeakFinding } from '../lib/leakcheck';
import { submitTx } from '../lib/api';
import { deployed, contractAddress } from '../lib/chain';
import { vaultSet } from '../lib/store';
import { saveLocalApp, vaultKeyFor } from '../lib/localApps';
import { requestReview } from '../components/SignReviewHost';
import { Tag } from '../components/bits';
import { Steps, type Step } from '../components/Steps';
import { Banner, ByteCounter, LeakPanel, BackLink, TxLink } from '../components/misc';
import { useJobDoc } from '../lib/jobMeta';

// Public BIP-39 test-vector mnemonic — LAB sample panel keys ONLY. These are
// demo keys printed in every BIP-39 test suite; they hold nothing real and
// are labelled LAB everywhere they are used.
export const LAB_DEMO_MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
export const labDemoRecipients = (): SealRecipient[] =>
  [0, 1, 2].map((i) => {
    const k = sealKeysFromMnemonic(LAB_DEMO_MNEMONIC, i);
    return { mlkemPublicKey: k.mlkemPublicKey, x25519PublicKey: k.x25519PublicKey };
  });

const utf8 = (s: string) => new TextEncoder().encode(s);

export function Apply() {
  const { id } = useParams();
  const isLab = id === 'lab-1';
  const isLive = !isLab && deployed && /^\d+$/.test(id ?? '');
  // A live job's title and questions come from the job text pinned on chain (keccak256(meta) == metaHash).
  const jobDoc = useJobDoc(isLive ? BigInt(id as string) : null).data;
  const job = isLab ? LAB_JOB : {
    ...LAB_JOB,
    title: jobDoc?.title ? `${jobDoc.title} (job #${id})` : `On-chain job #${id}`,
    description: jobDoc?.description ?? LAB_JOB.description,
    skillsSchema: jobDoc?.skillsSchema?.length ? jobDoc.skillsSchema : LAB_JOB.skillsSchema,
    label: 'LIVE',
    fee: { amount: '—', currency: '—', payer: '—', status: 'No fee set by the owner' },
  };
  const [step, setStep] = useState(0);
  const [consent, setConsent] = useState({ adult: false, oneApp: false, read: false });
  const [master, setMaster] = useState<Uint8Array | null>(null);
  const [words, setWords] = useState<string[]>([]);
  const [quizIdx, setQuizIdx] = useState<number[]>([]);
  const [quizAns, setQuizAns] = useState<string[]>(['', '', '']);
  const [quizOk, setQuizOk] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({ q1: '', q2: '' });
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [payout, setPayout] = useState('');
  const [ackWarn, setAckWarn] = useState(false);
  const [delayMin, setDelayMin] = useState(0);
  const schemaKey = job.skillsSchema.map((q) => q.id).join(',');
  useEffect(() => {
    setAnswers((a) => Object.fromEntries(schemaKey.split(',').map((k) => [k, a[k] ?? ''])));
  }, [schemaKey]);
  const [busy, setBusy] = useState('');
  const [prog, setProg] = useState<Step[] | null>(null);
  // For a live job: which keys will the application be sealed to? Read from the chain, fail closed.
  const [keysInfo, setKeysInfo] = useState<{ kind: 'checking' | 'real' | 'lab' | 'error'; text: string }>({ kind: 'checking', text: 'Checking the panel keys on the chain…' });
  useEffect(() => {
    if (!isLive) return;
    let off = false;
    loadLiveRecipients(BigInt(id ?? '0'))
      .then((r) => { if (!off) setKeysInfo(r ? { kind: 'real', text: `Sealing to ${r.length} panel members' ML-KEM-1024 keys (${r[0]?.mlkemPublicKey.length.toLocaleString('en-US') ?? '?'} bytes each, read from chain): verified against the chain pins (Coldread-operated keys)` } : { kind: 'lab', text: 'Sealing to 3 reviewers: LAB sample keys, public. This job is a LAB smoke job, so the skills part is NOT private' }); })
      .catch((e) => { if (!off) setKeysInfo({ kind: 'error', text: `Panel keys could not be verified: ${e instanceof Error ? e.message : String(e)}. Applying is blocked until they verify.` }); });
    return () => { off = true; };
  }, [isLive, id]);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<null | {
    appId: Hex; applicant: string; skillsHash: Hex; identityHash: Hex; kCommit: Hex;
    skillsEnvBytes: number; identityCtBytes: number; tx?: string; fundTx?: string; registerTx?: string; block?: number;
  }>(null);
  const leakTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [leaks, setLeaks] = useState<LeakFinding[]>([]);

  const [liveBlock, setLiveBlock] = useState('');
  useEffect(() => {
    if (!isLive) return;
    let dead = false;
    (async () => {
      try {
        const { nextJobId, readJob } = await import('../lib/chain');
        const n = await nextJobId();
        if (BigInt(id ?? '0') > n || BigInt(id ?? '0') === 0n) { if (!dead) setLiveBlock('No such job on chain.'); return; }
        const { job: j } = await readJob(BigInt(id ?? '0'));
        const jr = j as unknown as Record<string, unknown> & ArrayLike<unknown>;
        const dl = Number(jr['applyDeadline'] ?? jr[8]);
        if (dl && dl * 1000 < Date.now()) setLiveBlock('Applications for this job are closed (apply deadline passed).');
      } catch { /* leave the form; the chain will refuse a bad apply */ }
    })();
    return () => { dead = true; };
  }, [id, isLive]);

  const skillsPlain = useMemo(() => {
    if (!master) return '';
    return JSON.stringify({ v: 1, jobId: id, answers, tools: [], edl: '' });
  }, [answers, id, master]);

  const runLeak = useCallback((text: string) => {
    if (leakTimer.current) clearTimeout(leakTimer.current);
    leakTimer.current = setTimeout(() => {
      setLeaks(leakCheck(text, { ownNameTokens: name.split(/\s+/), placeNames: [] }));
    }, 300);
  }, [name]);

  useEffect(() => { runLeak(Object.values(answers).join('\n')); }, [answers, runLeak]);

  const startKeys = () => {
    const m = newMaster();
    setMaster(m);
    const w = masterToWords(m).split(' ');
    setWords(w);
    const idx = [...w.keys()].sort(() => Math.random() - 0.5).slice(0, 3).sort((a, b) => a - b);
    setQuizIdx(idx);
    setQuizAns(['', '', '']);
    setQuizOk(false);
    setStep(1);
  };

  const checkQuiz = () => {
    const ok = quizIdx.every((idx, i) => quizAns[i].trim().toLowerCase() === words[idx]);
    setQuizOk(ok);
    if (ok) setStep(2);
    else setError('One of those words does not match. Check your recovery words and try again.');
  };

  const submit = async () => {
    if (!master || !quizOk) return;
    setError('');
    setBusy('Sealing your work to the panel…');
    try {
      const jobId = isLab ? 1n : BigInt(id ?? '0'); // LAB receipts use 1; LIVE uses the job id in the URL.
      const { secp, K } = keyMaterial(master, jobId);
      const account = privateKeyToAccount(`0x${Buffer.from(secp).toString('hex')}` as Hex);
      const applicant = account.address;
      const appId = appIdOf(jobId, applicant);
      const skillsBytes = utf8(skillsPlain);
      if (skillsBytes.length > 6144) throw new Error('Part 1 is over the 6,144-byte limit.');
      const identityPlain = utf8(JSON.stringify({ v: 1, name, contact, payoutAddress: payout || undefined }));
      if (identityPlain.length > 8192) throw new Error('Part 2 is over the 8,192-byte limit.');
      // LAB (job lab-1) and live LAB smoke jobs (no cards in the meta) seal to the public sample keys.
      // A live job with pinned recipient cards seals only to keys verified against the chain pins,
      // and refuses to seal when any check fails.
      const realRecipients = isLab ? null : await loadLiveRecipients(jobId);
      const recipients = realRecipients ?? labDemoRecipients();
      const keysLabel = realRecipients ? `${realRecipients.length} panel members, keys verified against the chain pins (Coldread-operated keys)` : `3 reviewers, LAB sample keys, public: the skills part is NOT private`;
      const skillsEnvelope = sealSkills(
        { jobId, appId, recipients, sealMode: 'hybrid' },
        skillsBytes,
      );
      const identityCt = await encryptIdentity(K, (deployed ? contractAddress : '0x0000000000000000000000000000000000000000') as Hex, jobId, applicant, identityPlain);
      const skillsHash = keccak256(skillsEnvelope);
      const identityHash = keccak256(identityCt);
      const kc = kCommitOf(appId, K);
      // Sanity: the identity roundtrip is checked again after submit, before the receipt is issued.
      const sigDeadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
      const digest = digestApply({
        contract: (deployed ? contractAddress : '0x0000000000000000000000000000000000000000') as Hex,
        jobId, applicant, skillsHash, identityHash, kCommit: kc, sigDeadline,
      });
      const { mldsa } = await import('@qorechain/pqc');
      const { pqMessage } = await import('../lib/digests');
      // Sign with the SAME ML-DSA key that registerKey() registers (the SDK's address-bound derivation).
      const { deriveFromMaster: deriveSigner } = await import('../lib/recipient');
      const signer = await deriveSigner(master);
      const sig = bytesToHex(mldsa.sign(signer.pqc.secretKey, pqMessage(digest)));
      const ok = await requestReview({
        title: 'Review your application',
        rows: [
          ['Job', `${job.title} (${job.label})`],
          ['Throwaway address', applicant],
          ['Application id', appId],
          ['Skills envelope', `${skillsEnvelope.length.toLocaleString()} bytes, sealed to ${keysLabel}`],
          ['Identity ciphertext', `${identityCt.length.toLocaleString()} bytes, AES-256-GCM under K only you hold`],
          ['What is public', 'hashes, sizes, throwaway address — no names'],
        ],
        raw: `apply(jobId=${jobId}, applicant=${applicant}, skillsHash=${skillsHash}, identityHash=${identityHash}, kCommit=${kc}, sigDeadline=${sigDeadline})\ndigest=${digest}\nsig=${sig.slice(0, 66)}… (${sig.length / 2 - 1} bytes)`,
        approveLabel: isLab ? 'Seal and issue LAB receipt' : 'Sign and send',
      });
      if (!ok) { setBusy(''); return; }
      const upd = (i: number, patch: Partial<Step>) => setProg((cur) => (cur ? cur.map((x, k) => (k === i ? { ...x, ...patch } : x)) : cur));
      if (isLive) {
        setProg([
          { label: 'Sealed and signed', state: 'done', detail: `in this tab: ${skillsEnvelope.length.toLocaleString('en-US')}-byte envelope, ML-DSA-87 signature` },
          { label: 'Funding drip', state: 'todo', detail: 'pending' },
          { label: 'Key registration', state: 'todo', detail: 'pending' },
          { label: 'Sent and mined', state: 'todo', detail: 'pending' },
        ]);
      }
      if (delayMin > 0) {
        setBusy(`Waiting ${delayMin} minute(s) to blur timing — keep this tab open…`);
        await new Promise((r) => setTimeout(r, delayMin * 60_000));
      }
      let tx: string | undefined;
      let fundTx: string | undefined;
      let registerTx: string | undefined;
      if (isLive) {
        const { deriveFromMaster, registerKey, keyStatus } = await import('../lib/recipient');
        const acct = await deriveFromMaster(master);
        const { COSMOS_REST } = await import('../lib/config');
        const hasBalance = async () => {
          const r = await fetch(`${COSMOS_REST}/cosmos/bank/v1beta1/balances/${acct.cosmos}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
          return !!r?.balances?.length;
        };
        upd(1, { state: 'active', detail: 'checking the balance' });
        if (!(await hasBalance())) {
          setBusy('Funding the throwaway address (proof of work, then a 0.1 QOR drip)…');
          upd(1, { state: 'active', detail: 'proof of work, then a 0.1 QOR drip' });
          const { fundThrowaway, explainFundError } = await import('../lib/api');
          try {
            fundTx = (await fundThrowaway(jobId, applicant)).tx;
          } catch (fe) {
            upd(1, { state: 'error', detail: 'no drip available, see below' });
            throw new Error(explainFundError(fe, acct.cosmos));
          }
          upd(1, { state: 'active', detail: 'sent, waiting for it to land', tx: fundTx });
          let landed = false;
          for (let i = 0; i < 20 && !landed; i++) {
            landed = await hasBalance();
            if (!landed) await new Promise((res) => setTimeout(res, 3000));
          }
          if (!landed) { upd(1, { state: 'error', detail: 'did not arrive' }); throw new Error('Funding did not arrive. Try again in a minute.'); }
          upd(1, { state: 'done', detail: 'confirmed: 0.1 QOR arrived' });
        } else {
          upd(1, { state: 'done', detail: 'already funded' });
        }
        setBusy('Registering your signing key with proof of possession…');
        upd(2, { state: 'active', detail: 'signing MsgRegisterPQCKeyV2 with proof of possession' });
        const st = await keyStatus(acct.evm as Hex);
        if (!st.registered) registerTx = await registerKey(acct);
        upd(2, { state: 'done', detail: registerTx ? 'confirmed: ML-DSA-87 key on chain' : 'already registered', tx: registerTx });
        upd(3, { state: 'active', detail: 'sent to the relayer, waiting for the block' });
        setBusy('Submitting through the relayer…');
        const { encodeFunctionData } = await import('viem');
        const { COLDREAD_ABI } = await import('../lib/contract');
        const calldata = encodeFunctionData({
          abi: COLDREAD_ABI, functionName: 'submitApplication',
          args: [jobId, applicant, bytesToHex(skillsEnvelope), bytesToHex(identityCt), kc, sigDeadline, sig],
        });
        const sent = await submitTx(calldata, 'apply');
        tx = sent.tx;
        upd(3, { state: 'done', detail: sent.block ? `confirmed in block ${Number(sent.block).toLocaleString('en-US')}` : 'confirmed', tx });
      }
      await vaultSet(vaultKeyFor(appId), Buffer.from(master).toString('hex'));
      if (isLab) {
        const { saveLabEnvelope } = await import('../lib/localApps');
        saveLabEnvelope({
          appId, jobId: id ?? 'lab-1', applicant,
          skillsEnvelopeB64: Buffer.from(skillsEnvelope).toString('base64'),
          identityCtB64: Buffer.from(identityCt).toString('base64'),
          skillsHash, identityHash, kCommit: kc,
        });
      }
      saveLocalApp({
        appId, jobId: id ?? 'lab-1', applicant, skillsHash, identityHash, kCommit: kc,
        tx, fundTx, registerTx, mode: isLab ? 'LAB' : 'LIVE', createdAt: new Date().toISOString(), status: 'Applied',
      });
      // Local roundtrip proof for the receipt (decrypt identity with K).
      const back = await decryptIdentity(K, (deployed ? contractAddress : '0x0000000000000000000000000000000000000000') as Hex, jobId, applicant, identityCt);
      if (new TextDecoder().decode(back) !== new TextDecoder().decode(identityPlain)) {
        throw new Error('Local identity roundtrip failed — refusing to issue a receipt.');
      }
      setReceipt({ appId, applicant, skillsHash, identityHash, kCommit: kc, skillsEnvBytes: skillsEnvelope.length, identityCtBytes: identityCt.length, tx, fundTx, registerTx });
      setStep(5);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setProg((cur) => (cur ? cur.map((x) => (x.state === 'active' ? { ...x, state: 'error' } : x)) : cur));
    } finally {
      setBusy('');
    }
  };

  if (!isLab && isLive && liveBlock) {
    return (
      <div className="cr-page" data-testid="apply-page">
        <BackLink to="/jobs">Jobs</BackLink>
        <h1 className="cr-h1--sm">Apply — job {id}</h1>
        <Banner kind="info">{liveBlock}</Banner>
      </div>
    );
  }

  if (!isLab && !isLive) {
    return (
      <div className="cr-page" data-testid="apply-page">
        <BackLink to="/jobs">Jobs</BackLink>
        <h1 className="cr-h1--sm">Apply — job {id}</h1>
        <Banner kind="info">This job is not open for applications here. Pick an open job from the Jobs page, or try the LAB sample job.</Banner>
      </div>
    );
  }

  return (
    <div className="cr-page" data-testid="apply-page">
      <BackLink to="/jobs">{job.title}</BackLink>
      <p>{isLab ? <><Tag kind="LAB" /> <Tag kind="ILLUSTRATION" title="LAB sample: full local crypto, no chain transaction" /></> : <Tag kind="LIVE" />}</p>
      <h1 className="cr-h1--sm">Apply cold</h1>
      {!isLab && jobDoc?.title && <p className="cr-lead--sm" data-testid="apply-jobtext"><strong>{jobDoc.title}.</strong> {jobDoc.description}</p>}
      <Banner kind="info">
        Names unlock only after the shortlist is signed on chain. You decide whether to release.
        You apply without a wallet so nobody can link you.{' '}
        {isLab ? 'This LAB run seals to sample panel keys and issues a LAB receipt — no chain transaction is made.' : 'This is a real testnet application: it is funded with a small drip, signed with your throwaway key and sent on chain through the relayer. ' + (keysInfo.kind === 'real' ? "The skills part is sealed to the 3 panel members' registered keys, verified against the chain pins." : keysInfo.kind === 'checking' ? 'Checking the panel keys on the chain.' : keysInfo.kind === 'error' ? 'The panel keys could not be verified, so applying is blocked.' : 'The skills part is sealed to the public LAB sample panel keys, not to a real panel.')}
      </Banner>
      {error && <Banner kind="error">{error}</Banner>}
      {busy && !prog && <Banner kind="info">{busy}</Banner>}
      {prog && (
        <section className="cr-card" data-testid="apply-progress" role="status" aria-live="polite">
          <h2>On chain, step by step <Tag kind="LIVE" /></h2>
          <Steps label="Application progress" steps={prog} />
        </section>
      )}

      {step === 0 && (
        <section className="cr-card" data-testid="apply-consent">
          <h2>Before you apply — consent</h2>
          <ul className="cr-consent">
            <li><strong>What is public:</strong> your throwaway address, hashes of your sealed work and locked identity, sizes, and the fact that you applied. No names, ever, until you release.</li>
            <li><strong>Who sees your work:</strong> the 3 panel reviewers. They are asked to read applications only after the apply deadline, and that order is enforced by process, not by a cryptographic time lock: the sealed skills are theirs from the moment you apply. They never see your identity — it is locked under a key only you hold.</li>
            <li><strong>Who sees your identity:</strong> nobody, unless you are shortlisted AND you choose to release. Released keys go to the panel and the employer so they can flag a wrong key.</li>
            <li><strong>What the chain cannot see:</strong> the content of your work or identity, off-chain pressure, or who the reviewers really are.</li>
            <li><strong>Your backup:</strong> 24 recovery words. Lose them and your application can never be released — nobody can recover it for you.</li>
            <li><strong>Fee:</strong> {feeLine(job.fee)}</li>
          </ul>
          <label className="cr-check"><input type="checkbox" checked={consent.adult} onChange={(e) => setConsent({ ...consent, adult: e.target.checked })} /> I am 18 or older.</label>
          <label className="cr-check"><input type="checkbox" checked={consent.oneApp} onChange={(e) => setConsent({ ...consent, oneApp: e.target.checked })} /> One application per person for this job.</label>
          <label className="cr-check"><input type="checkbox" checked={consent.read} onChange={(e) => setConsent({ ...consent, read: e.target.checked })} /> I read what is public and who sees what.</label>
          <button className="cr-btn cr-btn--primary" disabled={!(consent.adult && consent.oneApp && consent.read)} onClick={startKeys}>
            <span>Make my throwaway key</span>
          </button>
        </section>
      )}

      {step === 1 && master && (
        <section className="cr-card" data-testid="apply-words">
          <h2>Your recovery words — write them down</h2>
          <p>These 24 words are the ONLY backup of your key. Lose them and your application can never be released.</p>
          <ol className="cr-words">
            {words.map((w, i) => <li key={i}><span>{i + 1}</span> {w}</li>)}
          </ol>
          <p>To continue, type back words {quizIdx.map((i) => i + 1).join(', ')}:</p>
          <div className="cr-quiz">
            {quizIdx.map((idx, i) => (
              <label key={idx}>Word {idx + 1}
                <input value={quizAns[i]} onChange={(e) => setQuizAns(quizAns.map((a, j) => (j === i ? e.target.value : a)))} autoComplete="off" />
              </label>
            ))}
          </div>
          <button className="cr-btn cr-btn--primary" onClick={checkQuiz} disabled={quizAns.some((a) => !a.trim())}><span>Check my words</span></button>
        </section>
      )}

      {step === 2 && (
        <section className="cr-card" data-testid="apply-fund">
          <h2>Funding and key registration</h2>
          <ul className="cr-checklist">
            <li><span>Throwaway key made in this browser</span> — done</li>
            <li><span>Funding (0.1 QOR drip) and ML-DSA key registration with proof of possession</span> — {isLive ? <><Tag kind="LIVE" /> on this job the step funds the throwaway account with a 0.1 QOR testnet drip, registers its ML-DSA-87 key with proof of possession and reads it back.</> : <><Tag kind="LAB" /> skipped in LAB mode: no chain, no funds move. On a live job this step funds the throwaway account and registers its key, then reads it back.</>}</li>
            <li><span>{isLive ? keysInfo.text : 'Sealing to: 3 reviewers, keys verified: yes'}</span>{isLive ? '' : ' — LAB sample keys (public BIP-39 test mnemonic)'}</li>
          </ul>
          <button className="cr-btn cr-btn--primary" onClick={() => setStep(3)} disabled={isLive && keysInfo.kind === 'error'}><span>Write my application</span></button>
        </section>
      )}

      {step === 3 && (
        <section data-testid="apply-form">
          <div className="cr-card">
            <h2>Part 1 — Your work <span className="cr-fine">(what the panel sees)</span></h2>
            {job.skillsSchema.map((q) => (
              <label key={q.id} className="cr-field">{q.label}
                <textarea value={answers[q.id] ?? ''} maxLength={q.maxChars} rows={4}
                  onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} />
                <ByteCounter used={new TextEncoder().encode(answers[q.id] ?? '').length} max={q.maxChars} />
              </label>
            ))}
            <LeakPanel findings={leaks} />
            {leakNeedsAck(leaks) && !leakBlocksSubmit(leaks) && (
              <label className="cr-check"><input type="checkbox" checked={ackWarn} onChange={(e) => setAckWarn(e.target.checked)} /> I understand the warnings above and accept them.</label>
            )}
          </div>
          <div className="cr-card">
            <h2>Part 2 — Who you are <span className="cr-fine">(locked until you release)</span></h2>
            <label className="cr-field">Name
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            </label>
            <label className="cr-field">Contact (email or handle — only opened after release)
              <input value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="off" />
            </label>
            <label className="cr-field">Payout address (optional)
              <input value={payout} onChange={(e) => setPayout(e.target.value)} autoComplete="off" />
            </label>
            <p className="cr-fine">{isLive ? keysInfo.text : 'Sealing to: 3 reviewers, keys verified: yes (LAB sample keys).'} Identity is AES-256-GCM under K only you hold.</p>
            <label className="cr-field">Optional submit delay, to blur timing (tab must stay open)
              <select value={delayMin} onChange={(e) => setDelayMin(Number(e.target.value))}>
                <option value={0}>No delay</option>
                <option value={1}>1 minute (testing)</option>
                <option value={20}>20 minutes</option>
              </select>
            </label>
          </div>
          <button className="cr-btn cr-btn--primary" disabled={leakBlocksSubmit(leaks) || (leakNeedsAck(leaks) && !ackWarn) || !name.trim() || !contact.trim() || !Object.values(answers).every((a) => a.trim())} onClick={() => setStep(4)}>
            <span>Review my application</span>
          </button>
          {leakBlocksSubmit(leaks) && <p className="cr-fine">Submit is blocked until the flagged items above are removed.</p>}
        </section>
      )}

      {step === 4 && (
        <section className="cr-card" data-testid="apply-review">
          <h2>What will be public</h2>
          <dl className="cr-review__rows">
            <div><dt>Throwaway address</dt><dd className="cr-mono">{master ? privateKeyToAccount(`0x${Buffer.from(keyMaterial(master, 1n).secp).toString('hex')}` as Hex).address : '—'}</dd></div>
            <div><dt>Skills envelope</dt><dd>{isLive && keysInfo.kind === 'real' ? 'sealed to the 3 panel members (Coldread-operated keys, verified against the chain pins)' : 'sealed to 3 reviewers (LAB sample keys)'} · {new TextEncoder().encode(skillsPlain).length.toLocaleString()} bytes of plaintext</dd></div>
            <div><dt>Identity</dt><dd>locked ciphertext · {new TextEncoder().encode(JSON.stringify({ name, contact })).length.toLocaleString()} bytes of plaintext</dd></div>
            <div><dt>Names</dt><dd>never public unless you release after the shortlist</dd></div>
          </dl>
          <button className="cr-btn cr-btn--primary" onClick={submit} disabled={!!busy}><span>Seal and submit</span></button>
        </section>
      )}

      {step === 5 && receipt && (
        <section className="cr-card" data-testid="apply-receipt">
          <h2>Receipt <Tag kind={isLab ? 'LAB' : 'LIVE'} /></h2>
          <dl className="cr-review__rows">
            <div><dt>Application id</dt><dd className="cr-mono">{receipt.appId}</dd></div>
            <div><dt>Throwaway address</dt><dd className="cr-mono">{receipt.applicant}</dd></div>
            <div><dt>Skills hash</dt><dd className="cr-mono">{receipt.skillsHash}</dd></div>
            <div><dt>Identity hash</dt><dd className="cr-mono">{receipt.identityHash}</dd></div>
            <div><dt>kCommit</dt><dd className="cr-mono">{receipt.kCommit}</dd></div>
            <div><dt>Skills envelope</dt><dd>{receipt.skillsEnvBytes.toLocaleString()} bytes</dd></div>
            <div><dt>Identity ciphertext</dt><dd>{receipt.identityCtBytes.toLocaleString()} bytes</dd></div>
            {receipt.fundTx && <div><dt>Funding drip</dt><dd><TxLink hash={receipt.fundTx} /></dd></div>}
            {receipt.registerTx && <div><dt>Key registration</dt><dd><TxLink hash={receipt.registerTx} /></dd></div>}
            {receipt.tx && <div><dt>Application</dt><dd><TxLink hash={receipt.tx} /></dd></div>}
          </dl>
          <p>Keep your 24 recovery words — they are the only way to release your name if you are shortlisted. This receipt is also saved under <strong>My applications</strong>.</p>
          <a className="cr-btn cr-btn--ghost" href={`data:application/json,${encodeURIComponent(JSON.stringify({ ...receipt, label: isLab ? 'LAB' : 'LIVE', jobId: id }, null, 2))}`} download={`coldread-receipt-${receipt.appId.slice(0, 10)}.json`}><span>Download receipt (JSON)</span></a>
        </section>
      )}
    </div>
  );
}
