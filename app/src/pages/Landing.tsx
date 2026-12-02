// Landing v3 (2026-11-29 rebuild): DARK POSTER hero — ink background, giant
// grotesque display type, the sealed-envelope artefact on dark, mono docket
// bar. v2 was a parchment editorial hero (serif headline, hero-left /
// card-right, desert photo, three step cards) — the parent rejected it live
// as the same site recoloured, not rebuilt. v3 changes the layout, the type
// system and the structure: display type is Inter 800 uppercase with a
// serif-italic wax "cold.", the steps are a full-width ledger, the recorded
// state is a two-column docket. The wax-red/parchment/ink palette stays —
// the structure, not the palette, is what changed. Sections follow SKILL.md
// §3, restyled to IDENTITY_BRIEF v3.
import { motion } from 'framer-motion';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import heroSignature from '../data/heroSignature.json';
import { SNAPSHOT, snapshotLabel } from '../lib/ledger';
import { useLiveBlock } from '../lib/liveBlock';
import { useLiveJobs } from '../lib/live';
import { OPEN_JOB_ID, SHOWCASE_JOB_ID } from '../lib/config';
import { totalLocalApps } from '../lib/progress';
import { Rise, SvgCheck, Tag } from '../components/bits';
import { EnvelopeField } from '../components/EnvelopeField';
import { FlowDiagram } from '../components/FlowDiagram';
import { Footer } from '../components/Footer';
import { Nav } from '../components/Nav';

const HERO_BYTES = Uint8Array.from(Buffer.from(heroSignature.signatureHex, 'hex'));
const SIG_HEAD = heroSignature.signatureHex.slice(0, 32);

const SPECIMEN: [string, string][] = [
  ['ML-DSA-87 signature', '4,627 bytes · sha256 aca5d33d…'],
  ['ML-DSA-87 public key', '2,592 bytes'],
  ['ML-KEM-1024 public key', '1,568 bytes'],
  ['Hybrid envelope entry', '1,664 bytes per recipient'],
  ['pqcVerify precompile', '0x…0a01'],
  ['pqcKeyStatus precompile', '0x…0a02'],
];

const STEPS: { n: string; title: string; body: string; art: [string, string][] }[] = [
  {
    n: '01',
    title: 'Apply cold',
    body: 'A candidate makes a throwaway key in this browser. The work is sealed to the panel; who they are is locked under a key only they hold.',
    art: [['Sealed envelope', '56 + n·W + plaintext'], ['Recipients', '3 panel keys · verified']],
  },
  {
    n: '02',
    title: 'The panel commits',
    body: 'Reviewers score only the work, lock their scores with a hash, then reveal. No score is public before all have committed or the window has closed.',
    art: [['Commit', 'keccak256(doc) + salt'], ['Reveal', 'locked until all commit']],
  },
  {
    n: '03',
    title: 'The shortlist is signed',
    body: 'k of n sign the shortlist with ML-DSA-87. Only the shortlisted can release who they are — after the commit block, before the reveal deadline. Everyone else is never revealed.',
    art: [['Signature', `ML-DSA-87 · 4,627 bytes · ${SIG_HEAD}…`], ['Cap', 'fixed at creation · 3 of 3 signed']],
  },
];

