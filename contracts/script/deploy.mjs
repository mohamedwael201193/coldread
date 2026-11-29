// Deploy Coldread to QoreChain Diana TESTNET ONLY, then create one LAB job.
//   node script/deploy.mjs            deploy (needs a funded deployer) + LAB job
//   node script/deploy.mjs --check    dry run: build facts + on-chain runtime
//                                     comparison (MATCH/MISMATCH/NOT DEPLOYED YET),
//                                     no transaction is sent
// Funding: the deployer needs test QOR (no value). One owner action:
// sign in at https://dashboard.qorechain.io/faucet, paste the deployer
// cosmos address (from `node script/setup-deployer.mjs`), Request Tokens
// (100 QOR per claim). Without funding this script stops at the balance
// check with FUNDING_REQUIRED and sends nothing. Never mainnet.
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
const MIN_DEPLOY_UQOR = 2_000_000n; // 2 QOR: deploy + window + LAB job + panel registrations
const ZERO = "0x0000000000000000000000000000000000000000";

function fundingInstructions(cosmos) {
  log("FUNDING_REQUIRED — the deployer holds no test QOR.");
  log("  Deployer cosmos address:", cosmos);
  log("  1. Sign in at https://dashboard.qorechain.io/faucet");
  log("  2. Paste the address above, select Request Tokens (100 QOR per claim).");
  log("  3. Re-run: node script/deploy.mjs");
  log("  Testnet QOR has no value. One claim covers the deploy + the LAB job");
  log("  + the 15 lab accounts' PQ-key registrations.");
}

async function check() {
  const art = artifact("Coldread");
  const runtimeBytes = (art.deployedBytecode.length - 2) / 2;
  const codeHash = keccak256(art.deployedBytecode);
  log("Coldread build:");
  log("  runtime bytes:  ", runtimeBytes, "(limit 24576)", runtimeBytes < 24576 ? "OK" : "OVER LIMIT");
  log("  runtime keccak:", codeHash);
  log("  bytecode bytes:", (art.bytecode.length - 2) / 2);
  const dep = readDeployments();
  const rec = dep.contract;
  if (!rec?.address) {
    log("deployment: NOT DEPLOYED YET (no address in contracts/deployments/diana.json)");
    log("  next: fund the deployer, then run: node script/deploy.mjs");
    return;
  }
  log("deployment record:", rec.address, "tx", rec.deployTx, "block", rec.blockNumber);
  const ok = await runtimeMatches(rec.address, art);
  log("on-chain runtime vs local build:", ok ? "MATCH" : "MISMATCH");
  if (!ok) process.exitCode = 1;
  const onchainHash = keccak256(await pub.getCode({ address: rec.address }));
  log("on-chain runtime keccak:", onchainHash, onchainHash === rec.runtimeCodeKeccak ? "(matches record)" : "(DIFFERS from record)");
  if (dep.labJob) log("LAB job:", JSON.stringify(dep.labJob));
}

async function deploy() {
  const accounts = readAccounts();
  if (!accounts?.deployer) {
    log("no deployer in the secrets file — run first: node script/setup-deployer.mjs");
    process.exit(1);
  }
  const deployer = await accountFrom(accounts.deployer);
  const evm = new Evm(deployer);
  log("deployer EVM:   ", deployer.evm);
  log("deployer cosmos:", deployer.cosmos);

  const bal = await bankUqor(deployer.cosmos);
  log("deployer balance:", bal.toString(), "uqor");
  if (bal < MIN_DEPLOY_UQOR) {
    fundingInstructions(deployer.cosmos);
    process.exit(1);
  }

  const reg = await registerWithPoP(deployer);
  log("deployer PQ key:", reg.skipped ? "already registered" : `registered ${reg.hash}`);

  const w = await windowOf(deployer);
  log("EVM window:", JSON.stringify(w, (k, v) => (typeof v === "bigint" ? v.toString() : v)));
  if (!w.live || w.remainingTxs < 20n) {
    const o = await openWindow(deployer, { maxTxs: 200, valueUqor: 12_000_000n });
    log("opened EVM window:", o.hash, "maxValue", o.maxValue.toString());
  }

  const art = artifact("Coldread");
  const gp = await pub.getGasPrice();
  const est = await pub.estimateGas({ account: evm.address, data: art.bytecode, gasPrice: gp });
  const gas = (est * 12n) / 10n;
  log("deploy gas estimate:", est.toString(), "-> limit", gas.toString());
  const { hash, receipt } = await evm.deploy({ bytecode: art.bytecode, args: "0x", gas });
  if (receipt.status !== "success") throw new Error(`deploy failed: ${hash}`);
  const address = receipt.contractAddress;
  log("deployed Coldread at", address, "tx", hash, "block", receipt.blockNumber.toString());
  const ok = await runtimeMatches(address, art);
  log("runtime matches local build:", ok);
  if (!ok) throw new Error("on-chain runtime differs from the build artifact");

  const dep = readDeployments();
  dep.network ??= {
    name: "qorechain-diana",
    evmChainId: 9800,
    cosmosChainId: "qorechain-diana",
    explorer: "https://explore.qore.network",
  };
  dep.deployer ??= { address: deployer.evm, cosmos: deployer.cosmos };
  if (dep.contract?.address) {
    dep.superseded ??= [];
    dep.superseded.push(dep.contract);
  }
  dep.contract = {
    address,
    deployTx: hash,
    deployTxUrl: EXPL + hash,
    blockNumber: String(receipt.blockNumber),
    gasUsedReceipt: String(receipt.gasUsed),
    constructorArgsAbiEncoded: "0x",
    constructorArgs: [],
    runtimeCodeBytes: (art.deployedBytecode.length - 2) / 2,
    runtimeCodeKeccak: keccak256(await pub.getCode({ address })),
    runtimeMatchesBuildArtifact: ok,
    compiler: { solc: "0.8.28", optimizerRuns: 200, viaIr: true, bytecodeHash: "none", cborMetadata: false },
  };
  writeDeployments(dep);
  log("deployments/diana.json written");

  await createLabJob(dep, address, deployer, evm, accounts);
  writeDeployments(dep);

  log("");
  log("DONE. Set these for the app/api (Vercel env) and the tools:");
  log("  COLDREAD_ADDRESS=" + address);
  log("  COLDREAD_DEPLOY_BLOCK=" + dep.contract.blockNumber);
  log("  Verify: node script/deploy.mjs --check   (must print MATCH)");
}

