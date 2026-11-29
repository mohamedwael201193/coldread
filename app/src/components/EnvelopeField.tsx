// Hero artefact canvas: the sealed envelope. The 4,627 bytes of a real
// ML-DSA-87 signature (src/data/heroSignature.json — RECORDED, generated
// by scripts/gen-hero-fixture.mjs) are packed as cells inside an envelope
// shape: rectangular body + triangular flap + a wax seal at the flap point.
// Cells fly in once on load (the hero entrance, 1.1s), then the envelope
// breathes: its bytes drift out and settle on a slow 8s time-driven cycle
// (parent Round 2: the envelope must move — it was static in every
// screenshot). On the same cycle the FLAP VISIBLY LIFTS: the triangular
// flap outline, the wax seal and the flap's cells rise and tilt together
// around the top edge (parent Round 3: the flap did not move in
// screenshots minutes apart, so the on-page claim was false — now the
// claim and the motion match). Hover/tap inspects an exact byte hex and freezes the
// breathing while a byte is inspected, so the grid stays put. Byte value
// maps to a wax/ink duotone (ink at 0, wax red at 255) — no green anywhere
// (v2 palette). Nothing here is scroll-linked (taste-skill: nothing moves
// because the page scrolled). The loop is paused by the shared `paused`
// prop (one Pause motion control for the envelope and the flow diagram),
// holds one still frame under reduced motion, and pauses
// off-screen. DPR capped.
//
// HOVER LIFT (J2 round 4, flap; amplitude raised round 6): the flap used
// to lift only on its own slow automatic cycle, so hovering did nothing
// visible while the caption implied it did. Hovering the canvas now adds
// its own opening on top of the automatic cycle — +0.18 rad tilt and +70
// viewBox units of rise, eased in/out over ~140ms — so the flap opens
// unmistakably further the moment the pointer arrives (seal ~60 device
// px above the cycle peak at 1920px) and settles back when it leaves.
// The breathing clock still freezes while a byte is inspected, so the
// grid stays put under the pointer.
//
// ROUND 5 ROOT CAUSE (parent re-test 2026-11-29, live site): hover
// produced NO lift in a real browser — before/after crops pixel-identical
// — while the Playwright test passed and J2 measured a ~35px rise. The
// pointer DID reach the canvas (the byte-inspect label updated), but the
// lift never engaged: `hovering` was set ONLY by `pointerenter`, and no
// `pointerenter` is ever dispatched when the pointer is ALREADY over the
// canvas when the listeners attach — page load / navigation under a parked
// mouse, the exact way a human re-tests a hero. Every later `pointermove`
// then ran with `hovering === false`, so `hoverLift` eased toward 0 and
// the flap stayed shut (the only pixel change was the hot-cell highlight,
// 0.056% of canvas pixels — measured by e2e/flap-probe, since deleted).
// Playwright's page.hover() always starts the mouse outside the element,
// so `pointerenter` always fired there and the test could never see it.
// Fix: `pointermove` itself sets `hovering = true` — a move over the
// canvas IS the pointer being here, whatever the enter history. The
// `pointerenter` handler stays as belt-and-braces; `pointerleave` still
// clears. Regression test: hero.spec.ts dispatches a pointermove with NO
// pointerenter and asserts the flap lifts (fails 0.056% on the old code).
//
// ROUND 6 ROOT CAUSE (parent re-test 2026-11-29, live site, 4th round):
// hover changed ZERO pixels in a real browser while Playwright probes
// kept passing. Measured on HEAD f097876, preview build:
//  (A) prefers-reduced-motion: `calm` gated the rAF loop off entirely,
//  so under `prefers-reduced-motion: reduce` the canvas was one dead
//  still frame — stepped hover changed 0.000% of pixels, the wax seal
//  sat frozen at the same device row for minutes, while the byte label
//  still updated (React state, not canvas). Any browser re-testing
//  with reduced motion saw a dead envelope; Playwright's default
//  no-preference context never did. Fix: the loop always runs; `calm`
//  now suppresses only the autonomous motion (entrance + breathing),
//  never the user-initiated hover redraw.
//  (B) hover was event-only: a pointer that moved onto the canvas
//  before the listeners attached left `hovering` false with no later
//  event to correct it (round 5 fixed only the parked-mouse case where
//  a pointermove DOES fire). Fix: the loop polls
//  `canvas.matches(':hover')` every frame (mouse only).
//  (C) HONEST LIMIT, not a fix: a pointer that NEVER moves after load
//  fires no event and Chromium leaves `:hover` false — viewport resize
//  and scroll do not recompute it, and no DOM API exposes a stationary
//  pointer. One pixel of movement engages the lift (pinned by
//  e2e/flap.test.ts "parked mouse"); zero movement cannot be detected
//  by any code. The old "+0.5 lift" amplitude was also too small to
//  tell apart from the cycle at a glance, so the hover opening is now
//  its own larger term (see draw()).
//
// R2-03 (J2 Round 2): the loop used to be gated off under 639px, so the
// mobile envelope was a dead still frame while the caption promised "Tap
// the envelope to inspect a byte" — an instructed action that could not
// happen. The loop now runs on touch too (throttled to 30fps, paused
// off-screen), and a `pointerdown` handler inspects the tapped byte, so
// the tap the copy promises works on a phone.
import { useEffect, useRef } from 'react';

