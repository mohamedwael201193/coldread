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
  REST,
  EXPL,
} from "./deploy-lib.mjs";

// Create a job whose panel and employer ML-KEM keys are REAL, team-held testnet keys.
//   COLDREAD_TEAM_DIR=<0600 dir with employer.json, panel1..3.json, pass>
//   node script/create-team-job.mjs --label "TEAM TEST" --apply-minutes 30 --max-shortlist 1 --min-applicants 2
// The KEM hashes pinned on chain are sha256 of the ML-KEM-1024 public keys READ BACK FROM THE CHAIN
// (registered with tools/reviewer-kit.mjs), and the job meta carries the sha256 of each signed recipient
// card (app/public/cards/<cosmos>.json). Testnet only. Secrets are read in-process and never printed.
import { readFileSync } from "node:fs";
import { createDecipheriv, createHash, scryptSync } from "node:crypto";
import { deriveUnifiedAccount } from "@qorechain/sdk";
import { fetchMlkemPublicKey } from "@qorechain/qoreseal/network";

const sarg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const LABEL = sarg("--label", "TEAM TEST");
const APPLY_MIN = Number(sarg("--apply-minutes", "30"));
const SCORE_WIN = Number(sarg("--commit-window-seconds", "900"));
const REVIEW_MIN = Number(sarg("--review-minutes", "90"));
const REVEAL_WIN = Number(sarg("--reveal-window-seconds", "900"));
const MAX_SHORT = Number(sarg("--max-shortlist", "1"));
const MIN_APP = Number(sarg("--min-applicants", "2"));
const TEAM_DIR = process.env.COLDREAD_TEAM_DIR;
if (!TEAM_DIR) throw new Error("COLDREAD_TEAM_DIR not set");
const PASS = readFileSync(`${TEAM_DIR}/pass`, "utf8").trim();

function open(file) {
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const key = scryptSync(PASS, Buffer.from(raw.salt, "hex"), 32);
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(raw.iv, "hex"));
  d.setAuthTag(Buffer.from(raw.tag, "hex"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(raw.data, "hex")), d.final()]).toString("utf8"));
}
async function member(role) {
  const s = open(`${TEAM_DIR}/${role}.json`);
  const acc = await deriveUnifiedAccount(s.mnemonic, 0);
  const kem = await fetchMlkemPublicKey({ rest: REST, address: acc.cosmos });
  const cardBytes = readFileSync(new URL(`../../app/public/cards/${acc.cosmos}.json`, import.meta.url));
  return { role, acc, kemHash: "0x" + createHash("sha256").update(kem).digest("hex"),
    card: { address: acc.cosmos, evm: acc.evm, sha256: createHash("sha256").update(cardBytes).digest("hex") } };
}

const log = (...a) => console.log(...a);
const CHAIN_ID = 9800n;
const ZERO = "0x0000000000000000000000000000000000000000";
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
const employer = await member("employer");
const panel = [await member("panel1"), await member("panel2"), await member("panel3")];
const now = BigInt(Math.floor(Date.now() / 1000));
const meta = new TextEncoder().encode(JSON.stringify({
  label: LABEL,
  purpose: "Job with real, team-held ML-KEM keys. Every transaction on it is a labelled team test, not an outside participant.",
  track: "Encrypted Apps", project: "coldread", sealMode: "hybrid", consentVersion: "1",
  cards: panel.map((p) => p.card), employerCard: employer.card,
}));
const nonce = await pub.readContract({ address: contractAddress, abi: artifact("Coldread").abi, functionName: "employerNonce", args: [employer.acc.evm] });
const params = {
  employer: employer.acc.evm,
  panel: panel.map((p) => p.acc.evm),
  panelKemHash: panel.map((p) => p.kemHash),
  employerKemHash: employer.kemHash,
  threshold: 2,
  maxShortlist: MAX_SHORT,
  minApplicants: MIN_APP,
  maxApplications: 200,
  applyDeadline: now + BigInt(APPLY_MIN * 60),
  scoreCommitWindow: BigInt(SCORE_WIN),
  reviewDeadline: now + BigInt(REVIEW_MIN * 60),
  revealWindow: BigInt(REVEAL_WIN),
  metaHash: keccak256(toHex(meta)),
  panelMultisig: ZERO,
  nonce,
  sigDeadline: now + 600n,
};
const pHash = paramsHash(params);
const digest = digestCreate(CHAIN_ID, contractAddress, employer.acc.evm, nonce, params.sigDeadline, pHash);
const sig = mldsa.sign(employer.acc.pqc.secretKey, messagePqSignBytes("qorechain-diana", digest));
const art = artifact("Coldread");
const data = encodeFunctionData({ abi: art.abi, functionName: "createJob", args: [params, toHex(meta), toHex(sig)] });
if (process.argv.includes("--dry")) { log("dry run ok", { panel: params.panel, kemHashes: params.panelKemHash, employerKemHash: params.employerKemHash, metaBytes: meta.length }); process.exit(0); }
const gp = await pub.getGasPrice();
const est = await pub.estimateGas({ account: evm.address, to: contractAddress, data, gasPrice: gp });
const { hash, receipt } = await evm.send({ to: contractAddress, data, gas: (est * 12n) / 10n });
if (receipt.status !== "success") throw new Error(`create failed: ${hash}`);
const jobId = Number(await pub.readContract({ address: contractAddress, abi: art.abi, functionName: "nextJobId" }));
log("job created: jobId", jobId, "tx", hash, "block", receipt.blockNumber.toString());
dep.jobs ??= [];
dep.jobs.push({ jobId, label: LABEL, tx: hash, txUrl: EXPL + hash, blockNumber: String(receipt.blockNumber),
  employer: employer.acc.evm, panel: panel.map((p) => p.acc.evm),
  applyDeadline: String(params.applyDeadline), reviewDeadline: String(params.reviewDeadline) });
writeDeployments(dep);
