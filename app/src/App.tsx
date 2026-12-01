import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { lazy, Suspense, useEffect } from 'react';
import { Check } from './pages/Check';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import Lenis from 'lenis';
import { AppShell } from './components/AppShell';
import { SignReviewHost } from './components/SignReviewHost';
import { Employer } from './pages/Employer';
import { JobDetail } from './pages/JobDetail';
import { Jobs } from './pages/Jobs';
import { Judges } from './pages/Judges';
import { Lab } from './pages/Lab';
import { LabDetail } from './pages/LabDetail';
import { Landing } from './pages/Landing';
import { Me } from './pages/Me';
import { NotFound } from './pages/NotFound';
import { Proof, ProofIndex } from './pages/Proof';
import { Release } from './pages/Release';
import { Status } from './pages/Status';

// Apply + Reviewer are the only pages that statically import the crypto
// stack (viem / @qorechain / bip39 — the 706 kB qore chunk). They load
// lazily so the boot bundle, and every /jobs <-> /employer tab switch,
// never parses crypto code. The chunk is prefetched on idle right after
// mount and on hover/focus of any link to them, so in practice it is
// cached before the user navigates — no spinner, no blank wait: the shell
// chrome is eager and renders instantly, and the page content arrives
// with its (small, prefetched) chunk.
const Apply = lazy(() => import('./pages/Apply').then((m) => ({ default: m.Apply })));
const Reviewer = lazy(() => import('./pages/Reviewer').then((m) => ({ default: m.Reviewer })));
const Panel = lazy(() => import('./pages/Panel').then((m) => ({ default: m.Panel })));
const preloadApply = () => void import('./pages/Apply');
const preloadReviewer = () => void import('./pages/Reviewer');

const qc = new QueryClient();

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function usePrefetchCryptoPages() {
  useEffect(() => {
    // Idle prefetch: start after first paint, 2 s cap.
    let idleId: number | undefined;
    let fallbackId: number | undefined;
    const prefetch = () => { preloadApply(); preloadReviewer(); };
    if (typeof requestIdleCallback !== 'undefined') {
      idleId = requestIdleCallback(prefetch, { timeout: 2000 });
    } else {
      fallbackId = window.setTimeout(prefetch, 1000);
    }
    // Hover/focus prefetch: any link to a crypto page warms its chunk
    // before the click lands (covers fast navigators who beat idle).
    const warm = (e: Event) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]');
      const href = a?.getAttribute('href') ?? '';
      if (href.startsWith('/apply/')) preloadApply();
      else if (href === '/reviewer' || href.startsWith('/reviewer?')) preloadReviewer();
    };
    document.addEventListener('mouseover', warm, true);
    document.addEventListener('focusin', warm, true);
    return () => {
      if (idleId !== undefined) cancelIdleCallback(idleId);
      if (fallbackId !== undefined) clearTimeout(fallbackId);
      document.removeEventListener('mouseover', warm, true);
      document.removeEventListener('focusin', warm, true);
    };
  }, []);
}

export function App() {
  usePrefetchCryptoPages();
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || location.search.includes('nolenis')) return;
    const lenis = new Lenis({ lerp: 0.1 });
    let r = 0;
    const raf = (t: number) => { lenis.raf(t); r = requestAnimationFrame(raf); };
    r = requestAnimationFrame(raf);
    return () => { cancelAnimationFrame(r); lenis.destroy(); };
  }, []);
  return (
    <QueryClientProvider client={qc}>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <ScrollToTop />
          <SignReviewHost />
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route element={<AppShell />}>
              <Route path="/jobs" element={<Jobs />} />
              <Route path="/job/:id" element={<JobDetail />} />
              {/* D2: the plural deep link /jobs/:id is the same job detail
                as the canonical /job/:id — a judge typing the plural must
                land on the job, not the homepage. */}
              <Route path="/jobs/:id" element={<JobDetail />} />
              <Route path="/employer" element={<Employer />} />
              <Route path="/apply/:id" element={<Suspense fallback={null}><Apply /></Suspense>} />
              <Route path="/me" element={<Me />} />
              {/* D2: /my-applications is the same page as /me. */}
              <Route path="/my-applications" element={<Me />} />
              <Route path="/me/release/:appId" element={<Release />} />
              <Route path="/reviewer" element={<Suspense fallback={null}><Reviewer /></Suspense>} />
              <Route path="/panel" element={<Suspense fallback={null}><Panel /></Suspense>} />
              <Route path="/proof" element={<ProofIndex />} />
              <Route path="/proof/:id" element={<Proof />} />
              <Route path="/judges" element={<Judges />} />
              <Route path="/status" element={<Status />} />
              <Route path="/lab" element={<Lab />} />
              {/* D2: /lab/:id is the attack-lab detail for one LAB job
                (lab-1; lab-01 resolves to the same job). Any other id
                404s inside LabDetail — it has no lab run behind it. */}
              <Route path="/lab/:id" element={<LabDetail />} />
              <Route path="/check/:hash" element={<Check />} />
              {/* D2: the old catch-all rendered <Landing /> for EVERY
                unknown path, so /does-not-exist-xyz served the full
                homepage. Unknown routes now render the real 404 page,
                inside the app shell (sidebar + footer stay). */}
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </MotionConfig>
    </QueryClientProvider>
  );
}