export function EnvelopeField({ bytes, onInspect, paused, dark }: {
  bytes: Uint8Array;
  onInspect?: (index: number, hex: string) => void;
  paused?: boolean;
  // Dark hero (Landing v3): cells read parchment -> wax red on ink instead
  // of ink -> wax red on parchment; outline and rings go parchment-faint.
  dark?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused ?? false);
  pausedRef.current = paused ?? false;
  const stateRef = useRef({ hover: -1, start: 0, breathMs: 0, prev: 0, hovering: false, hoverLift: 0 });

  useEffect(() => {
    const cvEl = ref.current;
    if (!cvEl) return;
    const cv: HTMLCanvasElement = cvEl;
    const ctx = cv.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // R2-03: the still frame applies to reduced motion ONLY. Small screens
    // used to be calm too, which killed the loop and the inspect handler
    // on phones while the caption promised a tap.
    const calm = still;
    const touch = matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2);
    let W = 0, H = 0, raf = 0, visible = true, last = 0;
    const st = stateRef.current;
    st.start = performance.now();

    // Envelope geometry in a 640x520 viewBox, scaled to the canvas. The body
    // fills the frame (y 40..480, 40px margins): the v2 body (y 150..450)
    // left the envelope small in a tall empty frame.
    const VB = { w: 640, h: 520 };
    const body = { x: 70, y: 40, w: 500, h: 440 };
    const flapTip = { x: 320, y: 320 };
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
      // Flap: triangle (70,40)-(570,40)-(320,320): a point is in the flap
      // when it is above the two sloping edges.
      const leftEdge = 40 + ((x - 70) / 250) * 280;
      const rightEdge = 40 + ((570 - x) / 250) * 280;
      const flap = y < Math.min(leftEdge, rightEdge);
      cells.push({ x, y, flap, dx: x - cx, dy: y - cy });
    }
    const shade = (b: number) => {
      // Byte value -> duotone. Light: ink #1B1815 at 0, wax red #9E2B1E at
      // 255. Dark: parchment #F7F3EA at 0, wax red #C04532 at 255.
      const t = b / 255;
      return dark ? {
        r: Math.round(247 + (192 - 247) * t),
        g: Math.round(243 + (69 - 243) * t),
        b: Math.round(234 + (50 - 234) * t),
      } : {
        r: Math.round(27 + (158 - 27) * t),
        g: Math.round(24 + (43 - 24) * t),
        b: Math.round(21 + (30 - 21) * t),
      };
    };

    const resize = () => {
      const parent = cv.parentElement;
      if (!parent) return;
      const r = parent.getBoundingClientRect();
      W = r.width; H = r.height;
      cv.width = Math.max(1, W * dpr); cv.height = Math.max(1, H * dpr);
      cv.style.width = `${W}px`; cv.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
      const t = calm ? 1 : Math.min(1, (now - st.start) / 1100);
      // Breathing: a slow 8s cycle, 0 -> 0.45 -> 0 (smooth at both ends).
      // Frozen while a byte is inspected (hover) or the motion is paused,
      // so the grid never drifts under the pointer.
      const breath = calm ? 0 : (st.breathMs / 8000) % 1;
      const sc = 0.45 * (0.5 - 0.5 * Math.cos(breath * Math.PI * 2));
      // Flap lift: the automatic cycle (0..1: at peak the flap group
      // rises ~46 viewBox units and tilts ~7° around the top edge, then
      // closes) PLUS the hover lift, kept as separate terms. Round 6:
      // the old combined "+0.5 lift" read as no change at all in a real
      // browser — the hover opening must be unmistakably larger than
      // anything the cycle alone reaches, so hover adds its own +0.18
      // rad and +70 units on top of the cycle (seal ~60 device px above
      // the cycle peak at 1920px).
      const cycleLift = sc / 0.45; // 0..1
      const hoverLift = st.hoverLift; // 0..1, eased in/out over ~140ms
      const hover = st.hover;
      ctx.clearRect(0, 0, W, H);
      // Envelope outline (hairline).
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(s, s);
      ctx.strokeStyle = dark ? 'rgba(247,243,234,0.4)' : 'rgba(24,24,27,0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(body.x, body.y, body.w, body.h);
      // The flap (triangle outline + wax seal) lifts as one rigid group:
      // rotate around the top-edge centre, then rise. The body outline
      // stays put, so the opening reads as an opening, not a drift.
      ctx.save();
      ctx.translate(flapTip.x, body.y);
      ctx.rotate(-(cycleLift * 0.12 + hoverLift * 0.18));
      ctx.translate(0, -(cycleLift * 46 + hoverLift * 70));
      ctx.translate(-flapTip.x, -body.y);
      ctx.beginPath();
      ctx.moveTo(body.x, body.y);
      ctx.lineTo(flapTip.x, flapTip.y);
      ctx.lineTo(body.x + body.w, body.y);
      ctx.stroke();
      // Wax seal at the flap point (wax red = locked) — rides the flap.
      ctx.fillStyle = '#9E2B1E';
      ctx.beginPath();
      ctx.arc(flapTip.x, flapTip.y + 4, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F7F3EA';
      ctx.font = '700 13px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CR', flapTip.x, flapTip.y + 5);
      ctx.restore();
      // Concentric seal rings (the mechanism as art — reference 2/6: the
      // commit radiates from the seal like ripples/target rings). Drawn
      // before the cells, so the bytes sit on top; very faint, so they read
      // as atmosphere, not as a second diagram.
      ctx.strokeStyle = dark ? 'rgba(247,243,234,0.09)' : 'rgba(27,24,21,0.07)';
      ctx.lineWidth = 1.5;
      for (const r of [80, 140, 200]) {
        ctx.beginPath();
        ctx.arc(flapTip.x, flapTip.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Cells.
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const b = bytes[i];
        const fly = easeOutQuart(t);
        const fx = c.x + (c.dx * 0.9 + (c.flap ? -40 : 40)) * (1 - fly);
        const fy = c.y + (c.dy * 0.9 - 60) * (1 - fly);
        // The breathing disperses the cells from the envelope centre and
        // lifts them slightly — the flap's cells ride the flap: they rise
        // with it and spread sideways as it opens, then settle back. The
        // rise is weighted by depth below the top edge, so cells near the
        // hinge (which barely move when the rigid flap rotates) stay put
        // instead of flying off the top of the canvas at full hover lift.
        const depth = (c.y - body.y) / (flapTip.y - body.y);
        const lx = c.flap ? (c.x - flapTip.x) * (cycleLift * 0.18 + hoverLift * 0.30) : 0;
        const ly = c.flap ? depth * (cycleLift * 70 + hoverLift * 55) : 0;
        const sx = fx + c.dx * sc * 1.15 + lx;
        const sy = fy + c.dy * sc * 1.15 - sc * 30 - ly;
        const a = 0.25 + fly * 0.75;
        const c3 = shade(b);
        const hot = i === hover;
        if (c.flap) {
          ctx.fillStyle = hot ? `rgba(192,69,50,${a})` : dark
            ? `rgba(247,243,234,${(0.55 + (b / 255) * 0.35) * a})`
            : `rgba(27,24,21,${(0.55 + (b / 255) * 0.35) * a})`;
        } else {
          ctx.fillStyle = hot ? `rgba(192,69,50,${a})` : `rgba(${c3.r},${c3.g},${c3.b},${(0.45 + (b / 255) * 0.5) * a})`;
        }
        const sz = cell * (hot ? 1.5 : 1);
        ctx.fillRect(sx - sz / 2, sy - sz / 2, sz, sz);
      }
      ctx.restore();
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      if (touch && now - last < 33) return;
      last = now;
      // Advance the breathing clock only once the entrance is done, and
      // freeze it while a byte is inspected or the motion is paused.
      const dt = Math.min(100, now - (st.prev || now));
      st.prev = now;
      // Round 6: hover is POLLED every frame, not only event-driven. A
      // pointer that moved onto the canvas before these listeners
      // attached fires no pointerenter/pointermove for us, but the
      // canvas still matches :hover — without this poll `hovering`
      // stayed false forever in that load race. Touch is excluded: on
      // coarse pointers :hover can stick after a tap, and taps manage
      // `hovering` themselves (pointerdown/pointerup).
      if (!touch && cv.matches(':hover')) st.hovering = true;
      // Hover lift eases toward its target (~140ms) independently of the
      // breathing clock, so it also works while motion is paused.
      const hoverTarget = st.hovering ? 1 : 0;
      st.hoverLift += (hoverTarget - st.hoverLift) * Math.min(1, dt / 140);
      if (!calm && (now - st.start) >= 1100 && st.hover < 0 && !pausedRef.current) st.breathMs += dt;
      draw(now);
    };

    // Nearest cell to a pointer position (viewBox coords), or -1.
    const pick = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      const s = Math.min(r.width / VB.w, r.height / VB.h);
      const ox = (r.width - VB.w * s) / 2, oy = (r.height - VB.h * s) / 2;
      const vx = (e.clientX - r.left - ox) / s, vy = (e.clientY - r.top - oy) / s;
      let best = -1, bestD = 1e9;
      for (let i = 0; i < cells.length; i++) {
        const d = Math.hypot(cells[i].x - vx, cells[i].y - vy);
        if (d < bestD) { bestD = d; best = i; }
      }
      return bestD < 14 ? best : -1;
    };
    // Hover: track the nearest cell while the pointer moves.
    // Round 5: a pointermove over the canvas IS hovering — set it here,
    // not only on pointerenter. If the pointer is already over the canvas
    // when these listeners attach (page load under a parked mouse), no
    // pointerenter is ever dispatched and the hover lift never engaged.
    const move = (e: PointerEvent) => {
      st.hovering = true;
      const next = pick(e);
      if (next !== st.hover) {
        st.hover = next;
        if (next >= 0 && onInspect) onInspect(next, bytes[next].toString(16).padStart(2, '0'));
      }
    };
    // Tap (R2-03): a tap inspects the tapped byte — the caption promises
    // it on touch screens, and `pointermove` alone never fires for a tap.
    // Repaints immediately so the highlight shows even on the first frame.
    const tap = (e: PointerEvent) => {
      // A tap is a hover on touch: lift the flap while the finger is down.
      st.hovering = true;
      const idx = pick(e);
      if (idx < 0) return;
      st.hover = idx;
      if (onInspect) onInspect(idx, bytes[idx].toString(16).padStart(2, '0'));
      draw(performance.now());
    };
    const leave = () => { st.hover = -1; st.hovering = false; };
    // Hover lift: the pointer arriving anywhere on the canvas lifts the
    // flap; leaving settles it back. Touch clears on pointerup (a tap
    // lifts only while the finger is down); a mouse clears on leave.
    // `pointerenter` is belt-and-braces only — `move` above is the ground
    // truth, since enter never fires for a pointer already parked over
    // the canvas when the listeners attach (round 5 root cause).
    const enter = () => { st.hovering = true; };
    const up = (e: PointerEvent) => { if (e.pointerType !== 'mouse') st.hovering = false; };

    const parent = cv.parentElement;
    const ro = parent ? new ResizeObserver(resize) : null;
    if (parent) ro!.observe(parent);
    resize();
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(cv);
    // Round 6: the loop ALWAYS runs — reduced motion used to gate it off
    // entirely (`if (!calm)`), so under `prefers-reduced-motion: reduce`
    // the canvas was one dead still frame and hover could never lift the
    // flap (measured 0.000% pixel change on hover, seal frozen, while the
    // byte-inspect label still updated — the parent's round-6 report).
    // Reduced motion still suppresses the AUTONOMOUS motion (the entrance
    // is settled via `t = 1` and the breathing clock never advances —
    // see `calm` in draw/loop), but hover is user-initiated feedback,
    // not ambient animation, so the loop must run to ease it and redraw.
    raf = requestAnimationFrame(loop);
    // Inspect handlers attach always (R2-03): hover on desktop, tap on
    // touch. The loop alone never fires them.
    cv.addEventListener('pointermove', move, { passive: true });
    cv.addEventListener('pointerdown', tap);
    cv.addEventListener('pointerleave', leave);
    cv.addEventListener('pointerenter', enter);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    return () => {
      cancelAnimationFrame(raf); ro?.disconnect(); io.disconnect();
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerdown', tap);
      cv.removeEventListener('pointerleave', leave);
      cv.removeEventListener('pointerenter', enter);
      cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointercancel', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bytes]);

  return (
    <div className="cr-envelope" data-testid="envelope-field">
      <canvas ref={ref} aria-label="Sealed envelope: each cell is one byte of a real 4,627-byte ML-DSA-87 signature" role="img" />
    </div>
  );
}
