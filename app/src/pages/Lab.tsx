// /lab — attack lab results (RECORDED) with live revert decoding.
// The attacks run on LAB jobs with shortened timings; every row is a mined
// tx (or honestly labelled simulated) once the lab runs. Until then the
// table lists the planned attacks with their expected reverts.
import { Link } from 'react-router-dom';
import { Tag } from '../components/bits';
import { Banner } from '../components/misc';

export const ATTACKS: [string, string, string, string][] = [
  ['A1', 'Reveal scores before the commit window closes', 'RevealNotOpen', 'Planned — not yet run on chain'],
  ['A2', 'Reveal with the wrong salt', 'CommitMismatch', 'Planned — not yet run on chain'],
  ['A3', 'Commit a shortlist over the cap', 'ShortlistTooLarge', 'Planned — not yet run on chain'],
  ['A4', 'Commit a shortlist with a forged ML-DSA signature', 'BadSignature', 'Planned — not yet run on chain'],
  ['A5', 'Apply twice from one throwaway account', 'AlreadyApplied', 'Planned — not yet run on chain'],
  ['A6', 'Apply as a panel member', 'ApplicantIsPanelOrEmployer', 'Planned — not yet run on chain'],
  ['A7', 'Release a rejected application', 'NotShortlisted', 'Planned — not yet run on chain'],
  ['A8', 'Release before the commit block', 'BeforeCommit', 'Planned — not yet run on chain'],
  ['A9', 'Release after the reveal deadline', 'RevealWindowClosed', 'Planned — not yet run on chain'],
  ['A10', 'Apply with an unregistered key (no PoP)', 'KeyNotUsable', 'Planned — not yet run on chain'],
  ['A11', 'Create a job with a duplicate panel member', 'PanelDuplicate', 'Planned — not yet run on chain'],
  ['A12', 'Create a job with the employer in the panel', 'EmployerInPanel', 'Planned — not yet run on chain'],
  ['A13', 'Create a job with a reused ML-DSA key hash', 'PanelKeyReuse', 'Planned — not yet run on chain'],
  ['A14', 'Commit scores twice for one member', 'AlreadyCommittedScores', 'Planned — not yet run on chain'],
  ['A15', 'Commit a shortlist with fewer than k signers', 'NotEnoughSigners', 'Planned — not yet run on chain'],
  ['A16', 'Commit a shortlist with a non-revealed signer', 'ScoresNotRevealed', 'Planned — not yet run on chain'],
  ['A17', 'Release a wrong K (ack flags it)', 'ackRelease ok=false (off-chain detection)', 'Planned — not yet run on chain'],
  ['A18', 'Withdraw after commit', 'AlreadyCommitted', 'Planned — not yet run on chain'],
  ['A19', 'Apply with an oversized skills envelope', 'BadSize', 'Planned — not yet run on chain'],
  ['A20', 'Apply after the deadline', 'NotOpen', 'Planned — not yet run on chain'],
  ['A21', 'Replay a signed apply (same sig twice)', 'AlreadyApplied', 'Planned — not yet run on chain'],
  ['A22', 'Create a job with an expired signature deadline', 'SigExpired', 'Planned — not yet run on chain'],
];

// The attack-plan table, shared with the per-job lab detail page
// (/lab/:id) so the two pages can never drift apart: one table, one source.
export function LabAttacksTable() {
  return (
    <div className="cr-scrollx">
      <table className="cr-table" data-testid="lab-table">
        <thead><tr><th>Attack</th><th>Attempt</th><th>Expected revert</th><th>Status</th></tr></thead>
        <tbody>
          {ATTACKS.map(([id, a, r, s]) => (
            <tr key={id}><td className="cr-mono">{id}</td><td>{a}</td><td className="cr-mono">{r}</td><td><Tag kind="ILLUSTRATION" /> {s}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Lab() {
  return (
    <div className="cr-page" data-testid="lab-page">
      <h1 className="cr-h1--sm">Attack lab</h1>
      <p className="cr-lead--sm">Attack lab — 22 planned attacks. Each row states the revert the contract must return and its status. No row claims a mined transaction: no attack has been run on chain yet, so every row is planned.</p>
      <Banner kind="info">
        The contract is deployed on the testnet. None of the 22 attacks has been mined yet, so every row below
        is still planned. Each row states the revert the contract must return, and it will show a mined
        transaction only after the lab actually mines it.
      </Banner>
      <LabAttacksTable />
      <p>
        The wrong-K release (A17) is detected off chain only, by the openers’ acks — the chain cannot see
        inside a ciphertext. That limit is stated on the <Link to="/proof/lab-1">proof page</Link>, not hidden.
      </p>
    </div>
  );
}
