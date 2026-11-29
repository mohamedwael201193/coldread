// Motion & UI primitives (re-implemented from the patterns in patterns.md /
// React Bits concepts — own code, no redistributed files).
import { animate, motion, useInView, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';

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

/** Word-by-word masked headline rise; full phrase stays in aria-label. */
export function Rise({ text, as = 'h2', className, delay = 0, muted }: {
  text: string; as?: 'h1' | 'h2' | 'h3' | 'p'; className?: string; delay?: number; muted?: string;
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
      initial={still ? 'show' : 'hide'}
      whileInView="show"
      viewport={{ once: true, amount: 0.4 }}
      aria-label={muted ? `${text} ${muted}` : text}
    >
      <span aria-hidden>
        {words.map((w, i) => renderWord(w, i, false, i === words.length - 1 && !muted))}
        {muted && <br className="cr-rise-br" />}
        {mwords.map((w, i) => renderWord(w, words.length + i, true, i === mwords.length - 1))}
      </span>
    </TagEl>
  );
}

/** Spring magnetic pull on desktop mouse pointers only. */
export function Magnetic({ children, strength = 0.28 }: { children: ReactNode; strength?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const still = useReducedMotion();
  const [pos, setPos] = useState({ x: 0, y: 0 });
  return (
    <motion.span
      ref={ref}
      className="cr-magnet"
      animate={pos}
      transition={{ type: 'spring', stiffness: 220, damping: 16, mass: 0.4 }}
      onPointerMove={(e) => {
        if (still || e.pointerType !== 'mouse' || !ref.current) return;
        const r = ref.current.getBoundingClientRect();
        setPos({ x: (e.clientX - r.left - r.width / 2) * strength, y: (e.clientY - r.top - r.height / 2) * strength });
      }}
      onPointerLeave={() => setPos({ x: 0, y: 0 })}
    >
      {children}
    </motion.span>
  );
}

/** Desktop follower ring (system cursor remains visible). */
export function Cursor() {
  const x = useMotionValue(-100), y = useMotionValue(-100);
  const sx = useSpring(x, { stiffness: 500, damping: 40, mass: 0.5 });
  const sy = useSpring(y, { stiffness: 500, damping: 40, mass: 0.5 });
  const [big, setBig] = useState(false);
  const [on, setOn] = useState(false);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    if (!matchMedia('(pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setOn(true);
    const mv = (e: PointerEvent) => {
      x.set(e.clientX);
      y.set(e.clientY);
      const t = e.target as HTMLElement;
      setBig(!!t.closest('a,button,[data-cursor]'));
      setDark(!!t.closest('[data-dark]'));
    };
    addEventListener('pointermove', mv, { passive: true });
    return () => removeEventListener('pointermove', mv);
  }, [x, y]);
  if (!on) return null;
  return (
    <motion.div
      className={`cr-cursor ${dark ? 'is-dark' : ''}`}
      style={{ x: sx, y: sy }}
      animate={{ scale: big ? 1.9 : 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      aria-hidden
    />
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
