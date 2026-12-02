// A step tracker for multi-step and on-chain flows. Each step's state comes
// from what really happened (a wallet answer, a receipt), never from a timer.
import { explorerTxUrl, isEvmHash, txUrl } from '../lib/config';

export type StepState = 'todo' | 'active' | 'done' | 'error';
export interface Step { label: string; state: StepState; detail?: string; tx?: string }

export function Steps({ steps, label }: { steps: Step[]; label: string }) {
  return (
    <ol className="cr-steps" aria-label={label}>
      {steps.map((s, i) => (
        <li key={s.label} className={`cr-steps__item cr-steps__item--${s.state}`} aria-current={s.state === 'active' ? 'step' : undefined}>
          <span className="cr-steps__dot" aria-hidden="true">{s.state === 'done' ? <svg viewBox="0 0 16 16" width="14" height="14"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg> : s.state === 'error' ? '!' : i + 1}</span>
          <span className="cr-steps__text">
            <span className="cr-steps__label">{s.label}</span>
            {s.detail && <span className="cr-steps__detail">{s.detail}</span>}
            {s.tx && (
              <span className="cr-steps__detail cr-mono" data-testid="step-tx">
                tx <a href={txUrl(s.tx)} title={s.tx}>{s.tx.slice(0, 10)}…{s.tx.slice(-6)}</a>
                {isEvmHash(s.tx) && <> · <a href={explorerTxUrl(s.tx)} target="_blank" rel="noreferrer">explorer</a></>}
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Progress of one on-chain action: what the wallet and the chain said, in order. */
export type TxPhase = 'idle' | 'signing' | 'relaying' | 'mined' | 'failed';
export function TxProgress({ phase, hash, block, error, signer }: { phase: TxPhase; hash?: string; block?: string; error?: string; signer?: string }) {
  if (phase === 'idle') return null;
  const order: TxPhase[] = ['signing', 'relaying', 'mined'];
  const at = phase === 'failed' ? -1 : order.indexOf(phase);
  const st = (i: number): StepState => (phase === 'failed' ? (i === 0 ? 'error' : 'todo') : i < at ? 'done' : i === at ? (phase === 'mined' ? 'done' : 'active') : 'todo');
  return (
    <div className="cr-txprog" role="status" aria-live="polite">
      <Steps
        label="Transaction progress"
        steps={[
          { label: 'Signed', state: st(0), detail: phase === 'signing' ? `Waiting for ${signer ?? 'the wallet'}` : 'ML-DSA-87' },
          { label: 'Sent', state: st(1), detail: phase === 'relaying' ? 'Relayer is sending it to Diana' : 'scoped EVM window' },
          { label: 'On chain', state: st(2), detail: block ? `block ${block}` : 'pqcVerify on chain' },
        ]}
      />
      {hash && <p className="cr-mono cr-txprog__hash">tx <a href={`/check/${hash}`}>{hash}</a> · <a href={explorerTxUrl(hash)} target="_blank" rel="noreferrer">explorer</a></p>}
      {phase === 'failed' && error && <p className="cr-txprog__err">{error}</p>}
    </div>
  );
}
