// Create one more on-chain job on the DEPLOYED Coldread contract with long
// deadlines, so reviewers can try a live apply for the whole judging period.
//   node script/create-job.mjs --apply-days 12 --review-days 14
// Testnet only. Uses the lab deployer + the 3 lab panel accounts (already
// funded and PQ-registered by deploy.mjs). Writes the job into
// deployments/diana.json under `jobs`.
import fs from "node:fs";
import { encodeFunctionData, keccak256, toHex } from "viem";
import { mldsa } from "@qorechain/pqc";
import { messagePqSignBytes } from "@qorechain/qoresign";
import { paramsHash, digestCreate } from "../../tools/lib/digests.mjs";
import {
  artifact,
  runtimeMatches,
  readDeployments,
  writeDeployments,
  readAccounts,
  accountFrom,
  bankUqor,
  registerWithPoP,
  fundFrom,
  openWindow,
  windowOf,
  Evm,
  pub,
  EXPL,
} from "./deploy-lib.mjs";

const log = (...a) => console.log(...a);
const CHAIN_ID = 9800n;
const ZERO = "0x0000000000000000000000000000000000000000";


const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? Number(process.argv[i + 1]) : d; };
const APPLY_DAYS = arg("--apply-days", 12);
const REVIEW_DAYS = arg("--review-days", 14);

const dep = readDeployments();
const contractAddress = dep.contract.address;
const accounts = readAccounts();
const deployer = await accountFrom(accounts.deployer);
const evm = new Evm(deployer);
const w = await windowOf(deployer);
if (!w.live || w.remainingTxs < 5n) {
  const o = await openWindow(deployer, { maxTxs: 50, valueUqor: 12_000_000n });
  log("opened EVM window:", o.hash);
}
const panel = [];
for (const rec of accounts.labPanel) panel.push(await accountFrom(rec));

const now = BigInt(Math.floor(Date.now() / 1000));
const meta = new TextEncoder().encode(
  JSON.stringify({
    label: "DEMO",
    purpose: "Coldread demo job for reviewers: a real on-chain job with deadlines through the judging period",
    track: "Encrypted Apps",
    project: "coldread",
  }),
);
const nonce = await pub.readContract({ address: contractAddress, abi: artifact("Coldread").abi, functionName: "employerNonce", args: [deployer.evm] });
const params = {
  employer: deployer.evm,
  panel: panel.map((p) => p.evm),
  panelKemHash: panel.map((p, i) => keccak256(toHex(new TextEncoder().encode(`coldread-kem/lab-panel-${i + 1}`)))),
  employerKemHash: keccak256(toHex(new TextEncoder().encode("coldread-kem/lab-employer"))),
  threshold: 2,
  maxShortlist: 3,
  minApplicants: 6,
  maxApplications: 200,
  applyDeadline: now + BigInt(APPLY_DAYS * 86400),
  scoreCommitWindow: 86400n,
  reviewDeadline: now + BigInt(REVIEW_DAYS * 86400),
  revealWindow: 86400n * 3n,
  metaHash: keccak256(toHex(meta)),
  panelMultisig: ZERO,
  nonce,
  sigDeadline: now + 600n,
};
const pHash = paramsHash(params);
const digest = digestCreate(CHAIN_ID, contractAddress, deployer.evm, nonce, params.sigDeadline, pHash);
const sig = mldsa.sign(deployer.pqc.secretKey, messagePqSignBytes("qorechain-diana", digest));
const art = artifact("Coldread");
const data = encodeFunctionData({ abi: art.abi, functionName: "createJob", args: [params, toHex(meta), toHex(sig)] });
const gp = await pub.getGasPrice();
const est = await pub.estimateGas({ account: evm.address, to: contractAddress, data, gasPrice: gp });
const { hash, receipt } = await evm.send({ to: contractAddress, data, gas: (est * 12n) / 10n });
if (receipt.status !== "success") throw new Error(`create failed: ${hash}`);
const jobId = Number(await pub.readContract({ address: contractAddress, abi: art.abi, functionName: "nextJobId" }));
log("job created: jobId", jobId, "tx", hash, "block", receipt.blockNumber.toString());
dep.jobs ??= [];
dep.jobs.push({
  jobId, label: "DEMO", tx: hash, txUrl: EXPL + hash, blockNumber: String(receipt.blockNumber),
  employer: deployer.evm, panel: panel.map((p) => p.evm),
  applyDeadline: String(params.applyDeadline), reviewDeadline: String(params.reviewDeadline),
});
writeDeployments(dep);
