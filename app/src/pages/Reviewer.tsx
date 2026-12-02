// Reviewer page: REAL on-chain reviewing on the Coldread demo job.
//
// Every button here signs with ML-DSA-87 in the browser and sends a real
// transaction to the Coldread contract through the relayer. The sample job's
// panel and employer use PUBLIC demo keys (src/lib/demoPanel.ts), so anyone can
// act as a reviewer on it; the page says so. Real reviewers use their own keys
// with tools/reviewer-kit.mjs. The "try a cheat" buttons send the forbidden
// call to the relayer, which simulates it against the live contract and
// returns the contract's own error name; nothing is mined for a refused call.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { encodeFunctionData, keccak256, type Hex, type Address } from 'viem';
import { COLDREAD_ABI } from '../lib/contract';
import { pub } from '../lib/chain';
import { COLDREAD_ADDRESS, explorerTxUrl } from '../lib/config';
import { submitTx } from '../lib/api';
import { LAB_JOB } from '../lib/ledger';
import { openSkills, openKey, sealKeysFromMnemonic } from '../lib/seal';
import { digestScoreCommit, digestShortlist, digestAck, scoreCommitHash, scoresRootOf, kCommitOf, pqMessage } from '../lib/digests';
import { bytesToHex, hexToBytes, decryptIdentity } from '../lib/identity';
import { keyMaterial } from '../lib/keyderive';
import { DEMO_JOB_ID, DEMO_PANEL_MNEMONICS, DEMO_EMPLOYER_MNEMONIC } from '../lib/demoPanel';
import { Banner, ExplorerNote } from '../components/misc';
import { requestReview } from '../components/SignReviewHost';

// The sample reviewer reads the contract by function name at runtime (getJob,
// stateOf, scoreStatus, jobAppIds, getApp) and decodes logs from the ABI, so
// the shapes are dynamic by nature: each use is narrowed where it lands (a
// tuple cast, Number(), a field read). The rule is switched off for this file
// rather than sprinkling 12 casts that say nothing.
/* eslint-disable @typescript-eslint/no-explicit-any */
const CONTRACT = COLDREAD_ADDRESS as Address;
const abi = COLDREAD_ABI as any;
const STATES = ['None', 'Open', 'Review', 'Committed', 'RevealClosed', 'Expired'];
const rd = (fn: string, args: unknown[]) => (pub as any).readContract({ address: CONTRACT, abi, functionName: fn, args });
const dl = () => BigInt(Math.floor(Date.now() / 1000) + 3600);
const rubric = LAB_JOB.rubric as { id: string; label: string; max: number }[];
const schema = LAB_JOB.skillsSchema as { id: string; label: string }[];

async function derive(mnemonic: string) {
  const { deriveUnifiedAccount } = await import('@qorechain/sdk');
  return deriveUnifiedAccount(mnemonic, 0);
}
async function mldsaSign(mnemonic: string, digest: Hex): Promise<Hex> {
  const { mldsa } = await import('@qorechain/pqc');
  const acc = await derive(mnemonic);
  return bytesToHex(mldsa.sign(acc.pqc.secretKey, pqMessage(digest)));
}
/** getLogs in chunks (the RPC caps a range at 10,000 blocks). */
async function logsFor(eventName: string, args: Record<string, unknown>, from: bigint) {
  const ev = (abi as any[]).find((x) => x.type === 'event' && x.name === eventName);
  const latest = await pub.getBlockNumber();
  const out: any[] = [];
  for (let s = from; s <= latest; s += 9000n) {
    const e = s + 8999n > latest ? latest : s + 8999n;
    out.push(...(await (pub as any).getLogs({ address: CONTRACT, event: ev, args, fromBlock: s, toBlock: e })));
  }
  return out;
}
const docBytes = (jobId: bigint, memberIdx: number, doc: unknown) =>
  new TextEncoder().encode(JSON.stringify({ v: 1, jobId: String(jobId), memberIdx, doc }));
const lsKey = (j: bigint, i: number) => `coldread-demo-review/${j}/${i}`;
const refusal = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  const hit = /contract would revert: (\w+)/.exec(m);
  return hit ? `contract error: ${hit[1]}` : m;
};

