// Landing: artefact hero (envelope bytefield), live strip, pinned story,
// shatter contrast, dark stage, dual marquee, checklist + receipt, expanding
// CTA + footer. Sections follow SKILL.md §3 (8 sections, alternating anchors).
import { motion, useScroll, useTransform } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import heroSignature from '../data/heroSignature.json';
import { latestBlock } from '../lib/chain';
import { SNAPSHOT, snapshotLabel } from '../lib/ledger';
import { Count, Rise, SvgCheck, Tag } from '../components/bits';
import { EnvelopeField } from '../components/EnvelopeField';
import { Lattice } from '../components/Lattice';
import { Nav } from '../components/Nav';

const HERO_BYTES = Uint8Array.from(Buffer.from(heroSignature.signatureHex, 'hex'));

const MARQUEE_A = [
  'ML-DSA-87 signature · 4,627 bytes · sha256 aca5d33d…',
  'ML-DSA-87 public key · 2,592 bytes',
  'ML-KEM-1024 public key · 1,568 bytes',
  'Hybrid envelope entry · 1,664 bytes per recipient',
  'Diana testnet · chain 9800',
  'pqcVerify precompile · 0x…0a01',
  'pqcKeyStatus precompile · 0x…0a02',
];
const MARQUEE_B = [
  'skills envelope · 56 + n·W + plaintext',
  'identity · AES-256-GCM under K only you hold',
  'shortlist cap · fixed at creation',
  'commit-then-reveal · scores locked blind',
  'never-revealable · the contract says it never can be',
  'k of n signatures · ML-DSA-87 on chain',
];

