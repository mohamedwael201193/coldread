// /judges — requirements table, claim-to-tx table, reverify output,
// independence evidence, threat model link, label legend, relayer status.
// Every row is honest about what exists and what does not yet.
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from '../lib/api';
import { SOURCE_URL, contractAddress, deployed } from '../lib/config';
import { useLiveJobs, type LiveStats } from '../lib/live';
import { markStartStep } from '../lib/progress';
import { Tag } from '../components/bits';
import { Banner, ExplorerNote } from '../components/misc';
import { LiveNow } from '../components/LiveNow';

// Encrypted Apps requirements, from the prizes page, each with where it runs and how to check it.
const REQUIREMENTS: [string, string, string][] = [
  ['ML-KEM-1024 encryption', 'Each applicant\'s answers are sealed in the browser with QoreSeal (ML-KEM-1024 + X25519 hybrid) to every panel member. The released key K is sealed the same way to the panel and the employer.', 'Job 19: two ApplicationSubmitted envelopes (5,161 and 5,326 bytes) and one KeyReleased envelope, all in the event logs.'],
  ['Registered recipient keys', 'Every panel member and the employer has an ML-KEM-1024 key in the chain\'s KEM registry; createJob pins sha256 of each key. The page reads the registry and refuses to seal on any mismatch.', 'Employer desk: "Check keys on chain" shows each read. KEM registrations for the four QoreX wallets: blocks 11,110,253 to 11,110,355.'],
  ['ML-DSA key binding (recipient cards)', 'A signed recipient card per member, served at /cards/<qor1>.json, pinned by sha256 in the job meta, verified with verifyRecipientCard against the ML-DSA-87 key registered with proof of possession.', 'Employer desk card column; job 19 and 20 meta pins (Proof page, JobCreated).'],
  ['Client-side encryption and decryption', 'Seal, open and identity AES-GCM all run in the tab. Panel members open answers with their own seal-key file; the employer opens the released name the same way. No server holds plaintext or a decryption key.', 'Panel desk "Open answers" and Employer "Open released names" (job 19: name decrypted by the employer and by panel member 1, both acked on chain).'],
  ['Post-quantum signatures on every state change', 'Every action is an ML-DSA-87 signature the contract checks with pqcVerify (0x…0a01): createJob, apply, commit, shortlist (k of n), release, ack. Keys are read from pqcKeyStatus (0x…0a02) with possession proven.', 'Job 19 ledger on /proof/19: 13 transactions. QoreX signed the job, the three commits, two shortlist votes and two acks.'],
];

// Job 19: one full round run from QoreX wallets on the live app (RECORDED, mined 1-2 Dec 2026).
const JOB19: [string, string, string][] = [
  ['Employer posts the job (QoreX signs D_CREATE)', '11,110,770', '0x2da285ede948752500d351ecc1ad851ddc3870fca23aca6f66fc7c47fd944dae'],
  ['Applicant A applies (throwaway key, no wallet)', '11,110,807', '0xd917a6655bd20544c93bf92dbda10fbe3b5cdda64825b1a578110daee8edb2c4'],
  ['Applicant B applies', '11,110,810', '0xaa3d0aeacb560b7bbdedb7c01a0ee35dbdc78a07ed86958873fd71bf66f48c3b'],
  ['Panel 1 commits scores (QoreX)', '11,111,261', '0xa2aaf1015439a4d8c8ce95f8ac7f2f1b3e975a49c6910b788b133bb30f162540'],
  ['Panel 2 commits scores (QoreX)', '11,111,276', '0xdd301dad6bed8624b5f9aeb03b097c5636669d77b301412240b2c9f20c6cf42e'],
  ['Panel 3 commits scores (QoreX)', '11,111,291', '0xd82ccaaf7c128d4dcbace0cf318261711ce4d6ee02bcc6a380e80a462456f2c7'],
  ['Reveals 1, 2, 3 (after every commit)', '11,111,305', '0x8789affcf96a3595e11e9bd8096bd235110b78e9c0f285ca929ce5e089a54526'],
  ['Shortlist on chain, signed by panel 1 and 2 (QoreX)', '11,111,618', '0x1ea11372da5df2e9435ce105cf13ebe448fda04f63e400a804b5f5245f9e39f6'],
  ['Shortlisted applicant releases their key', '11,111,736', '0xc71cc672426a1f26cbf0e016bf285aef4487f409b2266f445503e9a5a5408e7f'],
  ['Employer opens the name and acks (QoreX)', '11,111,763', '0xe486358cec7d427a438fe7cb28318ac19812e2ec81d3e1b50f12ea7c3c7994c6'],
  ['Panel 1 opens the name and acks (QoreX)', '11,111,777', '0x5a63d0a7d26157ef920cc3957cebef21358bee87e221c04b36e6afb436b92ebb'],
];

