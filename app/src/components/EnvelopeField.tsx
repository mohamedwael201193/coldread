// Hero artefact canvas: the sealed envelope. The 4,627 bytes of a real
// ML-DSA-87 signature (src/data/heroSignature.json — RECORDED, generated
// by scripts/gen-hero-fixture.mjs) are packed as cells inside an envelope
// shape: rectangular body + triangular flap + a wax seal at the flap point.
// Hover inspects an exact byte hex; scroll (`scatter` 0..1) lifts the flap
// and disperses the cells radially, revealing the shortlist line beneath.
// Settles to a cached offscreen bitmap when idle; DPR capped; off-screen
// paused; reduced motion renders the settled frame immediately.
import { useEffect, useRef } from 'react';

export function EnvelopeField({ bytes, scatter, onInspect }: {
  bytes: Uint8Array;
  scatter: number;
  onInspect?: (index: number, hex: string) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ hover: -1, start: 0, settled: null as HTMLCanvasElement | null });
  const scatterRef = useRef(scatter);
  scatterRef.current = scatter;

  useEffect(() => {
    const cvEl = ref.current;
    if (!cvEl) return;
    const cv: HTMLCanvasElement = cvEl;
    const ctx = cv.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const touch = matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2);
    let W = 0, H = 0, raf = 0, visible = true, last = 0;
    const st = stateRef.current;
    st.start = performance.now();

    // Envelope geometry in a 640x520 viewBox, scaled to the canvas.
    const VB = { w: 640, h: 520 };
    const body = { x: 70, y: 150, w: 500, h: 300 };
    const flapTip = { x: 320, y: 330 };
    const cell = 8;
    const gap = 2;
    const step = cell + gap;
    const cols = Math.floor(body.w / step);
    const rows = Math.floor(body.h / step);
    const total = Math.min(bytes.length, cols * rows);
    // Precompute cell centres (viewBox coords) and flap membership.
    const cells: { x: number; y: number; flap: boolean; dx: number; dy: number }[] = [];
    const cx = VB.w / 2, cy = 260;
    for (let i = 0; i < total; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      const x = body.x + c * step + cell / 2;
      const y = body.y + r * step + cell / 2;
      // Flap: triangle (70,150)-(570,150)-(320,330): a point is in the flap
      // when it is above the two sloping edges.
      const leftEdge = 150 + ((x - 70) / 250) * 180;
      const rightEdge = 150 + ((570 - x) / 250) * 180;
      const flap = y < Math.min(leftEdge, rightEdge);
      cells.push({ x, y, flap, dx: x - cx, dy: y - cy });
    }
    const shade = (b: number) => {
      // Byte value -> green depth. Flap cells are ink; body cells green.
      const g = 90 + Math.floor((b / 255) * 95);
      return g;
    };

    const resize = () => {
      const parent = cv.parentElement;
      if (!parent) return;
      const r = parent.getBoundingClientRect();
      W = r.width; H = r.height;
      cv.width = Math.max(1, W * dpr); cv.height = Math.max(1, H * dpr);
      cv.style.width = `${W}px`; cv.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      st.settled = null;
      // Paint the settled frame on every resize (including mount): the
      // canvas only animates while visible, so below the fold — the whole
      // hero art on a 390px screen — it stayed blank until scrolled into
      // view, leaving a void under the hero copy. Audit finding 2026-11-29.
      draw(st.start + 1100);
    };

    const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);

    function draw(now: number) {
      const s = Math.min(W / VB.w, H / VB.h);
      const ox = (W - VB.w * s) / 2, oy = (H - VB.h * s) / 2;
      const t = still ? 1 : Math.min(1, (now - st.start) / 1100);
      const sc = scatterRef.current;
      const hover = st.hover;
      ctx.clearRect(0, 0, W, H);
      // Envelope outline (hairline).
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(s, s);
      ctx.strokeStyle = 'rgba(24,24,27,0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(body.x, body.y, body.w, body.h);
      ctx.beginPath();
      ctx.moveTo(body.x, body.y);
      ctx.lineTo(flapTip.x, flapTip.y);
      ctx.lineTo(body.x + body.w, body.y);
      ctx.stroke();
      // Wax seal at the flap point (signal red = locked).
      ctx.fillStyle = '#B42318';
      ctx.beginPath();
      ctx.arc(flapTip.x, flapTip.y + 4, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F6F5F3';
      ctx.font = '700 13px "Funnel Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CR', flapTip.x, flapTip.y + 5);
      // Cells.
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const b = bytes[i];
        const fly = easeOutQuart(t);
        const fx = c.x + (c.dx * 0.9 + (c.flap ? -40 : 40)) * (1 - fly);
        const fy = c.y + (c.dy * 0.9 - 60) * (1 - fly);
        const sx = fx + c.dx * sc * 1.15;
        const sy = fy + c.dy * sc * 1.15 - sc * 30;
        const a = 0.25 + fly * 0.75;
        const g = shade(b);
        const hot = i === hover;
        if (c.flap) {
          ctx.fillStyle = hot ? `rgba(180,35,24,${a})` : `rgba(24,24,27,${(0.55 + (b / 255) * 0.35) * a})`;
        } else {
          ctx.fillStyle = hot ? `rgba(16,185,129,${a})` : `rgba(11,107,${g},${(0.45 + (b / 255) * 0.5) * a})`;
        }
        const sz = cell * (hot ? 1.5 : 1);
        ctx.fillRect(sx - sz / 2, sy - sz / 2, sz, sz);
      }
      ctx.restore();
      // Cache the settled frame once intro is done and nothing is active.
      if (!still && t >= 1 && sc === 0 && hover < 0 && !st.settled) {
        const off = document.createElement('canvas');
        off.width = cv.width; off.height = cv.height;
        off.getContext('2d')!.drawImage(cv, 0, 0);
        st.settled = off;
      }
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      if (touch && now - last < 33) return;
      last = now;
      const t = Math.min(1, (now - st.start) / 1100);
      const settled = st.settled;
      if (settled && t >= 1 && scatterRef.current === 0 && st.hover < 0) {
        ctx.clearRect(0, 0, W, H);
        ctx.drawImage(settled, 0, 0, W, H);
        return;
      }
      draw(now);
    };

    const move = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      const s = Math.min(r.width / VB.w, r.height / VB.h);
      const ox = (r.width - VB.w * s) / 2, oy = (r.height - VB.h * s) / 2;
      const vx = (e.clientX - r.left - ox) / s, vy = (e.clientY - r.top - oy) / s;
      let best = -1, bestD = 1e9;
      for (let i = 0; i < cells.length; i++) {
        const d = Math.hypot(cells[i].x - vx, cells[i].y - vy);
        if (d < bestD) { bestD = d; best = i; }
      }
      const next = bestD < 14 ? best : -1;
      if (next !== st.hover) {
        st.hover = next;
        st.settled = null;
        if (next >= 0 && onInspect) onInspect(next, bytes[next].toString(16).padStart(2, '0'));
      }
    };
    const leave = () => { st.hover = -1; st.settled = null; };

    const parent = cv.parentElement;
    const ro = parent ? new ResizeObserver(resize) : null;
    if (parent) ro!.observe(parent);
    resize();
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(cv);
    if (!still) {
      raf = requestAnimationFrame(loop);
      cv.addEventListener('pointermove', move, { passive: true });
      cv.addEventListener('pointerleave', leave);
    } else {
      addEventListener('scroll', () => draw(0), { passive: true });
    }
    return () => {
      cancelAnimationFrame(raf); ro?.disconnect(); io.disconnect();
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerleave', leave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bytes]);

  return (
    <div className="cr-envelope" data-testid="envelope-field">
      <canvas ref={ref} aria-label="Sealed envelope: each cell is one byte of a real 4,627-byte ML-DSA-87 signature" role="img" />
    </div>
  );
}