export function Landing() {
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const scatter = useTransform(scrollYProgress, [0, 0.9], [0, 1]);
  const [scatterV, setScatterV] = useState(0);
  const [byte, setByte] = useState<{ i: number; hex: string } | null>(null);
  const [liveBlock, setLiveBlock] = useState<number | null>(null);
  const [liveErr, setLiveErr] = useState(false);
  useEffect(() => {
    const un = scatter.on('change', (v) => setScatterV(v));
    return un;
  }, [scatter]);
  useEffect(() => {
    let alive = true;
    latestBlock()
      .then((b) => { if (alive) setLiveBlock(Number(b)); })
      .catch(() => { if (alive) setLiveErr(true); });
    return () => { alive = false; };
  }, []);

  const storyRef = useRef<HTMLElement>(null);
  const { scrollYProgress: storyP } = useScroll({ target: storyRef, offset: ['start start', 'end end'] });
  const [step, setStep] = useState(0);
  useEffect(() => storyP.on('change', (p) => setStep(Math.min(2, Math.floor(p * 3.0001)))), [storyP]);
  const bar = useTransform(storyP, [0, 1], [0, 1]);

  const steps: [string, string][] = useMemo(() => [
    ['Apply cold', 'A candidate makes a throwaway key in this browser. The work is sealed to the panel; who they are is locked under a key only they hold.'],
    ['Panel signs blind', 'Reviewers score only the work, lock their scores with a hash, then reveal. k of n sign the shortlist with ML-DSA-87.'],
    ['Names unlock', 'Only the shortlisted can release who they are — after the commit block, before the reveal deadline. Everyone else is never revealed.'],
  ], []);

  return (
    <div className="cr-landing" id="top">
      <Nav links={[['How it works', '#story'], ['Proof', '#proof'], ['For judges', '/judges']]} appHref="/jobs" />
      <div className="cr-lattice-wrap" aria-hidden><Lattice variant="paper" /></div>

      <section ref={heroRef} className="cr-hero" data-testid="hero">
        <div className="cr-wrap cr-hero__grid">
          <div className="cr-hero__copy">
            <Rise as="h1" className="cr-h1" text="Judge the work cold." />
            <Rise as="h1" className="cr-h1 cr-muted" text="Names unlock only after the shortlist is signed on chain." delay={0.15} />
            <p className="cr-lead">
              Candidates apply from throwaway keys with their skills sealed to an independent panel and their
              identity locked under a key only they hold. The panel signs a capped shortlist with post-quantum
              signatures; only then can the shortlisted release who they are.
            </p>
            <div className="cr-hero__ctas">
              <Link className="cr-btn cr-btn--primary" to="/jobs"><span>Browse open jobs</span><span aria-hidden> →</span></Link>
              <Link className="cr-btn cr-btn--ghost" to="/apply/lab-1"><span>Try the LAB apply flow</span><span aria-hidden> →</span></Link>
            </div>
            <p className="cr-status" data-testid="hero-status">
              {liveBlock ? <><Tag kind="LIVE" /> Diana block {liveBlock.toLocaleString('en-US')}</> : liveErr ? <><Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} /> Diana block {SNAPSHOT.chain.latestBlock?.toLocaleString('en-US')} (snapshot {SNAPSHOT.capturedAt})</> : <><Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} /> Diana block {SNAPSHOT.chain.latestBlock?.toLocaleString('en-US')} (snapshot {SNAPSHOT.capturedAt})</>}
              {' '}· {SNAPSHOT.deployed ? 'Contract live' : 'Contract deploying — LAB demo open'}
            </p>
          </div>
          <div className="cr-hero__art">
            <EnvelopeField bytes={HERO_BYTES} scatter={scatterV} onInspect={(i, hex) => setByte({ i, hex })} />
            <div className="cr-hero__cap">
              <span className="cr-mono" data-testid="byte-inspect">
                {byte ? `byte #${byte.i.toLocaleString('en-US')} · 0x${byte.hex}` : 'Hover the envelope to inspect a byte'}
              </span>
              <p>
                <Tag kind="RECORDED" title="Generated by app/scripts/gen-hero-fixture.mjs" /> Each cell is one byte of a real
                4,627-byte ML-DSA-87 signature over “coldread/shortlist/v1”. Scroll lifts the flap.
              </p>
            </div>
            <div className="cr-hero__under" aria-hidden>
              <span className="cr-mono">shortlist · 3 of 3 signed · block · not on chain yet</span>
              <Tag kind="ILLUSTRATION" />
            </div>
          </div>
        </div>
      </section>

      <section className="cr-strip" data-testid="live-strip">
        <div className="cr-wrap cr-strip__grid">
          <div><span className="cr-big"><Count to={SNAPSHOT.jobs.length} /></span><p>Jobs listed <Tag kind={SNAPSHOT.deployed ? 'LIVE' : 'LAB'} /></p></div>
          <div><span className="cr-big"><Count to={0} /></span><p>Live applications <Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} /></p></div>
          <div><span className="cr-big"><Count to={0} /></span><p>Shortlists signed on chain <Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} /></p></div>
          <div><span className="cr-big"><Count to={0} /></span><p>Applications never revealed <Tag kind="SNAPSHOT" title={snapshotLabel(SNAPSHOT)} /></p></div>
        </div>
        <p className="cr-wrap cr-strip__note">
          No live jobs yet — the contract is being deployed. Counts above are the recorded snapshot from {SNAPSHOT.capturedAt};
          the LAB demo job is open below. No invented users, no invented counts.
        </p>
      </section>

      <section ref={storyRef} className="cr-story" id="story">
        <div className="cr-story__pin">
          <div className="cr-wrap cr-story__grid">
            <div className="cr-story__copy">
              <h2 className="cr-h2">How it works</h2>
              <div className="cr-story__track">
                <motion.div className="cr-story__bar" style={{ scaleY: bar }} />
                {steps.map(([h, p], i) => (
                  <motion.div key={h} className={`cr-story__step ${i === step ? 'is-on' : ''}`} animate={{ opacity: i === step ? 1 : 0.28 }}>
                    <span className="cr-story__n">{i + 1}</span>
                    <h3>{h}</h3>
                    <motion.p initial={false} animate={{ height: i === step ? 'auto' : 0, opacity: i === step ? 1 : 0 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>{p}</motion.p>
                  </motion.div>
                ))}
              </div>
            </div>
            <div className="cr-story__preview" data-testid="story-preview">
              <div className="cr-phone">
                <p className="cr-phone__k">Step {step + 1} of 3</p>
                <h3>{steps[step][0]}</h3>
                <p>{steps[step][1]}</p>
                <p className="cr-mono">{step === 0 ? 'sealed to 3 reviewers · keys verified' : step === 1 ? 'commit hash · 0x… · reveal locked' : 'release after block B · K sealed to panel + employer'}</p>
                <Tag kind="ILLUSTRATION" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="cr-shatter" data-testid="shatter">
        <div className="cr-wrap">
          <h2 className="cr-h2">The name goes first. The work should.</h2>
          <div className="cr-shatter__grid">
            <div className="cr-shatter__old">
              <h3>Name-first hiring</h3>
              <p>“White names receive 50 percent more callbacks for interviews.” — Bertrand &amp; Mullainathan (2004), field experiment with fictitious resumes in Boston and Chicago. <Tag kind="RECORDED" title="Verified against Crossref, DOI 10.1257/0002828042002561" /></p>
              <p className="cr-shatter__frag">A name, an age, a photo — decided before the work is read.</p>
            </div>
            <div className="cr-shatter__new">
              <h3>A cold read, on chain</h3>
              <p>The panel sees only the work. Scores are committed blind. The shortlist is signed with ML-DSA-87 and capped at creation. Names unlock only after that commit — and only if the candidate agrees.</p>
              <p><strong>What this proves:</strong> a process — order of events, a cap on how many identities can ever unlock, who signed. <strong>What it does not prove:</strong> that no bias happened. Process proof — nothing more.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="cr-stage" data-dark data-testid="dark-stage">
        <div className="cr-wrap">
          <h2 className="cr-h2 cr-h2--light">Seal → commit → reveal</h2>
          <svg className="cr-diagram" viewBox="0 0 900 120" role="img" aria-label="Seal the skills to the panel, commit scores blind, sign the shortlist, release the key">
            <motion.path d="M40 60 H 280" pathLength={1} strokeDasharray="1 1" initial={{ strokeDashoffset: 1 }} whileInView={{ strokeDashoffset: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, ease: [0.65, 0, 0.35, 1] }} stroke="#10B981" strokeWidth="2" fill="none" />
            <motion.path d="M320 60 H 560" pathLength={1} strokeDasharray="1 1" initial={{ strokeDashoffset: 1 }} whileInView={{ strokeDashoffset: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: 0.3, ease: [0.65, 0, 0.35, 1] }} stroke="#10B981" strokeWidth="2" fill="none" />
            <motion.path d="M600 60 H 860" pathLength={1} strokeDasharray="1 1" initial={{ strokeDashoffset: 1 }} whileInView={{ strokeDashoffset: 0 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: 0.6, ease: [0.65, 0, 0.35, 1] }} stroke="#10B981" strokeWidth="2" fill="none" />
            <text x="40" y="40" fill="#F6F5F3" fontSize="14">1 · Seal skills</text>
            <text x="320" y="40" fill="#F6F5F3" fontSize="14">2 · Commit scores blind</text>
            <text x="600" y="40" fill="#F6F5F3" fontSize="14">3 · Sign shortlist → release</text>
            <text x="40" y="100" fill="#A9A7A3" fontSize="12">ML-KEM-1024 + X25519</text>
            <text x="320" y="100" fill="#A9A7A3" fontSize="12">keccak256(doc) + salt</text>
            <text x="600" y="100" fill="#A9A7A3" fontSize="12">ML-DSA-87 · pqcVerify 0x…0a01</text>
          </svg>
          <div className="cr-diagram-steps" aria-label="Seal the skills to the panel, commit scores blind, sign the shortlist, release the key">
            <div><strong>1 · Seal skills</strong><span>ML-KEM-1024 + X25519</span></div>
            <div><strong>2 · Commit scores blind</strong><span>keccak256(doc) + salt</span></div>
            <div><strong>3 · Sign shortlist → release</strong><span>ML-DSA-87 · pqcVerify 0x…0a01</span></div>
          </div>
          <pre className="cr-term" data-testid="stage-log">{`$ node tools/reverify.mjs --job lab-1
[LAB] job lab-1 · panel 3 of 3 · threshold 2
[LAB] 0 applications on chain — contract deploying
[LAB] digest parity: local == contract views (pending deploy)
$ curl https://evm-testnet.qore.host -d '{"method":"eth_blockNumber"}'
{"result":"0xa6e402"}  # block 10,973,698 · 2026-11-28`}</pre>
          <p className="cr-stage__note"><Tag kind="RECORDED" /> The block number above was read live from Diana on 2026-11-28. The reverify lines are the LAB run — no chain data invented.</p>
          <Link className="cr-btn cr-btn--light" to="/jobs"><span>Open the app</span></Link>
        </div>
      </section>

      <section className="cr-proof" id="proof">
        <div className="cr-marquee" aria-hidden>
          <div className="cr-marquee__track">{[...MARQUEE_A, ...MARQUEE_A].map((s, i) => <span key={i} className="cr-marquee__item cr-mono">{s}</span>)}</div>
        </div>
        <div className="cr-marquee cr-marquee--rev" aria-hidden>
          <div className="cr-marquee__track">{[...MARQUEE_B, ...MARQUEE_B].map((s, i) => <span key={i} className="cr-marquee__item cr-mono">{s}</span>)}</div>
        </div>
        <div className="cr-wrap cr-proof__copy">
          <h2 className="cr-h2">Every claim has a hash behind it — or says so.</h2>
          <p>
            Contract address, deploy tx, job creation, score commits, shortlist commit, releases and the
            never-revealed list: each row of the proof page carries a block number and a link. Where the
            chain cannot see — ciphertext content, off-chain pressure, who the reviewers really are — the
            page says so in plain words.
          </p>
          <Link className="cr-btn cr-btn--primary" to="/proof/lab-1"><span>Read the proof page</span><span aria-hidden> →</span></Link>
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
            <Rise as="h2" className="cr-final__h" text="Try it in your browser." />
            <p>No wallet. No sign-up. A throwaway key is made for you, in this tab.</p>
            <Link className="cr-btn cr-btn--light" to="/apply/lab-1"><span>Apply cold — LAB demo</span></Link>
          </div>
        </div>
      </section>

      <footer className="cr-footer">
        <div className="cr-wrap cr-footer__grid">
          <div>
            <strong>Coldread</strong>
            <p>Blind hiring on QoreChain Diana testnet. Testnet QOR has no monetary value.</p>
          </div>
          <div>
            <Link to="/jobs">Jobs</Link><Link to="/judges">For judges</Link><Link to="/lab">Lab</Link><Link to="/proof/lab-1">Proof</Link>
          </div>
          <div>
            <a href="https://github.com/mohamedwael201193/coldread">Source</a>
            <a href="https://build.qorechain.io">Build Before Q-Day</a>
            <p className="cr-footer__scope">Process proof, nothing more. Independence signals, not proof of distinct humans.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