const SECRETS: [string, string, string][] = [
  ['Applicant master and K', 'The applicant\u2019s browser (IndexedDB, AES-256-GCM under a non-extractable WebCrypto key) and their 24 words', 'Never sent or sealed to anyone. If the applicant is not shortlisted, K never exists on chain in encrypted form, only its hash'],
  ['Released K', 'On chain, sealed to the panel and the employer', 'QoreSeal hybrid ML-KEM-1024 + X25519: both halves are needed'],
  ['Sealed answers', 'On chain, sealed to the panel', 'QoreSeal hybrid, as above'],
  ['Panel and employer KEM secret keys', 'A seal-key file on the owner\u2019s own machine (mode 0600), read into page memory, never stored by the site', 'Only that machine. The file is not encrypted: a copy opens everything sealed to that member'],
  ['Score sheet and salt before reveal', 'The panel member\u2019s browser (localStorage)', 'The browser profile only; the scores become public at reveal'],
];

export function Judges() {
  // START HERE step 3: opening the judges page is the step.
  useEffect(() => { markStartStep('judges'); }, []);
  const live = useLiveJobs();
  const health = useQuery({ queryKey: ['health'], queryFn: fetchHealth, retry: 1, staleTime: 30_000 });
  const st: LiveStats | undefined = live.data;
  const w = health.data?.window as { live?: boolean; remainingBlocks?: string; remainingTxs?: string; remainingValue?: string; maxValueUqor?: string } | undefined;
  return (
    <div className="cr-page" data-testid="judges-page">
      <h1 className="cr-h1--sm">For judges</h1>
      <p className="cr-lead--sm">Requirements, claims, and the evidence behind each — with the gaps stated, not hidden.</p>
      {st ? (
        <Banner kind="info">
          Read from Diana on this visit ({st.readAt}): contract {contractAddress}, {st.jobs.length} job{st.jobs.length === 1 ? '' : 's'},{' '}
          {st.applications} application{st.applications === 1 ? '' : 's'} on chain, {st.commits} score commit{st.commits === 1 ? '' : 's'},{' '}
          {st.committedJobs} committed shortlist{st.committedJobs === 1 ? '' : 's'}. Each row below says what exists on chain and what does not.
        </Banner>
      ) : (
        <Banner kind="warn">
          {deployed && !live.isError ? 'Reading the contract…' : 'The live chain read did not answer, so no live count is shown.'} Nothing on this page claims a live result it could not read.
        </Banner>
      )}

      <LiveNow compact />

      <section className="cr-card" data-testid="judges-path">
        <h2>Three minutes</h2>
        <ol className="cr-judgepath">
          <li><Link to="/proof/19">Proof of job 19</Link>: one full round on chain, run from four QoreX wallets on this site. Every transaction is listed with its block. Press <em>Check job #19 in this tab</em>: nine checks and all 11 ML-DSA-87 signatures are recomputed in your browser from the chain, in about four seconds. Then change one digit and watch it refuse.</li>
          <li><Link to="/apply/20">Apply to job 20</Link>: no wallet needed. Your answers are sealed in your browser to the panel's ML-KEM-1024 keys; your name stays locked. Open until 15 Dec 2026 22:31 UTC. The panel reviews it after the window closes.</li>
          <li><Link to="/employer">Employer desk</Link> and <Link to="/panel">panel desk</Link>: with QoreX on the Diana testnet, connect and watch every key read come back from the chain.</li>
          <li><Link to="/lab">Attack lab</Link>: 22 attacks sent to the live contract, one mined transaction each. 21 reverted with the predicted error; one (a wrong key released) is accepted by design and caught by two negative acks on chain. Press <em>Replay all attacks now</em> to re-run every recorded attack as a free eth_call at the block before it landed, where its target check is still reachable, plus honest controls that must be accepted.</li>
          <li><Link to="/proof/21">Proof of job 21</Link>: a second full round, run on this live site on 2 Dec 2026 from the same QoreX wallets: post, two applications, three commits and reveals, a 2-of-3 shortlist, release, and acks from the employer and panel member 1.</li>
        </ol>
      </section>

      <h2>Encrypted Apps requirements</h2>
      <div className="cr-scrollx cr-status-cards">
      <table className="cr-table" data-testid="requirements-table">
        <thead><tr><th>Requirement</th><th>How Coldread meets it</th><th>Evidence</th></tr></thead>
        <tbody>
          {REQUIREMENTS.map(([r, a, e]) => (
            <tr key={r}><td data-label="Requirement">{r}</td><td data-label="How">{a}</td><td data-label="Evidence">{e}</td></tr>
          ))}
        </tbody>
      </table>
      </div>

      <h2>What protects each secret</h2>
      <p><strong>ML-DSA-87 gives authorship, not confidentiality:</strong> every signature here proves who decided something and hides nothing. Sealed answers, identity ciphertexts and released keys are public chain data, recorded forever, so the harvest-now-decrypt-later claim applies to them by construction. No path seals with X25519 alone: every seal uses QoreSeal&rsquo;s hybrid mode.</p>
      <div className="cr-scrollx cr-status-cards">
      <table className="cr-table" data-testid="secrets-table">
        <thead><tr><th>Secret</th><th>Where it lives</th><th>What protects it</th></tr></thead>
        <tbody>
          {SECRETS.map(([a, b, c]) => (
            <tr key={a}><td data-label="Secret">{a}</td><td data-label="Where">{b}</td><td data-label="Protection">{c}</td></tr>
          ))}
        </tbody>
      </table>
      </div>
      <p className="cr-fine">The combiner is QoreSeal&rsquo;s: SHA3-256 over both shared secrets and both X25519 public values, then HKDF-SHA256 to the key-encryption key; the ML-KEM ciphertext is bound as AEAD data on the key wrap. Order comes from block height, never from timestamps. Full threat model, plaintext map and failure cases: <a href={`${SOURCE_URL}#threat-model-and-failure-cases`} target="_blank" rel="noreferrer">README</a>.</p>

      <h2>Job 19, step by step <Tag kind="RECORDED" /></h2>
      <p>Posted, reviewed and opened from QoreX wallets on the live site, 1 to 2 December 2026. The applicants are Coldread-operated test accounts; the chain checks are the same for anyone. <Link to="/proof/19">The proof page</Link> reads the same list live from the contract.</p>
      <div className="cr-scrollx cr-status-cards">
      <table className="cr-table" data-testid="claims-table">
        <thead><tr><th>Step</th><th>Block</th><th>Transaction</th></tr></thead>
        <tbody>
          {JOB19.map(([c, blk, tx]) => (
            <tr key={tx}><td data-label="Step">{c}</td><td data-label="Block" className="cr-mono">{blk}</td><td data-label="Transaction" className="cr-mono"><Link to={`/check/${tx}`}>{tx.slice(0, 14)}…{tx.slice(-6)}</Link></td></tr>
          ))}
        </tbody>
      </table>
      </div>

      <h2>Labels</h2>
      <p>
        <Tag kind="LIVE" /> read from the chain or API on this visit. <Tag kind="RECORDED" /> taken verbatim
        from mined logs or committed files. <Tag kind="ILLUSTRATION" /> an explanatory drawing, no data claim.{' '}
        <Tag kind="LAB" /> the in-browser sample job, no chain transaction. <Tag kind="SNAPSHOT" /> recorded snapshot with its timestamp.
      </p>

      <h2>Relayer status</h2>
      <p>
        {w ? (
          <>
            <Tag kind="LIVE" /> The relayer API answered on this visit: scoped window {w.live ? 'live' : 'not live'}
            {w.remainingBlocks ? `, ${Number(w.remainingBlocks).toLocaleString('en-US')} blocks left` : ''}
            {w.remainingTxs ? `, ${w.remainingTxs} relayed transactions left` : ''}
            {health.data?.relayerBalance ? `, balance ${(Number(health.data.relayerBalance) / 1e6).toFixed(2)} QOR` : ''}.{' '}
          </>
        ) : (
          <>The relayer API did not answer on this visit, so no window state is shown. </>
        )}
        The relayer can censor or delay, never forge: every action is ML-DSA-signed by its actor and the contract never reads msg.sender,
        so anyone may run another relayer (tools/relay.mjs).
      </p>

      <h2>What to discount</h2>
      <ul className="cr-plainlist" data-testid="judges-caveats">
        <li>Jobs 1 and 2 are smoke jobs sealed to public LAB sample keys: they prove the contract and signatures, not private sealing.</li>
        <li>Jobs 3 to 18 were run by Coldread-operated test accounts. Job 5's old panel keys are not on hand to review it, so new applications belong on job 20.</li>
        <li>Job 20 holds test applications made by Coldread-operated test accounts and by a reviewer testing for it, including one whose name field reads &ldquo;Independent Judge Test&rdquo;. They are test entries, not candidates; that one&rsquo;s keys are gone, so it stays on chain as Applied.</li>
        <li>Job 22 checks the in-browser employer inbox key, posted from a Coldread-operated QoreX test wallet acting as an outside employer. It is not a real opening. Its title is fixed on chain, and the default jobs list hides it.</li>
        <li>Job 23 was posted from an employer key generated outside our app's account list, which an independent judge drove through <Link to="/employer">/employer</Link> with QoreX and an in-browser inbox key (<Link to="/check/0x8bb546ac5294b2ae76415b21b139cb149cb505a3e61e786f52ba5ff8de453d14">post transaction</Link>). That wallet was funded with 1 QOR by us, so it is not an independent employer, and the three panel seats are Coldread-operated, so the per-job independence check says exactly that. Its applications close on 3 Dec 02:39 UTC and scores can only be committed after that, so no names have been opened on it yet: the inbox open path is covered by unit tests, not by a live round.</li>
        <li>The default panel is three Coldread-operated QoreX test accounts. Any employer can name their own panel on the employer desk.</li>
        <li>QoreX does not let a website register an ML-KEM key. A wallet's own KEM key and seal-key file come from <code>tools/qorex-kit.mjs</code>, run locally with the same recovery phrase. Without it, the employer desk makes a separate inbox key in the tab, funded by QoreX, which registers its own keys; the job QoreX signs names that inbox. Its words live in the browser vault and the employer's backup, not in QoreX.</li>
        <li>The chain proves the order of events, who signed, and how many names can ever unlock. It does not prove the panel was unbiased.</li>
      </ul>

      <h2>Reverify</h2>
      <p>In the browser: every live proof page has a <em>Re-check it here</em> panel (<Link to="/proof/19">job 19</Link>, <Link to="/proof/21">job 21</Link>). It reads the chain, verifies every signature in the tab, and lets you download the evidence file and open it again offline. From a terminal, key-less and read-only:</p>
      <pre className="cr-receipt">COLDREAD_ADDRESS={contractAddress} node tools/reverify.mjs --job &lt;id&gt;   # Node 20.19+, must end "0 failed"</pre>

      <ExplorerNote />

      <h2>AI contract audit</h2>
      <p>
        The deployed contract was run through the QoreChain AI auditor twice, both times on the flattened source with the Ethereum setting
        (so quantum readiness reads &ldquo;not scored&rdquo;). Stage 1, 30 Nov 2026: <strong>82/100</strong>, MEDIUM. Stage 2, 2 Dec 2026:{' '}
        <strong>78/100</strong>, MEDIUM, {' '}
        <a href="https://dashboard.qorechain.io/audits/QCAIA-1796177899325-808EA7B0" target="_blank" rel="noreferrer">public dashboard report</a>.
        Neither run found a critical issue. The one High in both is a false positive: authority is an ML-DSA-87 signature, not <code>msg.sender</code>.
        Every finding is checked against the code and a named test in{' '}
        <a href={`${SOURCE_URL}/blob/main/docs/AUDIT.md`} target="_blank" rel="noreferrer">docs/AUDIT.md</a>. Stage 2 raised the withdrawal timing window:
        tests show no shortlist or release breaks, and one narrow real effect (a withdrawal before k reveals can push the applicant count under the minimum) is documented with its
        mitigation. The contract was not changed. The auditor reads pasted source only; it is a second look, not a formal audit.
      </p>

      <p>
        Threat model: <Link to="/lab">attack lab</Link>. One-line departure from the founder’s vault example:
        Coldread <strong>pins</strong> key hashes at job creation, so a rotated key fails closed instead of
        being re-read from the chain on every call. QoreSeal’s specification “has not yet had an external
        review” (spec, line 3). QCAI results are evidence for Tech only — never a PQ point.
      </p>
    </div>
  );
}
