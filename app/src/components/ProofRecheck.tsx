// "Re-check it here": runs every proof check for a live job in this tab
// (deferred crypto via import()), shows each row as it lands, lights one
// chip per ML-DSA-87 signature, then offers a one-digit tamper drill and
// the evidence file, which the same panel can re-open and re-verify.
import { useRef, useState } from 'react';
import { Banner } from './misc';
import { Tag } from './bits';
import type { CheckRow, ProofBundle, SigItem } from '../lib/proofCheck';

const ORDER = ['code', 'tx', 'sig', 'pins', 'kem', 'blind', 'short', 'order', 'never'];
const short = (h: string) => `${h.slice(0, 10)}…${h.slice(-6)}`;

export function ProofRecheck({ jobId }: { jobId: number }) {
  const [rows, setRows] = useState<CheckRow[]>([]);
  const [sigs, setSigs] = useState<SigItem[]>([]);
  const [sigTotal, setSigTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [bundle, setBundle] = useState<ProofBundle | null>(null);
  const [err, setErr] = useState('');
  const [drill, setDrill] = useState<{ fn: string; role: string; before: string; after: string; ok: boolean } | null>(null);
  const [fileResult, setFileResult] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const t0 = useRef(0);
  const [ms, setMs] = useState(0);

  const run = async () => {
    setBusy(true); setRows([]); setSigs([]); setSigTotal(0); setBundle(null); setErr(''); setDrill(null); setMs(0);
    t0.current = performance.now();
    try {
      const m = await import('../lib/proofCheck');
      const b = await m.runProofCheck(
        jobId,
        (r) => setRows((x) => { const i = x.findIndex((y) => y.id === r.id); if (i < 0) return [...x, r]; const n = x.slice(); n[i] = r; return n; }),
        (s, _done, total) => { setSigTotal(total); setSigs((x) => [...x, s]); },
      );
      setBundle(b);
      setMs(Math.round(performance.now() - t0.current));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const tamper = async () => {
    if (!bundle?.signatures[0]) return;
    const m = await import('../lib/proofCheck');
    const s = bundle.signatures[0];
    const r = m.tamper(s);
    setDrill({ fn: s.fn, role: s.role, before: s.digest, after: r.digest, ok: r.ok });
  };

  const download = () => {
    if (!bundle) return;
    const blob = new Blob([JSON.stringify(bundle, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `coldread-job-${jobId}-proof.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const openFile = async (f: File | undefined) => {
    if (!f) return;
    setFileResult('Reading the file…');
    try {
      const b = JSON.parse(await f.text()) as ProofBundle;
      if (b.kind !== 'coldread-proof-v1' || !Array.isArray(b.signatures)) throw new Error('This is not a Coldread proof file.');
      const m = await import('../lib/proofCheck');
      const r = m.verifyBundle(b);
      setFileResult(`${r.ok} of ${r.total} signatures in this file verify${r.ok === r.total ? '' : ' — the file was changed'} (job #${b.jobId}, block ${Number(b.atBlock).toLocaleString('en-US')}). Checked offline, in this tab.`);
    } catch (e) { setFileResult(e instanceof Error ? e.message : String(e)); }
  };

  const done = rows.filter((r) => r.status !== 'run').length;
  const passed = rows.filter((r) => r.status === 'pass').length;
  const failed = rows.filter((r) => r.status === 'fail').length;
  const skipped = rows.filter((r) => r.status === 'skip').length;
  const notApplicable = rows.filter((r) => r.status === 'na').length;
  const sorted = ORDER.map((id) => rows.find((r) => r.id === id)).filter(Boolean) as CheckRow[];
  const pct = Math.round((done / ORDER.length) * 100);

  return (
    <section className="cr-card cr-recheck" data-testid="proof-recheck">
      <h2>Re-check it here</h2>
      <p>
        Reads job #{jobId} from Diana and recomputes everything in this tab: the contract code, every receipt,
        every ML-DSA-87 signature (rebuilt from the calldata and checked against the signer's key on chain),
        the pinned keys, the blind score commits, the shortlist and the order of events. Nothing is sent
        and our server is not asked.
      </p>
      <button className="cr-btn cr-btn--primary cr-btn--sm" onClick={() => void run()} disabled={busy} data-testid="proof-recheck-btn">
        <span>{busy ? `Checking… ${done} of ${ORDER.length}` : bundle ? 'Check again' : `Check job #${jobId} in this tab`}</span>
      </button>
      {(busy || rows.length > 0) && (
        <div className="cr-recheck__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Checks done">
          <span style={{ width: `${pct}%` }} />
        </div>
      )}
      {err && <Banner kind="error">{err}</Banner>}
      {sorted.length > 0 && (
        <ol className="cr-recheck__rows" data-testid="proof-recheck-rows">
          {sorted.map((r) => (
            <li key={r.id} className={`cr-recheck__row is-${r.status}`} data-status={r.status}>
              <span className="cr-recheck__dot" aria-hidden="true" />
              <div>
                <b>{r.title}</b>
                <span className="cr-recheck__word">{r.status === 'run' ? 'checking' : r.status === 'pass' ? 'pass' : r.status === 'fail' ? 'FAIL' : r.status === 'na' ? 'N/A' : 'not yet'}</span>
                <p>{r.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      {sigTotal > 0 && (
        <div className="cr-recheck__sigs" aria-label="Signatures verified in this tab">
          {Array.from({ length: sigTotal }, (_, i) => sigs[i]).map((s, i) => (
            <span key={i} className={`cr-sigchip ${s ? (s.ok ? 'is-ok' : 'is-bad') : ''}`} title={s ? `${s.role} · ${s.fn} · ${s.ok ? 'verifies' : 'does not verify'}` : 'waiting'}>
              {s ? s.role.replace(/ \(.*\)$/, '').replace('panel member ', 'P').replace('employer', 'E').replace(/applicant.*/, 'A').replace('shortlisted A', 'A') : ''}
            </span>
          ))}
        </div>
      )}
      {sigTotal > 0 && <p className="cr-fine">One square per signature the contract accepted, in chain order: E employer, P panel member, A applicant. Green once it verifies in this tab.</p>}
      {bundle && (
        <>
          <p className="cr-recheck__sum" data-testid="proof-recheck-summary">
            <Tag kind="LIVE" /> {failed ? `${failed} of ${rows.length} checks failed` : `${passed} of ${rows.length - notApplicable} checks pass`}{notApplicable ? `, ${notApplicable} not applicable (no applications)` : ''}{skipped ? `, ${skipped} not reached yet (the job is still ${skipped > 1 ? 'before those steps' : 'before that step'}), 0 failed` : ''} at block {Number(bundle.atBlock).toLocaleString('en-US')} · {bundle.signatures.filter((s) => s.ok).length} of {bundle.signatures.length} signature{bundle.signatures.length === 1 ? '' : 's'} verified here · {(ms / 1000).toFixed(1)} s
          </p>
          <div className="cr-recheck__actions">
            <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => void tamper()} data-testid="proof-tamper-btn"><span>Change one digit and check again</span></button>
            <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={download} data-testid="proof-download-btn"><span>Download the evidence (JSON)</span></button>
            <button className="cr-btn cr-btn--ghost cr-btn--sm" onClick={() => fileRef.current?.click()} data-testid="proof-open-btn"><span>Open an evidence file</span></button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void openFile(e.target.files?.[0])} data-testid="proof-open-input" />
          </div>
          {drill && (
            <div className={`cr-recheck__drill ${drill.ok ? 'is-bad' : 'is-ok'}`} data-testid="proof-tamper-result">
              <p><b>{drill.ok ? 'The changed digest still verified. That would be a failure.' : 'Refused: the signature does not verify once one digit changes.'}</b></p>
              <p className="cr-mono">{drill.role} · {drill.fn}<br />signed&nbsp;&nbsp;{short(drill.before)}<br />changed {short(drill.after)}</p>
              <p className="cr-fine">The contract makes the same check through pqcVerify, so a forged or edited action never lands.</p>
            </div>
          )}
          {fileResult && <p className="cr-fine" data-testid="proof-open-result">{fileResult}</p>}
        </>
      )}
    </section>
  );
}
