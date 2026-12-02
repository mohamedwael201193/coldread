// Small shared components: byte counter, leak panel, timeline, independence
// panel, tx link, banners, skeletons.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { LeakFinding } from '../lib/leakcheck';
import { explorerTxUrl, isEvmHash, txUrl } from '../lib/config';
import { Tag, type TagKind } from './bits';

/** A tx link to the app's /check page (EVM hashes) plus the independent
 * explorer beside it, so a reader never has to trust this site alone. */
export function TxLink({ hash, label }: { hash: string; label?: string }) {
  return (
    <span className="cr-txpair">
      <a href={txUrl(hash)} className="cr-mono cr-txlink" data-testid="tx-link" title={hash}>
        {label ?? `${hash.slice(0, 10)}…${hash.slice(-6)}`}
      </a>
      {isEvmHash(hash) && (
        <> · <a href={explorerTxUrl(hash)} target="_blank" rel="noreferrer" className="cr-txlink" data-testid="tx-explorer-link">explorer</a></>
      )}
    </span>
  );
}

/** One sentence for readers who follow an explorer link and see a "not quantum-safe" label on the transaction. */
export function ExplorerNote() {
  return (
    <p className="cr-fine" data-testid="explorer-note">
      The explorer may label these transactions &ldquo;not quantum-safe&rdquo;. That label is about the outer EVM-lane envelope, which the relayer
      signs with a classical key. The ML-DSA-87 signature that authorises each action is in the calldata, and the contract checks it with precompile 0x0A01.
    </p>
  );
}

export function Banner({ kind, children }: { kind: 'info' | 'warn' | 'error'; children: ReactNode }) {
  return (
    <div className={`cr-banner cr-banner--${kind}`} role={kind === 'error' ? 'alert' : 'status'} data-testid={`banner-${kind}`}>
      {children}
    </div>
  );
}

export function ByteCounter({ used, max }: { used: number; max: number }) {
  const over = used > max;
  return (
    <span className={`cr-bytecount ${over ? 'is-over' : ''}`} data-testid="byte-counter">
      {used.toLocaleString('en-US')} / {max.toLocaleString('en-US')} bytes
    </span>
  );
}

export function LeakPanel({ findings, onStrip }: { findings: LeakFinding[]; onStrip?: () => void }) {
  if (findings.length === 0) {
    return (
      <p className="cr-leak cr-leak--ok" data-testid="leak-panel">
        No name, email, phone, link or age hint found in this text. Writing style can still identify you — prefer short structured answers.
      </p>
    );
  }
  return (
    <div className="cr-leak" data-testid="leak-panel" role="alert">
      {findings.map((f, i) => (
        <p key={i} className={`cr-leak__row cr-leak__row--${f.severity}`}>
          <strong>{f.severity === 'block' ? 'Blocked' : 'Check'}: </strong>
          {f.message} <span className="cr-mono">“{f.match}”</span>
        </p>
      ))}
      {onStrip && (
        <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={onStrip}>Strip flagged text</button>
      )}
    </div>
  );
}

export interface TimelineRow {
  n: number;
  title: string;
  detail: string;
  block?: number;
  tx?: string;
  tag: TagKind;
  done: boolean;
}
export function Timeline({ rows }: { rows: TimelineRow[] }) {
  return (
    <ol className="cr-timeline" data-testid="timeline">
      {rows.map((r) => (
        <li key={r.n} className={r.done ? 'is-done' : 'is-pending'}>
          <span className="cr-timeline__n" aria-hidden>{r.done ? '✓' : r.n}</span>
          <div>
            <h3>{r.title} <Tag kind={r.tag} /></h3>
            <p>{r.detail}</p>
            {r.block !== undefined && <p className="cr-mono">block {r.block.toLocaleString('en-US')}</p>}
            {r.tx && <p><TxLink hash={r.tx} /></p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export interface IndependenceSignal {
  label: string;
  kind: 'ON_CHAIN' | 'DECLARED';
  detail: string;
}
export function IndependencePanel({ signals }: { signals: IndependenceSignal[] }) {
  return (
    <section className="cr-indep" data-testid="independence-panel">
      <h3>Independence signals</h3>
      <p>Signals, not proof of distinct humans. Device ownership and “one human per key” cannot be proven from a chain.</p>
      <ul>
        {signals.map((s) => (
          <li key={s.label}>
            <span className={`cr-signal cr-signal--${s.kind.toLowerCase().replace('_', '-')}`}>{s.kind.replace('_', ' ')}</span>
            <strong>{s.label}</strong> — {s.detail}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="cr-back">← {children}</Link>;
}
