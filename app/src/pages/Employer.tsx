// Employer page (plan §8.3): key load, panel setup checker, create job,
// manage job, release inbox. "Create job" stays disabled until every
// checker row is green. The page never broadcasts a KEM message.
//
// Crypto (viem / digests / seal / chain) is dynamic-imported inside the
// two click handlers, never at module top: the employer page is on the
// tab-switch path, and the boot bundle must not carry the 706 kB qore
// chunk. The checker button already shows its own "Checking…" state while
// the chunk loads on first use.
import { useEffect, useState } from 'react';
import type { Address, Hex } from 'viem';
import { LAB_JOB } from '../lib/ledger';
import { deployed } from '../lib/config';
import { Tag } from '../components/bits';
import { Banner } from '../components/misc';
import { requestReview } from '../components/SignReviewHost';
import {
  attestationLabel,
  canSignMessage,
  connectQorex,
  explainVerifyFailure,
  jobAttestation,
  qorexNative,
  randomNonce,
  signAttestation,
  siteHost,
  verifyAttestation,
  type QorexAccount,
} from '../lib/qorex';

interface CheckRow { who: string; address: string; pq: string; kem: string; card: string; ok: boolean }

export function Employer() {
  const job = LAB_JOB;
  const [rows, setRows] = useState<CheckRow[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [title, setTitle] = useState('LAB demo job — 40-second film');
  const [feeAmount, setFeeAmount] = useState('');
  const [payload, setPayload] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [sample, setSample] = useState('');
  const [error, setError] = useState('');
  const [built, setBuilt] = useState<{ paramsHash: string; metaHash: string } | null>(null);
  const [wallet, setWallet] = useState<QorexAccount | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletMsg, setWalletMsg] = useState('');
  const [keyRow, setKeyRow] = useState<{ registered: boolean; algo: number; possession: boolean } | null>(null);
  const [attest, setAttest] = useState<{ state: 'idle' | 'busy' | 'signed' | 'failed'; text: string }>({ state: 'idle', text: '' });
  // One draft at a time: the text shown is exactly the text signed, with its
  // own nonce and time. A new one is made after every signature.
  const [draft, setDraft] = useState('');
  const walletPresent = qorexNative() !== undefined;

  const runChecker = async () => {
    setChecking(true);
    setError('');
    try {
      if (!deployed) {
        // LAB: demo panel keys are the public test keys — checker rows are LAB, not live.
        setRows([
          ...job.panel.map((p, i) => ({
            who: `Panel member ${i + 1}`, address: p.address,
            pq: 'registered · algo 1 · PoP true (LAB demo key)',
            kem: 'registered · ML-KEM-1024 (LAB demo key)',
            card: 'verified against pinned hash (LAB demo card)',
            ok: true,
          })),
          { who: 'Employer', address: job.employer.address, pq: 'registered · algo 1 · PoP true (LAB demo key)', kem: 'registered · ML-KEM-1024 (LAB demo key)', card: 'verified against pinned hash (LAB demo card)', ok: true },
        ]);
        setMsg('Panel setup checker: all rows green (LAB demo keys). On a live job these rows read pqcKeyStatus, the KEM registry and the recipient cards from the chain.');
      } else {
        const { keyStatus, readJob } = await import('../lib/chain');
        const { fetchKemKeyStatus } = await import('../lib/seal');
        const { findRealKeysJob, loadLiveRecipients } = await import('../lib/liveRecipients');
        const jid = await findRealKeysJob();
        if (jid === null) {
          // No job with real keys yet: show the LAB sample, clearly labelled, instead of failing real addresses.
          setSample('LAB sample: no job with real, team-held keys exists on chain yet. These rows are the placeholder LAB panel, not live accounts.');
          setRows(job.panel.map((p, i) => ({ who: `LAB sample panel member ${i + 1}`, address: p.address, pq: 'LAB sample: not a live account', kem: 'LAB sample: not a live account', card: 'LAB sample', ok: false })));
          return;
        }
        const { job: jv, panel: pv } = await readJob(jid);
        setSample(`Live: the panel and employer of job ${jid.toString()} (real, team-held keys; a team test), read from the chain now.`);
        let cardState = 'every pinned card verified against the chain keys and pins';
        try { await loadLiveRecipients(jid); } catch (e) { cardState = `NOT verified: ${e instanceof Error ? e.message : String(e)}`; }
        const addrs = [...(pv[0] as readonly string[]), (jv as unknown as { employer: string }).employer];
        const out: CheckRow[] = [];
        for (let i = 0; i < addrs.length; i++) {
          const p = addrs[i];
          const st = await keyStatus(p as Address);
          const kem = await fetchKemKeyStatus(p);
          out.push({
            who: i < 3 ? `Panel member ${i + 1}` : 'Employer', address: p,
            pq: st.registered ? `registered · algo ${st.algoId} · PoP ${st.possessionProven}` : 'NOT registered',
            kem: kem.registered ? `registered · ${kem.algorithmName ?? 'ML-KEM-1024'}` : 'NOT registered',
            card: cardState,
            ok: st.registered && st.possessionProven && !!kem.registered && cardState.startsWith('every'),
          });
        }
        setRows(out);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  };

  const allGreen = rows !== null && rows.every((r) => r.ok);

  const buildJob = async () => {
    setError('');
    try {
      const meta = {
        v: 1, label: 'LAB', title, description: job.description,
        employer: { handle: job.employer.handle, statement: '' },
        fee: { amount: feeAmount || '—', currency: '—', payer: 'employer', status: feeAmount ? 'LAB demo' : 'No fee set by the owner yet — LAB demo' },
        rubric: job.rubric, skillsSchema: job.skillsSchema,
        identityFields: job.identityFields, identityWhy: job.identityWhy,
        retention: { reviewersDeleteSkillsAfter: job.retention },
        sealMode: 'hybrid', cards: [], employerCard: null, consentVersion: '1',
      };
      const metaBytes = new TextEncoder().encode(JSON.stringify(meta));
      if (metaBytes.length > 8192) throw new Error('Meta is over the 8 KB limit.');
      const { keccak256 } = await import('viem');
      const { digestCreate, paramsHash } = await import('../lib/digests');
      const metaHash = keccak256(metaBytes);
      const p = {
        panel: job.panel.map((x) => x.address as Address),
        panelKemHash: job.panel.map(() => '0x0000000000000000000000000000000000000000000000000000000000000000' as Hex),
        employerKemHash: '0x0000000000000000000000000000000000000000000000000000000000000000' as Hex,
        threshold: 2, maxShortlist: job.maxShortlist, minApplicants: job.minApplicants, maxApplications: job.maxApplications,
        applyDeadline: BigInt(Math.floor(new Date(job.timing.applyDeadline).getTime() / 1000)),
        scoreCommitWindow: BigInt(job.timing.scoreCommitWindowS),
        reviewDeadline: BigInt(Math.floor(new Date(job.timing.reviewDeadline).getTime() / 1000)),
        revealWindow: BigInt(job.timing.revealWindowS),
        metaHash,
        panelMultisig: '0x0000000000000000000000000000000000000000' as Address,
      };
      const ph = paramsHash(p);
      const digest = digestCreate({
        contract: '0x0000000000000000000000000000000000000000' as Address,
        employer: job.employer.address as Address, nonce: 0n,
        sigDeadline: BigInt(Math.floor(Date.now() / 1000) + 3600), paramsHash: ph,
      });
      const ok = await requestReview({
        title: 'Create this job',
        rows: [
          ['Title', title],
          ['Panel', '3 members · threshold 2 of 3'],
          ['Shortlist cap', String(job.maxShortlist)],
          ['Meta hash', metaHash],
          ['paramsHash', ph],
          ['What is public', 'the meta JSON above, panel addresses, hashes, deadlines'],
        ],
        raw: `createJob(paramsHash=${ph}, meta=${metaBytes.length} bytes)\nD_CREATE digest=${digest}`,
        approveLabel: 'Sign and create job',
      });
      if (!ok) return;
      setPayload(JSON.stringify({ meta, paramsHash: ph, digest }, null, 2));
      setBuilt({ paramsHash: ph, metaHash });
      setMsg(deployed ? 'Job payload ready — submit through /api/tx.' : 'LAB payload built (no chain transaction). On a live job this signs D_CREATE and submits createJob through the relayer.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };


  const makeDraft = (acct: QorexAccount, b: { paramsHash: string; metaHash: string }) =>
    jobAttestation({
      qor: acct.qor,
      paramsHash: b.paramsHash,
      metaHash: b.metaHash,
      domain: siteHost(),
      nonce: randomNonce(),
      issuedAt: new Date().toISOString(),
    });

  useEffect(() => {
    if (wallet && built && !draft) setDraft(makeDraft(wallet, built));
  }, [wallet, built, draft]);

  // QoreX: the employer's own wallet, one approval per site. Everything the
  // wallet returns is shown as it came back; a refusal is a normal answer.
  const connectWallet = async () => {
    setWalletBusy(true);
    setWalletMsg('');
    try {
      const acct = await connectQorex();
      setWallet(acct);
      setKeyRow(null);
      const { keyStatus } = await import('../lib/chain');
      const st = await keyStatus(acct.evm);
      setKeyRow({ registered: st.registered, algo: st.algoId, possession: st.possessionProven });
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setWalletMsg(/4001|rejected/i.test(m) ? 'Refused in the wallet. Nothing was connected — that is a normal answer.' : m);
    } finally {
      setWalletBusy(false);
    }
  };

  const attestText = draft;

  const signJob = async () => {
    if (!wallet || !built) return;
    setAttest({ state: 'busy', text: '' });
    try {
      const sig = await signAttestation(wallet.qor, attestText);
      const v = await verifyAttestation(wallet.qor, attestText, sig);
      if (!v.ok) {
        setAttest({ state: 'failed', text: explainVerifyFailure(v.code, v.message) });
        // A failed attempt still spent the nonce, so the next try needs a
        // fresh text: otherwise the retry would be refused as a replay.
        setDraft('');
        return;
      }
      setAttest({ state: 'signed', text: attestationLabel(v, wallet.qor) });
      setDraft('');
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setAttest({ state: 'failed', text: /4001|rejected/i.test(m) ? 'Refused in the wallet. Nothing was signed — that is a normal answer.' : m });
      setDraft('');
    }
  };

  return (
    <div className="cr-page" data-testid="employer-page">
      <h1 className="cr-h1--sm">Employer</h1>
      <p className="cr-lead--sm">Set up the panel, create the job, read released identities.</p>
      {msg && <Banner kind="info">{msg}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}


      <section className="cr-card" data-testid="employer-wallet">
        <h2>Wallet · QoreX</h2>
        <p>Connect your own wallet to attest the job with it. The page never holds a key: QoreX signs the attestation with the account's classical key and its ML-DSA-87 key together, and the API checks that signature against the key the account has registered on chain — so the check rests on the chain, not on anything this page sends.</p>
        {!walletPresent && (
          <p className="cr-fine">QoreX is not in this browser, so there is no wallet to connect here. Every other step on this page works without it.</p>
        )}
        {walletPresent && (
          <button className="cr-btn cr-btn--primary" onClick={connectWallet} disabled={walletBusy || !canSignMessage(qorexNative())}>
            <span>{walletBusy ? 'Waiting for QoreX…' : wallet ? 'Reconnect QoreX' : 'Connect QoreX'}</span>
          </button>
        )}
        {walletPresent && !canSignMessage(qorexNative()) && <p className="cr-fine">This QoreX build cannot sign a message (no signArbitrary), so the button stays disabled.</p>}
        {walletMsg && <Banner kind="error">{walletMsg}</Banner>}
        {wallet && (
          <div className="cr-scrollx">
            <table className="cr-table">
              <tbody>
                <tr><th>Account</th><td className="cr-mono">{wallet.qor}</td></tr>
                <tr><th>Same account, EVM</th><td className="cr-mono">{wallet.evm}</td></tr>
                <tr><th>Key type</th><td>{wallet.algo}</td></tr>
                <tr>
                  <th>PQ key on chain</th>
                  <td>{keyRow ? (keyRow.registered ? `registered · algo ${keyRow.algo} · possession ${keyRow.possession ? 'proven' : 'NOT proven'}` : 'not registered yet — the wallet registers it on its first transaction') : 'reading…'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        {wallet && (
          <>
            <button className="cr-btn cr-btn--ghost" onClick={signJob} disabled={!built || attest.state === 'busy'}>
              <span>{attest.state === 'busy' ? 'Waiting for QoreX…' : 'Sign this job with QoreX'}</span>
            </button>
            {!built && <p className="cr-fine">Build the job payload in step 3 first: the attestation covers its two hashes.</p>}
            {built && <pre className="cr-receipt" data-testid="employer-attest-text">{attestText}</pre>}
            {attest.text && <Banner kind={attest.state === 'signed' ? 'info' : 'error'}>{attest.text}</Banner>}
          </>
        )}
      </section>

      <section className="cr-card" data-testid="employer-key">
        <h2>1 · Load your key</h2>
        <p>The employer registers PQ and KEM keys with the reviewer kit — never here, and never by pasting a mnemonic into this page. LAB mode uses the demo employer key. If a step is missing, the checker below shows the exact reviewer-kit command for it.</p>
      </section>

      <section className="cr-card" data-testid="panel-checker">
        <h2>2 · Panel setup checker</h2>
        <button className="cr-btn cr-btn--primary" onClick={runChecker} disabled={checking}>
          <span>{checking ? 'Checking…' : 'Check panel setup'}</span>
        </button>
        {rows && sample && <p className="cr-fine" data-testid="checker-scope">{sample}</p>}
        {rows && (
          <div className="cr-scrollx">
          <table className="cr-table">
            <thead><tr><th>Who</th><th>PQ key</th><th>KEM key</th><th>Card</th><th>Ready</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.address}>
                  <td>{r.who}<br /><span className="cr-mono">{r.address}</span></td>
                  <td>{r.pq}</td><td>{r.kem}</td><td>{r.card}</td>
                  <td>{r.ok ? '✓ Green' : '✗ Blocked'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
        <p>Independence signals: panel members hold their own keys and fund their own accounts (traced by tools/independence.mjs once live). Human independence stays <Tag kind="DECLARED" /> — the chain cannot prove it.</p>
      </section>

      <section className="cr-card" data-testid="employer-new">
        <h2>3 · Create a job</h2>
        <label className="cr-field">Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="cr-field">Fee amount (set by the owner — leave blank for the LAB demo)
          <input value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} placeholder="LAB demo — no fee set" />
        </label>
        <p className="cr-fine">Panel 3 · threshold 2 · cap {job.maxShortlist} · min applicants {job.minApplicants} · max {job.maxApplications}. Identity fields: {job.identityFields.join(', ')} — {job.identityWhy}</p>
        <button className="cr-btn cr-btn--primary" onClick={buildJob} disabled={!allGreen}>
          <span>Build job payload</span>
        </button>
        {!allGreen && <p className="cr-fine">Disabled with a plain reason: run the panel setup checker first — every row must be green.</p>}
        {payload && <pre className="cr-receipt" data-testid="job-payload">{payload}</pre>}
      </section>

      <section className="cr-card" data-testid="release-inbox">
        <h2>4 · Release inbox</h2>
        <p>No releases yet. After the commit, released applications appear here: open the K, check keccak256(“coldread/kcommit/v1”, appId, K) == kCommit, decrypt the identity, and post an ack. Identical names or contacts across different appIds are flagged as informational only.</p>
        <Tag kind="LAB" />
      </section>
    </div>
  );
}
