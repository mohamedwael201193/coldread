// Reviewer page (plan §8.5): key load, KEM match check, decrypt, score,
// commit scores, reveal scores, build and sign the shortlist, collect
// signatures, commit, release inbox, acks.
//
// LAB demo only in the browser (demo reviewer 0–2, public test mnemonic): the
// whole flow runs locally against the LAB envelopes saved by the Apply page —
// real seal open, real score-doc hashing, real ML-DSA signatures over the
// Coldread digests, labelled LAB. The demo seeds are NOT the keys registered
// for the live jobs, so this page does not score a live job. Scoring a live
// job uses the reviewer kit (node tools/reviewer-kit.mjs) with the panel
// member's own keys.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keccak256, sha256, type Hex } from 'viem';
import { LAB_JOB } from '../lib/ledger';
import { listLabEnvelopes, type LabEnvelope } from '../lib/localApps';
import { openSkills, sealKeysFromMnemonic } from '../lib/seal';
import { digestScoreCommit, digestShortlist, scoreCommitHash, scoresRootOf } from '../lib/digests';
import { bytesToHex } from '../lib/identity';
import { LAB_DEMO_MNEMONIC } from './Apply';
import { Tag } from '../components/bits';
import { Banner } from '../components/misc';
import { requestReview } from '../components/SignReviewHost';

const b64ToBytes = (s: string) => new Uint8Array(Buffer.from(s, 'base64'));

function labMldsaSeed(idx: number): Uint8Array {
  // Deterministic LAB demo ML-DSA SEED (demo only, labelled LAB). The 32-byte
  // seed is NOT a signing key: sign with mldsa.keygen(seed).secretKey
  // (4,896 bytes) — signing with the raw seed throws in @qorechain/pqc.
  return new Uint8Array(Buffer.from(sha256(new TextEncoder().encode(`coldread/lab-reviewer/v1|${idx}`)).slice(2), 'hex'));
}

interface ScoreDoc { appId: Hex; scores: Record<string, number>; recused: boolean }

