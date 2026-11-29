import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import Lenis from 'lenis';
import { AppShell } from './components/AppShell';
import { SignReviewHost } from './components/SignReviewHost';
import { Apply } from './pages/Apply';
import { Employer } from './pages/Employer';
import { JobDetail } from './pages/JobDetail';
import { Jobs } from './pages/Jobs';
import { Judges } from './pages/Judges';
import { Lab } from './pages/Lab';
import { Landing } from './pages/Landing';
import { Me } from './pages/Me';
import { Proof, ProofIndex } from './pages/Proof';
import { Release } from './pages/Release';
import { Status } from './pages/Status';
import { Reviewer } from './pages/Reviewer';

const qc = new QueryClient();

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export function App() {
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
              <Route path="/employer" element={<Employer />} />
              <Route path="/apply/:id" element={<Apply />} />
              <Route path="/me" element={<Me />} />
              <Route path="/me/release/:appId" element={<Release />} />
              <Route path="/reviewer" element={<Reviewer />} />
              <Route path="/proof" element={<ProofIndex />} />
              <Route path="/proof/:id" element={<Proof />} />
              <Route path="/judges" element={<Judges />} />
              <Route path="/status" element={<Status />} />
              <Route path="/lab" element={<Lab />} />
              <Route path="/check/:hash" element={<Jobs />} />
            </Route>
            <Route path="*" element={<Landing />} />
          </Routes>
        </BrowserRouter>
      </MotionConfig>
    </QueryClientProvider>
  );
}
