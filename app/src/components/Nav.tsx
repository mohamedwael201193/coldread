// Morphing pill navbar (pattern from patterns.md, own code).
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { useState } from 'react';
import { Link } from 'react-router-dom';

export function Nav({ links, appHref }: { links: readonly [string, string][]; appHref: string }) {
  const { scrollY } = useScroll();
  const [pill, setPill] = useState(false);
  const [open, setOpen] = useState(false);
  useMotionValueEvent(scrollY, 'change', (y) => setPill(y > 40));
  return (
    <>
      <motion.header
        className={`cr-nav ${pill ? 'is-pill' : ''}`}
        layout
        transition={{ type: 'spring', stiffness: 300, damping: 34 }}
      >
        <Link to="/" className="cr-nav__brand" aria-label="Coldread home">
          <span className="cr-mark" aria-hidden>
            <svg viewBox="0 0 24 24" width="20" height="20"><rect x="2" y="6" width="20" height="13" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M2 7l10 7 10-7" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
          </span>
          Coldread
        </Link>
        <nav className="cr-nav__links" aria-label="Sections">
          {links.map(([label, href]) => (
            <a key={href} href={href}>{label}</a>
          ))}
        </nav>
        <div className="cr-nav__end">
          <span className="cr-nav__net"><i className="cr-dot" />Diana testnet</span>
          <Link className="cr-btn cr-btn--primary cr-btn--sm" to={appHref}><span>Open the app</span></Link>
          <button className="cr-nav__menu" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>
            <i /><i />
          </button>
        </div>
      </motion.header>
      <AnimatePresence>
        {open && (
          <motion.div
            className="cr-sheet"
            initial={{ clipPath: 'circle(0% at 92% 4%)' }}
            animate={{ clipPath: 'circle(150% at 92% 4%)' }}
            exit={{ clipPath: 'circle(0% at 92% 4%)' }}
            transition={{ duration: 0.55, ease: [0.65, 0, 0.35, 1] }}
          >
            <button className="cr-sheet__close" onClick={() => setOpen(false)}>Close</button>
            {links.map(([label, href], i) => (
              <motion.a
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.15 + i * 0.06 }}
              >
                {label}
              </motion.a>
            ))}
            <Link className="cr-btn cr-btn--light" to={appHref} onClick={() => setOpen(false)}><span>Open the app</span></Link>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
