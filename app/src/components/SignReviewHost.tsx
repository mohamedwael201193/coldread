// Review-before-sign sheet (SKILL.md §7): a single global promise-based
// host. Plain-English key/value rows, a collapsed <details> with the exact
// raw digest/payload, Escape / scrim cancel, focus on the confirm button.
import { useCallback, useEffect, useRef, useState } from 'react';

export interface ReviewRequest {
  title: string;
  rows: [string, string][];
  raw?: string;
  approveLabel?: string;
}

let resolver: ((v: boolean) => void) | null = null;
let setReq: ((r: ReviewRequest | null) => void) | null = null;

/** Ask the user to review a signing payload. Resolves true only on explicit confirm. */
export function requestReview(req: ReviewRequest): Promise<boolean> {
  return new Promise((resolve) => {
    resolver = resolve;
    setReq?.(req);
  });
}

export function SignReviewHost() {
  const [req, setReqState] = useState<ReviewRequest | null>(null);
  const approveRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setReq = setReqState;
    return () => { setReq = null; };
  }, []);
  useEffect(() => {
    if (req) approveRef.current?.focus();
  }, [req]);
  const close = useCallback((v: boolean) => {
    setReqState(null);
    resolver?.(v);
    resolver = null;
  }, []);
  useEffect(() => {
    if (!req) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(false); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [req, close]);
  if (!req) return null;
  return (
    <div className="cr-sheet-scrim" role="presentation" onClick={() => close(false)} data-testid="sign-review">
      <div className="cr-review" role="dialog" aria-modal="true" aria-label={req.title} onClick={(e) => e.stopPropagation()}>
        <h2>{req.title}</h2>
        <p className="cr-review__sub">Check what you are signing. Nothing is sent until you confirm.</p>
        <dl className="cr-review__rows">
          {req.rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd className="cr-mono">{v}</dd>
            </div>
          ))}
        </dl>
        {req.raw && (
          <details className="cr-review__raw">
            <summary>Exact payload</summary>
            <pre className="cr-mono">{req.raw}</pre>
          </details>
        )}
        <div className="cr-review__actions">
          <button className="cr-btn cr-btn--ghost" onClick={() => close(false)}>Cancel</button>
          <button ref={approveRef} className="cr-btn cr-btn--primary" data-testid="confirm-approve" onClick={() => close(true)}>
            {req.approveLabel ?? 'Sign and send'}
          </button>
        </div>
      </div>
    </div>
  );
}
