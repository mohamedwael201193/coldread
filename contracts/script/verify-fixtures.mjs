// Re-verifies every signature in test/fixtures/fixtures.json with TWO
// independent libraries (@qorechain/pqc mldsa.verify and @qorechain/qoresign
// pqVerify). Any disagreement fails the run.
// Usage: node script/verify-fixtures.mjs
import { readFileSync } from "node:fs";
import { mldsa } from "@qorechain/pqc";
import { pqVerify } from "@qorechain/qoresign";

const f = JSON.parse(readFileSync("test/fixtures/fixtures.json", "utf8"));
const COSMOS = "qorechain-diana";
const msg = (d) => new TextEncoder().encode(`qorechain-msg-v1|${COSMOS}|0x${d.slice(2)}`);
const hx = (s) => Buffer.from(s.slice(2), "hex");

let checked = 0;
let failed = 0;
function check(label, pkHex, digest, sigHex) {
  checked++;
  const pk = hx(pkHex);
  const sig = hx(sigHex);
  const m = msg(digest);
  const a = mldsa.verify(pk, m, sig);
  const b = pqVerify(pk, m, sig);
  if (!a || !b) {
    failed++;
    console.error(`FAIL ${label}: pqc=${a} qoresign=${b}`);
  }
}

const pkOf = (addr) => {
  if (addr === f.actors.employer.address) return f.actors.employer.pk;
  const p = f.actors.panel.find((x) => x.address === addr);
  if (p) return p.pk;
  const a = f.actors.applicants.find((x) => x.address === addr);
  if (a) return a.pk;
  if (addr === f.actors.outsider.address) return f.actors.outsider.pk;
  throw new Error(`unknown actor ${addr}`);
};

for (const job of Object.values(f.jobs)) {
  check(`create job ${job.id}`, f.actors.employer.pk, job.createDigest, job.createSig);
}
for (const [key, a] of Object.entries(f.applies)) {
  check(`apply ${key}`, pkOf(a.applicant), a.applyDigest, a.applySig);
  check(`withdraw ${key}`, pkOf(a.applicant), a.withdrawDigest, a.withdrawSig);
  check(`release ${key}`, pkOf(a.applicant), a.releaseDigest, a.releaseSig);
}
for (const [key, s] of Object.entries(f.scores)) {
  check(`scoreCommit ${key}`, pkOf(s.member), s.commitDigest, s.commitSig);
}
for (const [key, s] of Object.entries(f.shortlists)) {
  for (const [idx, sig] of Object.entries(s.sigs)) {
    check(`shortlist ${key} signer ${idx}`, f.actors.panel[Number(idx)].pk, s.shortDigest, sig);
  }
}
for (const [key, a] of Object.entries(f.acks)) {
  check(`ack ${key}`, pkOf(a.signer), a.ackDigest, a.ackSig);
}
check("forgery applyOutsider", f.actors.outsider.pk, f.forgeries.applyOutsider.digest, f.forgeries.applyOutsider.sig);
check("forgery shortlistOutsider", f.actors.outsider.pk, f.forgeries.shortlistOutsider.digest, f.forgeries.shortlistOutsider.sig);
check("forgery scoreCommitOutsider", f.actors.outsider.pk, f.forgeries.scoreCommitOutsider.digest, f.forgeries.scoreCommitOutsider.sig);
check("forgery shortlistRotated", f.actors.rotatedPanel1Pk, f.forgeries.shortlistRotated.digest, f.forgeries.shortlistRotated.sig);

console.log(`verify-fixtures: ${checked} signatures checked, ${failed} failed`);
process.exit(failed ? 1 : 0);