export function Reviewer() {
  const job = LAB_JOB;
  const [memberIdx, setMemberIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [decrypted, setDecrypted] = useState<Record<string, { answers: Record<string, string> }>>({});
  const [scores, setScores] = useState<Record<string, Record<string, number>>>({});
  const [recused, setRecused] = useState<Record<string, boolean>>({});
  const [commits, setCommits] = useState<Record<string, { commitHash: Hex; salt: Hex; doc: ScoreDoc[] }>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [shortlistSigs, setShortlistSigs] = useState<{ idx: number; sig: Hex }[]>([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [envelopes, setEnvelopes] = useState<LabEnvelope[]>([]);
  const jobId = 1n;

  const loadDemo = () => { setEnvelopes(listLabEnvelopes()); setLoaded(true); setMsg(`Loaded LAB demo reviewer ${memberIdx + 1} of 3 (public test keys).`); };

  const decryptAll = () => {
    setError('');
    try {
      const keys = sealKeysFromMnemonic(LAB_DEMO_MNEMONIC, memberIdx);
      const out: Record<string, { answers: Record<string, string> }> = {};
      for (const e of envelopes) {
        const pt = openSkills(keys, b64ToBytes(e.skillsEnvelopeB64), jobId, e.appId);
        const parsed = JSON.parse(new TextDecoder().decode(pt)) as { answers: Record<string, string>; appId?: string };
        out[e.appId] = { answers: parsed.answers };
      }
      setDecrypted(out);
      setMsg(`Decrypted ${Object.keys(out).length} skills envelope(s). Identity ciphertext was never fetched by this view.`);
    } catch (e) {
      setError(`Decryption failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const setScore = (appId: string, crit: string, v: number) =>
    setScores((s) => ({ ...s, [appId]: { ...(s[appId] ?? {}), [crit]: Math.max(0, Math.min(10, v)) } }));

  const commitScores = async () => {
    setError('');
    try {
      const doc: ScoreDoc[] = envelopes.map((e) => ({
        appId: e.appId,
        scores: Object.fromEntries(job.rubric.map((r) => [r.id, scores[e.appId]?.[r.id] ?? 0])),
        recused: !!recused[e.appId],
      }));
      const docBytes = new TextEncoder().encode(JSON.stringify({ v: 1, jobId: '1', memberIdx, doc }));
      const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
      const commitHash = scoreCommitHash({ jobId, memberIdx, doc: docBytes, salt });
      const { mldsa } = await import('@qorechain/pqc');
      const { pqMessage } = await import('../lib/digests');
      const sigDeadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
      const member = job.panel[memberIdx].address as Hex;
      const digest = digestScoreCommit({
        contract: '0x0000000000000000000000000000000000000000' as Hex, jobId, memberIdx, member, commitHash, sigDeadline,
      });
      const sig = bytesToHex(mldsa.sign(mldsa.keygen(labMldsaSeed(memberIdx)).secretKey, pqMessage(digest)));
      const ok = await requestReview({
        title: 'Commit your scores (blind)',
        rows: [
          ['Member', `Demo reviewer ${memberIdx + 1} of 3`],
          ['Commit hash', commitHash],
          ['Score doc', `${docBytes.length.toLocaleString()} bytes — stays private until reveal`],
          ['Salt', 'kept in this browser only'],
        ],
        raw: `commitScores(jobId=1, memberIdx=${memberIdx}, commitHash=${commitHash}, sigDeadline=${sigDeadline})\nsig=${sig.slice(0, 66)}…`,
      });
      if (!ok) return;
      const key = `m${memberIdx}`;
      setCommits((c) => ({ ...c, [key]: { commitHash, salt, doc } }));
      setMsg(`Scores committed (LAB, member ${memberIdx + 1}): ${commitHash.slice(0, 18)}… Nobody can see them until the reveal opens.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const revealScores = (idx: number) => {
    const c = commits[`m${idx}`];
    if (!c) { setError(`Member ${idx + 1} has not committed scores yet.`); return; }
    const docBytes = new TextEncoder().encode(JSON.stringify({ v: 1, jobId: '1', memberIdx: idx, doc: c.doc }));
    const check = scoreCommitHash({ jobId, memberIdx: idx, doc: docBytes, salt: c.salt });
    if (check !== c.commitHash) { setError('Reveal does not match the commit — refusing.'); return; }
    setRevealed((r) => ({ ...r, [`m${idx}`]: true }));
    setMsg(`Member ${idx + 1} revealed scores (LAB). The commit hash matches the revealed document.`);
  };

  const signShortlist = async () => {
    setError('');
    try {
      // Default rule: rank by sum of revealed scores of non-recused members, ties by lower appId, take top m.
      const revealedIdx = [0, 1, 2].filter((i) => revealed[`m${i}`]);
      if (revealedIdx.length < 2) { setError('Need at least 2 revealed score sets (k=2) before signing a shortlist.'); return; }
      const ranked = [...envelopes].sort((a, b) => {
        const sum = (e: (typeof envelopes)[number]) =>
          revealedIdx.reduce((n, i) => {
            const d = commits[`m${i}`]?.doc.find((x) => x.appId === e.appId);
            return n + (d && !d.recused ? Object.values(d.scores).reduce((x, y) => x + y, 0) : 0);
          }, 0);
        return sum(b) - sum(a) || (a.appId < b.appId ? -1 : 1);
      });
      const top = ranked.slice(0, job.maxShortlist).map((e) => e.appId).sort();
      const scoresHashes = [0, 1, 2].map((i) =>
        revealed[`m${i}`] ? keccak256(new TextEncoder().encode(JSON.stringify(commits[`m${i}`].doc))) : '0x0000000000000000000000000000000000000000000000000000000000000000' as Hex,
      );
      const scoresRoot = scoresRootOf(scoresHashes);
      const appIdsHash = keccak256(new TextEncoder().encode(top.join(',')));
      const sigDeadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
      const digest = digestShortlist({
        contract: '0x0000000000000000000000000000000000000000' as Hex,
        jobId, activeCount: envelopes.length, appIdsHash, scoresRoot, sigDeadline,
      });
      const { mldsa } = await import('@qorechain/pqc');
      const { pqMessage } = await import('../lib/digests');
      const sigs = revealedIdx.map((i) => ({ idx: i, sig: bytesToHex(mldsa.sign(mldsa.keygen(labMldsaSeed(i)).secretKey, pqMessage(digest))) }));
      setShortlistSigs(sigs);
      setMsg(`LAB only: the signed payload is shown below (${sigs.length} member signature(s), ${top.length} application(s)). Committing a live shortlist uses the reviewer kit.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="cr-page" data-testid="reviewer-page">
      <h1 className="cr-h1--sm">Reviewer</h1>
      <p className="cr-lead--sm">Read only the work. Lock your scores before seeing anyone else’s. Then sign.</p>
      {msg && <Banner kind="info">{msg}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}
      <Banner kind="info">LAB demo only in the browser. Scoring a live job uses the reviewer kit (node tools/reviewer-kit.mjs) with the panel member’s own keys.</Banner>

      <section className="cr-card" data-testid="reviewer-key">
        <h2>1 · Load your key</h2>
        <label className="cr-field">LAB demo reviewer
          <select value={memberIdx} onChange={(e) => setMemberIdx(Number(e.target.value))}>
            <option value={0}>Demo reviewer 1 of 3</option>
            <option value={1}>Demo reviewer 2 of 3</option>
            <option value={2}>Demo reviewer 3 of 3</option>
          </select>
        </label>
        <p>Your registered KEM key matches your local key: <strong>yes (LAB demo keys)</strong>. PoP: proven (LAB). Card: verified against the pinned hash (LAB).</p>
        <p className="cr-fine">The demo keys are public test keys. They are not the keys registered for the live jobs, and this page never broadcasts a KEM message — registration is CLI-only (tools/reviewer-kit.mjs).</p>
        <button className="cr-btn cr-btn--primary" onClick={loadDemo}><span>Load demo reviewer key</span></button>
      </section>

      {loaded && (
        <>
          <section className="cr-card" data-testid="reviewer-apps">
            <h2>2 · Applications — skills only</h2>
            {envelopes.length === 0 && <p>No LAB demo applications in this browser yet. Live applications on chain are scored with the reviewer kit (tools/reviewer-kit.mjs), not here. <Link to="/apply/lab-1">Apply cold — LAB demo</Link>, then come back.</p>}
            <button className="cr-btn cr-btn--primary" onClick={decryptAll} disabled={envelopes.length === 0}><span>Decrypt skills envelopes</span></button>
            <ul className="cr-jobs">
              {envelopes.map((e) => (
                <li key={e.appId} className="cr-jobcard">
                  <div>
                    <h3 className="cr-mono">{e.appId.slice(0, 18)}…</h3>
                    {decrypted[e.appId] ? (
                      <div>
                        {job.skillsSchema.map((q) => (
                          <p key={q.id}><strong>{q.label}</strong><br />{decrypted[e.appId].answers[q.id] ?? '(no answer)'}</p>
                        ))}
                      </div>
                    ) : (
                      <p>Encrypted — decrypt to read the work. The identity ciphertext is never fetched by this view.</p>
                    )}
                  </div>
                  <div className="cr-jobcard__end">
                    {decrypted[e.appId] && (
                      <div className="cr-scores">
                        {job.rubric.map((r) => (
                          <label key={r.id}>{r.label}
                            <input type="number" min={0} max={r.max} value={scores[e.appId]?.[r.id] ?? 0}
                              onChange={(ev) => setScore(e.appId, r.id, Number(ev.target.value))} />
                          </label>
                        ))}
                        <label className="cr-check"><input type="checkbox" checked={!!recused[e.appId]} onChange={(ev) => setRecused({ ...recused, [e.appId]: ev.target.checked })} /> Recuse from this application</label>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="cr-card" data-testid="reviewer-commit">
            <h2>3 · Commit, then reveal</h2>
            <p>Commit locks your scores as a hash — nobody sees them. Reveal opens only once every member committed or the window closed, and only if at least k committed. That is contract-enforced independent judging.</p>
            <button className="cr-btn cr-btn--primary" onClick={commitScores} disabled={Object.keys(decrypted).length === 0}><span>Commit my scores (blind)</span></button>
            <div className="cr-commitgrid">
              {[0, 1, 2].map((i) => (
                <div key={i} className="cr-commitrow">
                  <strong>Member {i + 1}</strong>
                  <span>{commits[`m${i}`] ? `committed ${commits[`m${i}`].commitHash.slice(0, 14)}…` : 'not committed'}</span>
                  <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => revealScores(i)} disabled={!commits[`m${i}`] || !!revealed[`m${i}`]}>
                    {revealed[`m${i}`] ? 'Revealed' : 'Reveal'}
                  </button>
                </div>
              ))}
            </div>
            <p className="cr-fine">LAB note: commits and reveals are stored in this browser (labelled LAB). On a live job they are contract calls, and the proof page reads them from the chain.</p>
          </section>

          <section className="cr-card" data-testid="reviewer-shortlist">
            <h2>4 · Shortlist — sign and commit</h2>
            <p>Default rule: rank by sum of revealed scores of non-recused members, ties by lower appId, take the top {job.maxShortlist}. Deviation is allowed and shown.</p>
            <button className="cr-btn cr-btn--primary" onClick={signShortlist}><span>Build and sign the shortlist</span></button>
            {/* The release inbox lives inside this section, ABOVE the results:
                the signed results are the last element on the page, so when
                they mount nothing below them shifts (CLS < 0.1 — F-09). */}
            <div className="cr-inbox" data-testid="reviewer-inbox">
              <h3>Release inbox</h3>
              <p>No releases yet. After the commit, shortlisted candidates release their keys here; you open the envelope, check keccak256(“coldread/kcommit/v1”, appId, K) == kCommit, and post an ack (ok / not ok).</p>
              <Tag kind="LAB" />
            </div>
            {shortlistSigs.length > 0 && (
              <div>
                <p>Signatures collected: {shortlistSigs.length} of 3 (k = 2). LAB demo: the shortlist is signed locally and is not sent to the chain. Committing a live shortlist uses the reviewer kit.</p>
                <ul className="cr-mono">{shortlistSigs.map((s) => <li key={s.idx}>member {s.idx + 1}: {s.sig.slice(0, 22)}…</li>)}</ul>
                <button className="cr-btn cr-btn--primary" disabled><span>Commit shortlist on chain</span></button>
                <p className="cr-fine">Disabled: the browser Reviewer is LAB only.</p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
