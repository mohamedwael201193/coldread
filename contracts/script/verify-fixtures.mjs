// Re-verifies every signature in the per-item fixture files with TWO
// independent libraries (@qorechain/pqc mldsa.verify and @qorechain/qoresign
// pqVerify). Any disagreement fails the run.
// Usage: node script/verify-fixtures.mjs
import { readFileSync, readdirSync } from "node:fs";
import { mldsa } from "@qorechain/pqc";
import { pqVerify } from "@qorechain/qoresign";

const read = (p) => JSON.parse(readFileSync(`test/fixtures/${p}`, "utf8"));
const ls = (d) => readdirSync(`test/fixtures/${d}`).filter((f) => f.endsWith(".json")).sort();
const employer = read("actors/employer.json");
const panel = [0, 1, 2, 3, 4].map((i) => read(`actors/panel${i}.json`));
const applicants = Array.from({ length: 12 }, (_, i) => read(`actors/applicant${i + 1}.json`));
const outsider = read("actors/outsider.json");
const rotated = read("actors/rotated.json");
const jobs = [1, 2, 3].map((id) => read(`jobs/job${id}.json`));
const applies = ls("applies").map((f) => read(`applies/${f}`));
const scores = ls("scores").map((f) => read(`scores/${f}`));
const shortlists = Object.fromEntries(ls("shortlists").map((f) => [f.slice(0, -5), read(`shortlists/${f}`)]));
const acks = Object.fromEntries(ls("acks").map((f) => [f.slice(0, -5), read(`acks/${f}`)]));
const forgeries = read("forgeries.json");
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
  if (addr === employer.address) return employer.pk;
  const p = panel.find((x) => x.address === addr);
  if (p) return p.pk;
  const a = applicants.find((x) => x.address === addr);
  if (a) return a.pk;
  if (addr === outsider.address) return outsider.pk;
  throw new Error(`unknown actor ${addr}`);
};

for (const job of jobs) {
  check(`create job ${job.id}`, employer.pk, job.createDigest, job.createSig);
}
for (const a of applies) {
  check(`apply ${a.jobId}:${a.appIdx}`, pkOf(a.applicant), a.applyDigest, a.applySig);
  check(`withdraw ${a.jobId}:${a.appIdx}`, pkOf(a.applicant), a.withdrawDigest, a.withdrawSig);
  check(`release ${a.jobId}:${a.appIdx}`, pkOf(a.applicant), a.releaseDigest, a.releaseSig);
}
for (const s of scores) {
  check(`scoreCommit ${s.jobId}:${s.memberIdx}`, pkOf(s.member), s.commitDigest, s.commitSig);
}
for (const [key, s] of Object.entries(shortlists)) {
  for (let idx = 0; idx < s.sigs.length; idx++) {
    if (!s.sigs[idx]) continue;
    check(`shortlist ${key} signer ${idx}`, panel[idx].pk, s.shortDigest, s.sigs[idx]);
  }
}
for (const [key, a] of Object.entries(acks)) {
  check(`ack ${key}`, pkOf(a.signer), a.ackDigest, a.ackSig);
}
check("forgery applyOutsider", outsider.pk, forgeries.applyOutsider.digest, forgeries.applyOutsider.sig);
check("forgery shortlistOutsider", outsider.pk, forgeries.shortlistOutsider.digest, forgeries.shortlistOutsider.sig);
check("forgery scoreCommitOutsider", outsider.pk, forgeries.scoreCommitOutsider.digest, forgeries.scoreCommitOutsider.sig);
check("forgery shortlistRotated", rotated.pk, forgeries.shortlistRotated.digest, forgeries.shortlistRotated.sig);

console.log(`verify-fixtures: ${checked} signatures checked, ${failed} failed`);
process.exit(failed ? 1 : 0);
