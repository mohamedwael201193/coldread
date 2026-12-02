// The blind-review flow as a pulsing diagram (taste-skill diagrams.md:
// the lanes/timeline concept — one input, steps in turn — re-implemented in
// our own SVG, no kit files). Five steps; a wax-red pulse travels the line
// in one 3.2s cycle (the 2.5–4s diagram cycle) and each node lights as it
// passes. The loop restarts on hover/focus, pauses from the pause button,
// and holds one still frame (pulse at Sign, nodes 1–3 lit) under 640px and
// under reduced motion. No caption under the diagram: the panel title above
// it says what it shows.
export const FLOW_STEPS = ['Apply', 'Commit', 'Reveal', 'Sign', 'Release'] as const;
export const FLOW_CYCLE_S = 3.2;

// Node centres on the 560-wide viewBox; the pulse starts at the first node
// and travels 504 units to the last (see cr-flow-pulse in index.css).
const NODE_X = [28, 154, 280, 406, 532];

// Controlled by the landing page: one "Pause motion" control pauses both
// the flow loop and the envelope breathing (see Landing.tsx).
export function FlowDiagram({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  return (
    <figure className={`cr-flow${paused ? ' cr-flow--paused' : ''}`} data-testid="flow-diagram">
      <svg
        viewBox="0 0 560 48"
        role="img"
        aria-label="Blind review, end to end: apply, commit, reveal, sign, release. A pulse travels the line once every 3.2 seconds."
      >
        <line x1="28" y1="32" x2="532" y2="32" className="cr-flow__track" />
        <g className="cr-flow__pulse">
          <circle cx="28" cy="32" r="10" className="cr-flow__halo" />
          <circle cx="28" cy="32" r="4.5" className="cr-flow__dot" />
        </g>
        {FLOW_STEPS.map((s, i) => (
          <g key={s}>
            <circle cx={NODE_X[i]} cy="32" r="7" className={`cr-flow__node cr-flow__node--${i + 1}`} />
          </g>
        ))}
      </svg>
      {/* Labels are HTML, not SVG text, so they stay at a fixed 14px instead of
          scaling down with the diagram; the first and last anchor to the
          edges so "Release" is never clipped. */}
      <div className="cr-flow__labels" aria-hidden="true">
        {FLOW_STEPS.map((s, i) => (
          <span key={s} className={`cr-flow__label${i === 0 ? ' is-first' : i === FLOW_STEPS.length - 1 ? ' is-last' : ''}`} style={{ left: `${(NODE_X[i] / 560) * 100}%` }}>{s}</span>
        ))}
      </div>
      <div className="cr-flow__row">
        <button
          type="button"
          className="cr-btn cr-btn--ghost cr-btn--sm cr-flow__pause"
          aria-pressed={paused}
          onClick={onToggle}
        >
          <span>{paused ? 'Resume motion' : 'Pause motion'}</span>
        </button>
      </div>
    </figure>
  );
}