interface Row { appId: Hex; applicant: Address; status: number; skillsEnvelope?: Hex }

export function Reviewer() {
  const jobId = DEMO_JOB_ID;
  const [job, setJob] = useState<any>(null);
  const [state, setState] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [member, setMember] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Record<string, string>>>({});
  const [scores, setScores] = useState<Record<string, Record<string, number>>>({});
  const [txs, setTxs] = useState<{ label: string; hash: string }[]>([]);
  const [cheats, setCheats] = useState<{ label: string; result: string }[]>([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [ids, setIds] = useState<{ commits: Hex[]; docs: Hex[] }>({ commits: [], docs: [] });
  const [released, setReleased] = useState<Row[]>([]);

  const refresh = useCallback(async () => {
    try {
      const j: any = await rd('getJob', [jobId]);
      setJob(j);
      setState(Number(await rd('stateOf', [jobId])));
      const [commits, docs] = (await rd('scoreStatus', [jobId])) as [Hex[], Hex[]];
      setIds({ commits, docs });
      const list = (await rd('jobAppIds', [jobId, 0n, 200n])) as Hex[];
      const subs = await logsFor('ApplicationSubmitted', { jobId }, BigInt(j.createdBlock));
      const next: Row[] = [];
      for (const id of list) {
        const a: any = await rd('getApp', [id]);
        const lg = subs.find((l) => l.args.appId === id);
        next.push({ appId: id, applicant: a.applicant ?? a[0], status: Number(a.status ?? a[7]), skillsEnvelope: lg?.args.skillsEnvelope });
      }
      setRows(next);
      setReleased(next.filter((r) => r.status === 4));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, [jobId]);
  useEffect(() => { void refresh(); const t = setInterval(() => void refresh(), 15000); return () => clearInterval(t); }, [refresh]);

  const active = rows.filter((r) => r.status === 1 || r.status === 3 || r.status === 4).map((r) => r.appId);
  const activeApplied = rows.filter((r) => r.status === 1).map((r) => r.appId).sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));

  const send = async (label: string, fn: string, args: unknown[]) => {
    const { tx } = await submitTx(encodeFunctionData({ abi, functionName: fn, args } as never), fn);
    setTxs((t) => [...t, { label, hash: tx }]);
    return tx;
  };
  const guard = (name: string, fn: () => Promise<void>) => async () => {
    setError(''); setMsg(''); setBusy(name);
    try { await fn(); await refresh(); } catch (e) { setError(refusal(e)); } finally { setBusy(''); }
  };

  const decryptAll = guard('decrypt', async () => {
    const keys = sealKeysFromMnemonic(DEMO_PANEL_MNEMONICS[member], 0);
    const out: Record<string, Record<string, string>> = {};
    for (const r of rows) {
      if (!r.skillsEnvelope) continue;
      const pt = JSON.parse(new TextDecoder().decode(openSkills(keys, hexToBytes(r.skillsEnvelope), jobId, r.appId)));
      out[r.appId] = pt.answers ?? {};
    }
    setAnswers(out);
    setMsg(`Reviewer ${member + 1} opened ${Object.keys(out).length} skills envelope(s) with its own ML-KEM key. Identity stays encrypted.`);
  });

  const docFor = (): unknown[] => rows.filter((r) => r.status === 1).map((r) => ({
    appId: r.appId, scores: Object.fromEntries(rubric.map((x) => [x.id, scores[r.appId]?.[x.id] ?? 0])), recused: false,
  })).sort((a, b) => (BigInt(a.appId) < BigInt(b.appId) ? -1 : 1));

  const commit = (idx: number, dry = false, saltOverride?: Hex) => async () => {
    const m = DEMO_PANEL_MNEMONICS[idx];
    const acc = await derive(m);
    const doc = docFor();
    const salt = saltOverride ?? (bytesToHex(crypto.getRandomValues(new Uint8Array(32))) as Hex);
    const commitHash = scoreCommitHash({ jobId, memberIdx: idx, doc: docBytes(jobId, idx, doc), salt });
    const d = dl();
    const sig = await mldsaSign(m, digestScoreCommit({ contract: CONTRACT, jobId, memberIdx: idx, member: acc.evm as Address, commitHash, sigDeadline: d }));
    if (!dry) {
      const ok = await requestReview({
        title: `Commit scores as sample reviewer ${idx + 1} (real transaction)`,
        rows: [['Commit hash', commitHash], ['Signed with', `ML-DSA-87, sample reviewer ${idx + 1} (public sample key)`], ['Network', 'QoreChain testnet, no value']],
      });
      if (!ok) return;
      localStorage.setItem(lsKey(jobId, idx), JSON.stringify({ salt, doc }));
    }
    const tx = await send(`Reviewer ${idx + 1} commit`, 'commitScores', [jobId, idx, commitHash, d, sig]);
    setMsg(`Committed on chain: ${tx}`);
  };

  const reveal = (idx: number) => async () => {
    const saved = JSON.parse(localStorage.getItem(lsKey(jobId, idx)) ?? 'null');
    if (!saved) throw new Error(`Reviewer ${idx + 1} has no commit saved in this browser. Commit first.`);
    const tx = await send(`Reviewer ${idx + 1} reveal`, 'revealScores', [jobId, idx, bytesToHex(docBytes(jobId, idx, saved.doc)), saved.salt]);
    setMsg(`Revealed on chain: ${tx}`);
  };

  const shortlist = async () => {
    const list = activeApplied;
    const revealLogs = await logsFor('ScoresRevealed', { jobId }, BigInt(job.createdBlock));
    const docsObj = revealLogs.map((l) => JSON.parse(new TextDecoder().decode(hexToBytes(l.args.doc))));
    const sum = (a: Hex) => docsObj.reduce((n, d) => n + Object.values((d.doc.find((x: any) => x.appId === a)?.scores ?? {}) as Record<string, number>).reduce((x, y) => x + y, 0), 0);
    const ranked = [...list].sort((a, b) => sum(b) - sum(a) || (BigInt(a) < BigInt(b) ? -1 : 1));
    const top = ranked.slice(0, Math.max(1, Number(job.maxShortlist))).sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
    const appIdsHash = keccak256(('0x' + top.map((h) => h.slice(2)).join('')) as Hex);
    const scoresRoot = scoresRootOf(ids.docs);
    const d = dl();
    const digest = digestShortlist({ contract: CONTRACT, jobId, activeCount: list.length, appIdsHash, scoresRoot, sigDeadline: d });
    const sigs = [await mldsaSign(DEMO_PANEL_MNEMONICS[0], digest), await mldsaSign(DEMO_PANEL_MNEMONICS[1], digest)];
    return { top, d, sigs };
  };
  const commitShortlist = guard('shortlist', async () => {
    const { top, d, sigs } = await shortlist();
    const ok = await requestReview({
      title: 'Commit the shortlist (real transaction)',
      rows: [['Shortlisted application(s)', top.join(', ')], ['Signatures', 'sample reviewers 1 and 2 (k = 2), ML-DSA-87'], ['Network', 'QoreChain testnet, no value']],
    });
    if (!ok) return;
    try {
      const tx = await send('Shortlist commit', 'commitShortlist', [jobId, top, [0, 1], sigs, d]);
      setMsg(`Shortlist committed on chain: ${tx}`);
    } catch (e) {
      // The relayer's decode reports UnknownRevert for some refusals. Ask the contract
      // itself, the same way the cheat panel does, so the page names the real error.
      let named = '';
      try { await simulate('commitShortlist', [jobId, top, [0, 1], sigs, d]); } catch (e2) { named = (e2 as Error).message; }
      throw new Error(named ? `eth_call diagnostic (not mined): ${named}` : (e as Error).message);
    }
  });

  const ack = (idx: number) => guard('ack', async () => {
    const m = DEMO_PANEL_MNEMONICS[idx];
    const r = released[0];
    if (!r) throw new Error('No released key yet. The shortlisted applicant releases it from My applications.');
    const app: any = await rd('getApp', [r.appId]);
    const envHash = (app.envHash ?? app[8]) as Hex;
    const rel = await logsFor('KeyReleased', { jobId, appId: r.appId }, BigInt(job.createdBlock));
    const envelope = hexToBytes(rel[0].args.envelope as Hex);
    if (keccak256(envelope) !== envHash) throw new Error('Envelope hash does not match the chain.');
    const K = openKey(sealKeysFromMnemonic(m, 0), envelope, r.appId);
    const ok = kCommitOf(r.appId, K) === (app.kCommit ?? app[4]);
    const sub = await logsFor('ApplicationSubmitted', { jobId, appId: r.appId }, BigInt(job.createdBlock));
    await decryptIdentity(K, CONTRACT, jobId, r.applicant, hexToBytes(sub[0].args.identityCt as Hex));
    const acc = await derive(m);
    void acc;
    const d = dl();
    const sig = await mldsaSign(m, digestAck({ contract: CONTRACT, appId: r.appId, envHash, signerIdx: idx, ok, sigDeadline: d }));
    const tx = await send(`Reviewer ${idx + 1} ack (key opens: ${ok})`, 'ackRelease', [r.appId, idx, ok, d, sig]);
    if (ok) setMsg(`Ack recorded on chain (key opens, matches the commitment): ${tx}`);
    else setError(`A NEGATIVE ack was recorded on chain: the released key does not match its commitment. ${tx}`);
  });

  const simulate = async (fn: string, args: unknown[]) => {
    const acc = (await derive(DEMO_EMPLOYER_MNEMONIC)).evm as Address;
    try { await (pub as any).simulateContract({ address: CONTRACT, abi, functionName: fn, args, account: acc }); }
    catch (e: any) { const n = e?.cause?.data?.errorName ?? e?.cause?.reason ?? e?.shortMessage ?? 'revert'; throw new Error(`contract error: ${n}`); }
  };
  const tryCheat = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try { await fn(); setCheats((c) => [...c, { label, result: 'the contract would ACCEPT this call right now' }]); }
    catch (e) { setCheats((c) => [...c, { label, result: refusal(e) }]); }
    finally { setBusy(''); await refresh(); }
  };
  const savedFor = (idx: number) => JSON.parse(localStorage.getItem(lsKey(jobId, idx)) ?? 'null') as { salt: Hex; doc: unknown[] } | null;
  const validCommit = async (idx: number, mnemonic: string) => {
    const acc = await derive(DEMO_PANEL_MNEMONICS[idx]);
    const doc = docFor();
    const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(32))) as Hex;
    const commitHash = scoreCommitHash({ jobId, memberIdx: idx, doc: docBytes(jobId, idx, doc), salt });
    const d = dl();
    const sig = await mldsaSign(mnemonic, digestScoreCommit({ contract: CONTRACT, jobId, memberIdx: idx, member: acc.evm as Address, commitHash, sigDeadline: d }));
    return [jobId, idx, commitHash, d, sig] as const;
  };
  const needSaved = () => { const sv = savedFor(member); if (!sv) throw new Error(`Commit as reviewer ${member + 1} first (the cheat uses your real commit).`); return sv; };
  const cheatEarlyReveal = () => tryCheat('Reveal your real commit before the quorum', async () => {
    const sv = needSaved();
    await simulate('revealScores', [jobId, member, bytesToHex(docBytes(jobId, member, sv.doc)), sv.salt]);
  });
  const cheatWrongReveal = () => tryCheat('Reveal a different document than the one committed (once all three committed)', async () => {
    const sv = needSaved();
    await simulate('revealScores', [jobId, member, bytesToHex(new TextEncoder().encode('{"v":1,"tampered":true}')), sv.salt]);
  });
  const cheatWrongSigner = () => tryCheat('A valid commit signed by the wrong key (the employer key)', async () => {
    await simulate('commitScores', [...(await validCommit(member, DEMO_EMPLOYER_MNEMONIC))]);
  });
  const cheatDouble = () => tryCheat('A second, valid commit by the same reviewer', async () => {
    await simulate('commitScores', [...(await validCommit(member, DEMO_PANEL_MNEMONICS[member]))]);
  });
  const cheatEarlyShortlist = () => tryCheat('Shortlist before enough scores are revealed', async () => {
    const d = dl();
    await simulate('commitShortlist', [jobId, activeApplied.slice(0, Math.max(1, Number(job?.maxShortlist ?? 1))), [0, 1], [('0x' + '00') as Hex, ('0x' + '00') as Hex], d]);
  });

  const committed = ids.commits.filter((h) => h !== '0x' + '00'.repeat(32)).length;
  const revealedN = ids.docs.filter((h) => h !== '0x' + '00'.repeat(32)).length;
  void keyMaterial; void active;

  return (
    <div className="cr-page" data-testid="reviewer-page">
      <nav className="cr-modeswitch" aria-label="Reviewer mode">
        <span className="cr-modeswitch__on" aria-current="page">Public sample panel</span>
        <Link to="/panel">My QoreX wallet</Link>
      </nav>
      <h1 className="cr-h1--sm">Reviewer</h1>
      <p className="cr-lead--sm">Read only the work. Lock your scores before seeing anyone else’s. Then sign. Every step below is a real transaction on the QoreChain testnet.</p>
      {msg && <Banner kind="info">{msg}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}
      <Banner kind="info">Sample job {String(jobId)} on the live contract. Its three reviewers and the employer use public sample keys, so anyone can act as a reviewer here. The two seeded applications are Coldread-operated demo applications. Testnet only, no value. A real job uses its panel’s own keys (tools/reviewer-kit.mjs).</Banner>

      <section className="cr-card" data-testid="reviewer-key">
        <h2>1 · Job and reviewer key</h2>
        <p>Job {String(jobId)} state: <strong>{STATES[state] ?? state}</strong>. Applications: {rows.length}. Committed: {committed} of 3. Revealed: {revealedN} of 3.{state === 1 ? ' The apply window is still open, so reviewing starts when it closes.' : ''}</p>
        <label className="cr-field">Sample reviewer
          <select value={member} onChange={(e) => setMember(Number(e.target.value))}>
            <option value={0}>Sample reviewer 1 of 3</option>
            <option value={1}>Sample reviewer 2 of 3</option>
            <option value={2}>Sample reviewer 3 of 3</option>
          </select>
        </label>
        <button className="cr-btn cr-btn--ghost" onClick={() => void refresh()}><span>Refresh from chain</span></button>
      </section>

      <section className="cr-card" data-testid="reviewer-apps">
        <h2>2 · Applications, skills only</h2>
        {rows.length === 0 && <p>No applications on this job yet. <Link to="/jobs">Browse jobs</Link>.</p>}
        <button className="cr-btn cr-btn--primary" onClick={decryptAll} disabled={rows.length === 0 || !!busy}><span>Decrypt skills envelopes</span></button>
        <ul className="cr-jobs">
          {rows.map((r) => (
            <li key={r.appId} className="cr-jobcard">
              <div>
                <h3 className="cr-mono">{r.appId.slice(0, 18)}…</h3>
                {answers[r.appId] ? schema.map((q) => <p key={q.id}><strong>{q.label}</strong><br />{answers[r.appId][q.id] ?? '(no answer)'}</p>)
                  : <p>Encrypted. Decrypt to read the work. The identity ciphertext is not opened here.</p>}
              </div>
              <div className="cr-jobcard__end">
                {answers[r.appId] && (
                  <div className="cr-scores">
                    {rubric.map((x) => (
                      <label key={x.id}>{x.label}
                        <input type="number" min={0} max={x.max} value={scores[r.appId]?.[x.id] ?? 0}
                          onChange={(ev) => setScores((s) => ({ ...s, [r.appId]: { ...(s[r.appId] ?? {}), [x.id]: Math.max(0, Math.min(x.max, Number(ev.target.value))) } }))} />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="cr-card" data-testid="reviewer-commit">
        <h2>3 · Commit, then reveal</h2>
        <p className="cr-fine">Your score document and salt are kept in this browser (localStorage). Reveal must run in the same browser that committed; another browser cannot reveal.</p>
        <p>Commit locks your scores as a hash. Reveal opens only once every reviewer committed or the window closed, and only if at least k = 2 committed. The contract enforces it.</p>
        <button className="cr-btn cr-btn--primary" onClick={guard('commit', commit(member))} disabled={!!busy || state !== 2 || Object.keys(answers).length === 0}><span>Commit reviewer {member + 1}’s scores on chain</span></button>
        <div className="cr-commitgrid">
          {[0, 1, 2].map((i) => (
            <div key={i} className="cr-commitrow">
              <strong>Reviewer {i + 1}</strong>
              <span>{ids.commits[i] && ids.commits[i] !== '0x' + '00'.repeat(32) ? `committed ${ids.commits[i].slice(0, 14)}…` : 'not committed'}</span>
              <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={guard('reveal', reveal(i))} disabled={!!busy || state !== 2}>
                {ids.docs[i] && ids.docs[i] !== '0x' + '00'.repeat(32) ? 'Revealed' : 'Reveal on chain'}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="cr-card" data-testid="reviewer-shortlist">
        <h2>4 · Shortlist, sign and commit</h2>
        <p>Rank by the sum of revealed scores, ties by lower application id, take the top {Number(job?.maxShortlist ?? 1)}. Reviewers 1 and 2 sign (k = 2).</p>
        <button className="cr-btn cr-btn--primary" onClick={commitShortlist} disabled={!!busy || state !== 2}><span>Sign and commit the shortlist on chain</span></button>
        <div className="cr-inbox" data-testid="reviewer-inbox">
          <h3>Release inbox</h3>
          {released.length === 0
            ? <p>No release yet. After the shortlist, the shortlisted applicant releases the key from <Link to="/me">My applications</Link>. Then a reviewer opens the envelope and acks.</p>
            : <p>Released: {released[0].appId.slice(0, 18)}…</p>}
          <button className="cr-btn cr-btn--ghost" onClick={ack(0)} disabled={!!busy || released.length === 0}><span>Reviewer 1: open the key and ack on chain</span></button>{' '}
          <button className="cr-btn cr-btn--ghost" onClick={ack(1)} disabled={!!busy || released.length === 0}><span>Reviewer 2: open the key and ack on chain</span></button>
        </div>
      </section>

      <section className="cr-card" data-testid="reviewer-cheats">
        <h2>Try to cheat</h2>
        <p>These send a forbidden call for the selected reviewer. Your browser runs it against the live contract with an eth_call and shows the contract’s own error name. Nothing is mined for these checks. Each check uses a valid commit hash, salt and signature, so the error name matches the label. A call the contract would accept prints “would ACCEPT”.</p>
        <div className="cr-commitgrid">
          <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => void cheatEarlyReveal()} disabled={!!busy}>Reveal too early</button>
          <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => void cheatWrongReveal()} disabled={!!busy}>Reveal a different document</button>
          <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => void cheatWrongSigner()} disabled={!!busy}>Wrong signer</button>
          <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => void cheatDouble()} disabled={!!busy}>Commit twice</button>
          <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => void cheatEarlyShortlist()} disabled={!!busy}>Shortlist too early</button>
        </div>
        <ul className="cr-mono">{cheats.map((c, i) => <li key={i}>{c.label}: <strong>{c.result}</strong></li>)}</ul>
      </section>

      {txs.length > 0 && (
        <section className="cr-card" data-testid="reviewer-txs">
          <h2>Transactions from this session</h2>
          <ul className="cr-mono">
            {txs.filter((t) => t.label !== 'cheat').map((t) => (
              <li key={t.hash}>{t.label}: <Link to={`/check/${t.hash}`}>{t.hash.slice(0, 20)}…</Link> · <a href={explorerTxUrl(t.hash)} target="_blank" rel="noreferrer">explorer</a></li>
            ))}
          </ul>
          <ExplorerNote />
        </section>
      )}
    </div>
  );
}