export function Landing() {
  const [byte, setByte] = useState<{ i: number; hex: string } | null>(null);
  const [motionPaused, setMotionPaused] = useState(false);
  const [coarse] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  // Polled live block (lib/liveBlock): advances every 30s from the Diana
  // RPC, API-health fallback; the snapshot is shown, honestly labelled
  // with its time, only while neither answers. displayBlock never lets it
  // go backwards. The live read is primed pre-paint in main.tsx, so the
  // snapshot window is one fetch, not the old ~10–15 s viem import.
  const shown = useLiveBlock();
  const liveJobs = useLiveJobs();
  const lj = liveJobs.data;
  const liveLine = lj
    ? `${lj.jobs.length} live job${lj.jobs.length === 1 ? '' : 's'} on chain · ${lj.applications} application${lj.applications === 1 ? '' : 's'} on chain`
    : liveJobs.isError ? 'live chain read unavailable' : 'reading the chain…';
  // Local LAB applications sealed in this browser (progress.ts — the same
  // store the apply flow writes). On chain the count is still 0; the local
  // figure is labelled LAB wherever it is shown, never as on-chain.
  const [localApps] = useState(() => totalLocalApps());
  const localAppsText = localApps === 1 ? '1 local application' : `${localApps} local applications`;

  return (
    <div className="cr-landing" id="top">
      <Nav links={[['How it works', '#story'], ['Proof', '#proof'], ['For judges', '/judges']]} appHref="/jobs" live={shown.live} />

      <section className="cr-hero" data-testid="hero" data-dark>
        <div className="cr-wrap cr-hero__grid">
          <div className="cr-hero__copy">
            <span className="cr-kicker">Encrypted hiring · QoreChain Diana testnet</span>
            {/* R2-02: breakAfter={2} forces the mobile line break after
              "THE" (see index.css .cr-rise-break). Measured cause of the
              0.1858 mobile CLS: at 390px Inter 800 "JUDGE THE WORK" is
              363px in a 350px container (wraps to 2 lines, h1 114px) while
              the fallback sans is 347px (1 line, h1 82px) — so the h1 grew
              a line when the font landed and pushed deck/lead/CTAs/art down
              32px. With the break the h1 is 3 lines in EVERY font, so the
              swap cannot move layout; the live rendering is unchanged (it
              already wrapped after "THE"). Desktop untouched: the break is
              display:none above 900px. */}
            <Rise as="h1" className="cr-display" text="Judge the work" muted="cold." breakAfter={2} immediate />
            <p className="cr-hero__deck">Names unlock only after the shortlist is signed on chain.</p>
            <p className="cr-lead">
              Candidates apply from throwaway keys with their skills sealed to a three-member panel (Coldread-operated test accounts) and their
              identity locked under a key only they hold. The panel signs a capped shortlist with post-quantum
              signatures; only then can the shortlisted release who they are.
            </p>
            <div className="cr-hero__ctas">
              <Link className="cr-btn cr-btn--primary" to={`/apply/${OPEN_JOB_ID}`}><span>Apply to the open job</span><span aria-hidden> →</span></Link>
              <Link className="cr-btn cr-btn--ghost" to={`/proof/${SHOWCASE_JOB_ID}`}><span>See a full round on chain</span><span aria-hidden> →</span></Link>
            </div>
            <p className="cr-hero__alt"><Link to="/jobs">Browse open jobs</Link> · <Link to="/apply/lab-1">Apply cold — LAB sample, in this browser only</Link></p>
          </div>
          <div className="cr-hero__art">
            <div className="cr-hero-panel cr-hero-panel--dark" data-testid="hero-specimen">
              <h2 className="cr-hero-panel__title">Sealed, scored, signed</h2>
              <EnvelopeField bytes={HERO_BYTES} onInspect={(i, hex) => setByte({ i, hex })} paused={motionPaused} dark />
              <FlowDiagram paused={motionPaused} onToggle={() => setMotionPaused((p) => !p)} />
              <p className="cr-mono cr-hero-panel__sig">
                ML-DSA-87 · 4,627 bytes · {SIG_HEAD}…
              </p>
              <div className="cr-hero__cap">
                <span className="cr-mono" data-testid="byte-inspect">
                  {byte ? `byte #${byte.i.toLocaleString('en-US')} · 0x${byte.hex}` : coarse ? 'Tap the envelope to inspect a byte' : 'Hover the envelope to inspect a byte'}
                </span>
                <p>
                  <Tag kind="RECORDED" title="Generated by app/scripts/gen-hero-fixture.mjs" /> Each cell is one byte of a real
                  4,627-byte ML-DSA-87 signature. The envelope breathes — its bytes drift, and the flap lifts
                  and closes on the same slow cycle. Hover the envelope to lift the flap further, or hover or
                  tap a cell to inspect its byte.
                </p>
              </div>
              {/* D4: the under-line is three nowrap segments, so a wrap can
                only happen at a " · " separator — "not on chain yet" can
                never split and leave "yet" orphaned on its own line. */}
              {/* R6-4: this strip is real labelled status (shortlist state),
                not decoration — it must be perceivable, so no aria-hidden. */}
              <div className="cr-hero__under">
                <span className="cr-mono" data-testid="hero-under">
                  <span className="cr-nowrap">shortlist</span> · <span className="cr-nowrap">3 of 3 signed</span> · <span className="cr-nowrap">not on chain yet</span>
                </span>
                <Tag kind="ILLUSTRATION" />
              </div>
            </div>
          </div>
        </div>
        <div className="cr-wrap">
          <p className="cr-status cr-hero__docket" data-testid="hero-status">
            {lj ? <Tag kind="LIVE" /> : <Tag kind="SNAPSHOT" />} {liveLine} · 1 LAB job · {localAppsText} (LAB, not on chain)
            {' · '}
            {shown.live ? (
              <>{`Diana block ${shown.block.toLocaleString('en-US')}`} <Tag kind="LIVE" /></>
            ) : (
              // Round 5, Fix 4: the first-paint snapshot carries its TIME
              // visibly, not just the date — a bare block number with a
              // date-only tag still read as current at first paint.
              <>{`Diana block ${shown.block.toLocaleString('en-US')}`} <span className="cr-nowrap">(snapshot · recorded {SNAPSHOT.capturedAt.slice(11, 16)} UTC)</span> <Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} /></>
            )}
          </p>
        </div>
      </section>

      <section className="cr-strip" data-testid="live-strip">
        <div className="cr-wrap cr-strip__grid">
          <div>
            <p className="cr-kicker">Read from the chain</p>
            <p className="cr-strip__lead">{lj ? `${lj.jobs.length} live job${lj.jobs.length === 1 ? '' : 's'}, ${lj.applications} application${lj.applications === 1 ? '' : 's'} on chain.` : liveLine.charAt(0).toUpperCase() + liveLine.slice(1) + '.'}</p>
          </div>
          <div>
            <p className="cr-strip__note">
              The contract is deployed on Diana and the counts above are read from it on this visit
              {lj ? ` (${lj.readAt})` : ''}. {lj && lj.committedJobs === 0 ? 'No shortlist has been signed and no key has been released yet, so there is nothing of that kind to count. ' : ''}
              One LAB sample job is open as well — the full local crypto runs in your browser, no chain transaction.
              No invented users, no invented counts.
              {localApps > 0 && (
                <> You have {localAppsText} sealed in this browser — LAB, not on chain yet.</>
              )}{' '}
              {lj ? <Tag kind="LIVE" /> : <Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} />}
            </p>
            <Link className="cr-btn cr-btn--ghost" to="/apply/lab-1"><span>Open the LAB sample job</span><span aria-hidden> →</span></Link>
          </div>
        </div>
      </section>

      <section className="cr-story" id="story">
        <div className="cr-wrap">
          <p className="cr-kicker">How it works</p>
          <h2 className="cr-h2" style={{ marginTop: 12 }}>Three steps. No names until the last one.</h2>
          <div className="cr-ledger">
            {STEPS.map((s) => (
              <div key={s.n} className="cr-ledger__row">
                <span className="cr-ledger__n">{s.n}</span>
                <div className="cr-ledger__main">
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </div>
                <div className="cr-ledger__art">
                  {s.art.map(([k, v]) => (
                    <div key={k}><strong>{k}</strong> — {v}</div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="cr-shatter" data-testid="shatter">
        <div className="cr-wrap">
          <p className="cr-kicker">The argument</p>
          <h2 className="cr-h2" style={{ marginTop: 12 }}>The name goes first. The work should.</h2>
          <div className="cr-shatter__grid">
            <div className="cr-shatter__old">
              <h3>Name-first hiring</h3>
              <p>“White names receive 50 percent more callbacks for interviews.” — Bertrand &amp; Mullainathan (2004), field experiment with fictitious resumes in Boston and Chicago. <Tag kind="RECORDED" title="Verified against Crossref, DOI 10.1257/0002828042002561" /></p>
              <p className="cr-shatter__frag">A name, an age, a photo — decided before the work is read.</p>
            </div>
            <div className="cr-shatter__new">
              <h3>A cold read, on chain</h3>
              <p>The panel sees only the work. Scores are committed blind. The shortlist is signed with ML-DSA-87 and capped at creation. Identities release only after that commit — and only if the candidate agrees.</p>
              <p><strong>What this proves:</strong> a process — order of events, a cap on how many identities can ever unlock, who signed. <strong>What it does not prove:</strong> that no bias happened. Process proof — nothing more.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="cr-stage" data-dark data-testid="dark-stage">
        <div className="cr-wrap">
          <p className="cr-kicker" style={{ color: 'var(--cr-accent-on-ink)' }}>The mechanism</p>
          <h2 className="cr-h2 cr-h2--light" style={{ marginTop: 12 }}>Seal → commit → reveal</h2>
          <svg className="cr-diagram" viewBox="0 0 900 120" role="img" aria-label="Seal the skills to the panel, commit scores blind, sign the shortlist, release the key">
            <motion.path d="M40 60 H 280" pathLength={1} strokeDasharray="1 1" initial={{ strokeDashoffset: 1 }} whileInView={{ strokeDashoffset: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, ease: [0.65, 0, 0.35, 1] }} stroke="#C04532" strokeWidth="2" fill="none" />
            <motion.path d="M320 60 H 560" pathLength={1} strokeDasharray="1 1" initial={{ strokeDashoffset: 1 }} whileInView={{ strokeDashoffset: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: 0.3, ease: [0.65, 0, 0.35, 1] }} stroke="#C04532" strokeWidth="2" fill="none" />
            <motion.path d="M600 60 H 860" pathLength={1} strokeDasharray="1 1" initial={{ strokeDashoffset: 1 }} whileInView={{ strokeDashoffset: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: 0.6, ease: [0.65, 0, 0.35, 1] }} stroke="#C04532" strokeWidth="2" fill="none" />
            <text x="40" y="40" fill="#F7F3EA" fontSize="14">1 · Seal skills</text>
            <text x="320" y="40" fill="#F7F3EA" fontSize="14">2 · Commit scores blind</text>
            <text x="600" y="40" fill="#F7F3EA" fontSize="14">3 · Sign shortlist → release</text>
            <text x="40" y="100" fill="#A9A297" fontSize="14">ML-KEM-1024 + X25519</text>
            <text x="320" y="100" fill="#A9A297" fontSize="14">keccak256(doc) + salt</text>
            <text x="600" y="100" fill="#A9A297" fontSize="14">ML-DSA-87 · pqcVerify 0x…0a01</text>
          </svg>
          <div className="cr-diagram-steps" aria-label="Seal the skills to the panel, commit scores blind, sign the shortlist, release the key">
            <div><strong>1 · Seal skills</strong><span>ML-KEM-1024 + X25519</span></div>
            <div><strong>2 · Commit scores blind</strong><span>keccak256(doc) + salt</span></div>
            <div><strong>3 · Sign shortlist → release</strong><span>ML-DSA-87 · pqcVerify 0x…0a01</span></div>
          </div>
          <pre className="cr-term" data-testid="stage-log">{`$ node tools/reverify.mjs --job lab-1
[LAB] job lab-1 · panel 3 of 3 · threshold 2
[LAB] this is the recorded LAB run; live counts are on /judges and /proof
[LAB] digest parity: tested in vitest against the on-chain digestApply value
$ curl https://evm-testnet.qore.host -d '{"method":"eth_blockNumber"}'
{"result":"0xa736ca"}  # block 10,958,538 · 2026-11-29`}</pre>
          {/* Round 5, Fix 5: the old note dressed the ~50-minute-old
            snapshot as a live read ("was read live from Diana"). It is a
            recorded snapshot — say so, with its block, date and time. */}
          <p className="cr-stage__note"><Tag kind="RECORDED" /> The block number above is the recorded snapshot from Diana (block {(SNAPSHOT.chain.latestBlock ?? 0).toLocaleString('en-US')}, read {SNAPSHOT.capturedAt.slice(0, 10)} {SNAPSHOT.capturedAt.slice(11, 16)} UTC) — not a live read. The reverify lines are the LAB run — no chain data invented.</p>
          <Link className="cr-btn cr-btn--light" to="/jobs"><span>Open the app</span></Link>
        </div>
      </section>

      <section className="cr-proof" id="proof">
        <div className="cr-wrap">
          <p className="cr-kicker">Proof</p>
          <h2 className="cr-h2" style={{ marginTop: 12 }}>Every claim has a hash behind it — or says so.</h2>
          <div className="cr-specimen" aria-label="Recorded cryptographic sizes">
            {SPECIMEN.map(([k, v]) => (
              <div key={k} className="cr-specimen__row"><span>{k}</span><span>{v}</span></div>
            ))}
          </div>
          <div className="cr-proof__copy">
            <p>
              Contract address, deploy tx, job creation, score commits, shortlist commit, releases and the
              never-revealed list: each row of the proof page carries a block number and a link. Where the
              chain cannot see — ciphertext content, off-chain pressure, who the reviewers really are — the
              page says so in plain words.
            </p>
            <Link className="cr-btn cr-btn--primary" to={`/proof/${SHOWCASE_JOB_ID}`}><span>Read the proof page</span><span aria-hidden> →</span></Link>
          </div>
        </div>
      </section>

      <section className="cr-checks">
        <div className="cr-wrap cr-checks__grid">
          <div>
            <h2 className="cr-h2">Verify it yourself, in four steps</h2>
            <ul className="cr-checklist">
              {['Read the contract on the explorer', 'Run node tools/reverify.mjs --job <id>', 'Check the panel keys against the pinned hashes', 'Read the never-revealed table on /proof/:id'].map((s, i) => (
                <li key={s}><SvgCheck on /><span>{i + 1}. {s}</span></li>
              ))}
            </ul>
          </div>
          <pre className="cr-receipt" data-testid="cli-receipt">{`$ git clone https://github.com/mohamedwael201193/coldread
$ cd coldread/app && npm ci && npm test
$ node tools/reverify.mjs --job <id>
0 failed`}</pre>
        </div>
      </section>

      <section className="cr-final">
        <div className="cr-final__card" data-dark>
          <div className="cr-final__in">
            <span className="cr-final__seal" aria-hidden>
              <svg viewBox="0 0 24 24" width="24" height="24"><rect x="2" y="6" width="20" height="13" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M2 7l10 7 10-7" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
            </span>
            <Rise as="h2" className="cr-final__h" text="Try it in your browser." />
            <p>No wallet. No sign-up. A throwaway key is made for you, in this tab.</p>
            <Link className="cr-btn cr-btn--primary" to="/apply/lab-1"><span>Apply cold — LAB sample</span></Link>
          </div>
        </div>
      </section>

      <Footer block={shown.block} live={shown.live} />
    </div>
  );
}