async function createLabJob(dep, contractAddress, deployer, evm, accounts) {
  // Panel: 3 fresh LAB accounts. Each needs uQOR for its PQ-key registration
  // (its first native tx) and must be registered before createJob, because
  // the contract checks every panel member's key.
  const panel = [];
  for (const rec of accounts.labPanel) {
    const acc = await accountFrom(rec);
    const fundTx = await fundFrom(deployer, acc.cosmos, 500_000n);
    log(`funded ${rec.role} 0.5 QOR:`, fundTx);
    const reg = await registerWithPoP(acc);
    log(`${rec.role} PQ key:`, reg.skipped ? "already registered" : `registered ${reg.hash}`);
    panel.push(acc);
  }

  const now = BigInt(Math.floor(Date.now() / 1000));
  const meta = new TextEncoder().encode(
    JSON.stringify({
      label: "LAB",
      purpose: "Coldread LAB job — deploy smoke test, not a real hiring round",
      track: "Encrypted Apps",
      project: "coldread",
    }),
  );
  const nonce = await pub.readContract({
    address: contractAddress,
    abi: artifact("Coldread").abi,
    functionName: "employerNonce",
    args: [deployer.evm],
  });
  const params = {
    employer: deployer.evm,
    panel: panel.map((p) => p.evm),
    panelKemHash: panel.map((p, i) => keccak256(toHex(new TextEncoder().encode(`coldread-kem/lab-panel-${i + 1}`)))),
    employerKemHash: keccak256(toHex(new TextEncoder().encode("coldread-kem/lab-employer"))),
    threshold: 2,
    maxShortlist: 3,
    minApplicants: 6,
    maxApplications: 200,
    applyDeadline: now + 3600n,
    scoreCommitWindow: 3600n,
    reviewDeadline: now + 10800n,
    revealWindow: 3600n,
    metaHash: keccak256(toHex(meta)),
    panelMultisig: ZERO,
    nonce,
    sigDeadline: now + 600n,
  };
  const pHash = paramsHash(params);
  const digest = digestCreate(CHAIN_ID, contractAddress, deployer.evm, nonce, params.sigDeadline, pHash);
  const msg = messagePqSignBytes("qorechain-diana", digest);
  const sig = mldsa.sign(deployer.pqc.secretKey, msg);
  log("LAB job create digest:", digest);

  const art = artifact("Coldread");
  const data = encodeFunctionData({
    abi: art.abi,
    functionName: "createJob",
    args: [params, toHex(meta), toHex(sig)],
  });
  const gp = await pub.getGasPrice();
  const est = await pub.estimateGas({ account: evm.address, to: contractAddress, data, gasPrice: gp });
  const { hash, receipt } = await evm.send({ to: contractAddress, data, gas: (est * 12n) / 10n });
  if (receipt.status !== "success") throw new Error(`LAB job create failed: ${hash}`);
  log("LAB job created: jobId 1, tx", hash, "block", receipt.blockNumber.toString());
  dep.labJob = {
    jobId: 1,
    label: "LAB",
    tx: hash,
    txUrl: EXPL + hash,
    blockNumber: String(receipt.blockNumber),
    employer: deployer.evm,
    panel: panel.map((p) => p.evm),
    applyDeadline: String(params.applyDeadline),
    reviewDeadline: String(params.reviewDeadline),
  };
}

if (process.argv.includes("--check")) await check();
else await deploy();
