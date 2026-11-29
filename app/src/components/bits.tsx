// Motion & UI primitives (own code).
// The global follower cursor and the magnetic pull were deleted in the v2
// identity rebuild (2026-11-29): the cursor ring sat on top of text
// everywhere, and Magnetic was unused. Byte readouts live only in the
// envelope caption under the artefact.
import { animate, motion, useInView, useReducedMotion } from 'framer-motion';
import { Fragment, useEffect, useRef, useState } from 'react';

export type TagKind = 'LIVE' | 'RECORDED' | 'ILLUSTRATION' | 'SNAPSHOT' | 'LAB' | 'DECLARED';
export function Tag({ kind, title }: { kind: TagKind; title?: string }) {
  return (
    <span className={`cr-tag cr-tag--${kind.toLowerCase()}`} title={title} data-testid={`tag-${kind.toLowerCase()}`}>
      {kind === 'LIVE' && <i className="cr-dot" aria-hidden />}
      {kind === 'SNAPSHOT' ? 'Recorded snapshot' : kind[0] + kind.slice(1).toLowerCase()}
    </span>
  );
}

export function Count({ to, className, format = (n: number) => Math.round(n).toLocaleString('en-US') }: {
  to: number; className?: string; format?: (n: number) => string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  const still = useReducedMotion();
  const [val, setVal] = useState(still ? to : 0);
  useEffect(() => {
    if (!seen) return;
    if (still) { setVal(to); return; }
    const controls = animate(0, to, { duration: 1.6, ease: [0.16, 1, 0.3, 1], onUpdate: setVal });
    return () => controls.stop();
  }, [seen, to, still]);
  return <span ref={ref} className={className}>{format(val)}</span>;
}

/** Word-by-word masked headline rise; full phrase stays in aria-label.
 * breakAfter (R2-02, mobile): insert a line break after the Nth main word.
 * The break is display:none on desktop and display:block at <=900px, so it
 * only changes the mobile layout — where it is load-bearing (see below).
 *
 * D1 (J2 round 4): the hero headline clipped intermittently at 1920px —
 * 5 of 8 loads, worst hiding "cold." almost entirely (only red
 * letter-tops visible). Measured root cause (2026-11-29, fontTools on the
 * shipped woff2 files): the glyph ink does NOT statically overflow the
 * mask — Instrument Serif italic "cold." reaches only 0.01em below the
 * baseline, and the mask gives ~0.20em clearance at 116px. The observed
 * states are exactly the rise animation's mid-flight / un-started states:
 * every word starts at y:105% inside an overflow:hidden mask, and
 * legibility depended entirely on a one-shot framer-motion whileInView
 * animation completing. Any variance in the IntersectionObserver trigger,
 * rAF scheduling (backgrounded / cloud tab) or capture timing leaves
 * words partly or wholly hidden — and with no fallback, a missed trigger
 * hides the headline forever. `immediate` (hero only) renders the final
 * state at first paint: initial "show", no whileInView gating, so no JS
 * timing can ever hide the headline. Contributing fragility, also fixed:
 * line-height 0.94 is tighter than both fonts' natural ascent+descent
 * (Inter 1.21em, Instrument Serif 1.30em), so the masks ran on negative
 * half-leading with only 0.08em of bottom padding — see index.css. */
export function Rise({ text, as = 'h2', className, delay = 0, muted, breakAfter, immediate }: {
  text: string; as?: 'h1' | 'h2' | 'h3' | 'p'; className?: string; delay?: number; muted?: string; breakAfter?: number;
  immediate?: boolean;
}) {
  const still = useReducedMotion();
  const TagEl = motion[as];
  const words = text.split(' ');
  const mwords = muted ? muted.split(' ') : [];
  // Words are rendered as masked spans for the rise animation — the space
  // between them MUST be a real text node, or the words run together
  // ("Judgthework"). Audit finding 2026-11-29: the hero headline rendered
  // with no spaces at all on both viewports.
  const renderWord = (word: string, i: number, isMuted: boolean, last: boolean) => (
    <Fragment key={`${i}-${word}-${isMuted}`}>
      <span className="cr-rise-mask">
        <motion.span
          className={isMuted ? 'cr-muted' : undefined}
          style={{ display: 'inline-block' }}
          variants={{
            hide: { y: '105%' },
            show: { y: '0%', transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: delay + i * 0.045 } },
          }}
        >
          {word}
        </motion.span>
      </span>
      {!last && ' '}
    </Fragment>
  );
  return (
    <TagEl
      className={className}
      initial={still || immediate ? 'show' : 'hide'}
      animate={immediate ? 'show' : undefined}
      whileInView={immediate ? undefined : 'show'}
      viewport={{ once: true, amount: 0.4 }}
      aria-label={muted ? `${text} ${muted}` : text}
    >
      <span aria-hidden>
        {words.map((w, i) => (
          <Fragment key={`w-${i}`}>
            {renderWord(w, i, false, i === words.length - 1 && !muted)}
            {breakAfter === i + 1 && <span className="cr-rise-break" aria-hidden />}
          </Fragment>
        ))}
        {muted && <br className="cr-rise-br" />}
        {mwords.map((w, i) => renderWord(w, words.length + i, true, i === mwords.length - 1))}
      </span>
    </TagEl>
  );
}

/** SVG self-drawing checkmark (pathLength=1 stroke-draw technique). */
const DRAW = { off: { strokeDashoffset: 1 }, on: { strokeDashoffset: 0 } };
export function SvgCheck({ on }: { on: boolean }) {
  const still = useReducedMotion();
  const v = on || still;
  return (
    <svg viewBox="0 0 40 40" className="cr-checkmark" aria-hidden>
      <circle cx="20" cy="20" r="17" className="cr-checkmark__track" />
      <motion.circle cx="20" cy="20" r="17" className="cr-checkmark__ring" pathLength={1} strokeDasharray="1 1"
        variants={DRAW} initial={still ? 'on' : 'off'} animate={v ? 'on' : 'off'}
        transition={{ duration: 0.7, ease: [0.65, 0, 0.35, 1] }} style={{ rotate: -90, transformOrigin: '50% 50%' }} />
      <motion.path d="M12.5 20.5 18 26l10-11" className="cr-checkmark__tick" pathLength={1} strokeDasharray="1 1"
        variants={DRAW} initial={still ? 'on' : 'off'} animate={v ? 'on' : 'off'}
        transition={{ duration: 0.4, delay: v && !still ? 0.55 : 0 }} />
    </svg>
  );
}
