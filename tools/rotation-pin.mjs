// Key rotation meets Coldread's pinned panel keys (QoreChain Diana TESTNET, EVM 9800, the live Coldread contract,
// builder-run test accounts).
//   COLDREAD_ADDRESS=0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133 QORE_ENV_FILE=<.env with the main test wallet seed> \
//   QORE_SECRET_FILE=<new json for this run's test keys> node tools/rotation-pin.mjs
// Question: QoreChain lets an account replace its ML-DSA-87 key (MsgRotatePQCKey, signed by the old AND the new key),
// so whoever holds a panel member's key can do it, including someone who stole it. Can that person then act for the
// panel member on a job that already exists? It must not: createJob pins keccak256 of every panel key, and each panel
// signature is checked against both the chain's registry (pqcKeyStatus, 0x0A02) and that pin.
// Steps (each a Diana transaction):
//   N1 main test wallet funds the employer and three panel members (one hybrid tx)
//   N2-N5 each registers its ML-DSA-87 key with proof of possession
//   N6 the employer opens its own EVM window, hybrid-signed, scoped to the Coldread contract only
//   E1 the employer creates a job (panel of 3, threshold 2, no applications); the contract pins all four keys
//   N7 panel member 1 rotates its key A -> B (MsgRotatePQCKey; both keys sign; the tx is hybrid-signed with A)
//   (wait for the apply deadline: the job is now in Review)
//   E2 control: panel member 2 commits its scores with its own key: accepted
//   E3 panel member 1 commits, signed with the NEW key B: reverts BadSignature, though pqcVerify accepts the signature
//   E4 panel member 1 commits, signed with the RETIRED key A: reverts BadSignature, though pqcVerify accepts it
//   N8 the employer closes its window
// Every EVM step is predicted with eth_call first; the run stops if the chain answers differently.
// Test keys go only to QORE_SECRET_FILE (mode 600). Public result: evidence/rotation-pin.json.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { mldsa } from "@qorechain/pqc";
import {
  EthNativeSigner, getNetwork, deriveUnifiedAccount, unifiedAccountFromSeed, bank, buildRegisterPqcKeyMsg,
  signProofOfPossession, openEvmWindowMsg, closeEvmWindowMsg, rotatePqcKeyMsg, rotationSignBytes,
} from "@qorechain/sdk";
import { evmWindowCost } from "@qorechain/evm";
import { StargateClient } from "@cosmjs/stargate";
import {
  createPublicClient, createWalletClient, http, defineChain, encodeFunctionData, decodeErrorResult, keccak256, toHex,
  parseAbi, getAddress,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { COLDREAD_ABI } from "./lib/abi.mjs";

const net = getNetwork("testnet");
if (net.chainId !== "qorechain-diana") throw new Error("testnet only");
const REST = net.endpoints.rest;
const EXPL = "https://explore.qore.network/tx/";
const CONTRACT = getAddress(process.env.COLDREAD_ADDRESS ?? "");
const SECRET = process.env.QORE_SECRET_FILE;
const ENV_FILE = process.env.QORE_ENV_FILE;
if (!SECRET || !ENV_FILE) throw new Error("set QORE_SECRET_FILE and QORE_ENV_FILE");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "..", "evidence", "rotation-pin.json");
const chain = defineChain({ id: 9800, name: "diana", nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 }, rpcUrls: { default: { http: ["https://evm-testnet.qore.host"] } } });
const pub = createPublicClient({ chain, transport: http() });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const u8 = (h) => Uint8Array.from(Buffer.from(String(h).replace(/^0x/, ""), "hex"));
const hx = (u) => toHex(u);
const read = (functionName, args = []) => pub.readContract({ address: CONTRACT, abi: COLDREAD_ABI, functionName, args });
const chainTs = async () => BigInt((await pub.getBlock()).timestamp);
const pqMessage = (digest) => new TextEncoder().encode(`qorechain-msg-v1|qorechain-diana|${digest.toLowerCase()}`);
const KS = parseAbi(["function pqcKeyStatus(address) view returns (bool,uint8,bytes,bool)"]);
const PV = parseAbi(["function pqcVerify(bytes,bytes,bytes) view returns (bool)"]);
const keyStatus = async (evm) => {
  const [registered, , pk, proven] = await pub.readContract({ address: "0x0000000000000000000000000000000000000a02", abi: KS, functionName: "pqcKeyStatus", args: [evm] });
  return { registered, proven, keyHash: registered ? keccak256(pk) : null };
};
const pqcVerify = (pk, sig, msg) => pub.readContract({ address: "0x0000000000000000000000000000000000000a01", abi: PV, functionName: "pqcVerify", args: [hx(pk), sig, hx(msg)] });

// ---- keys (resumable) ----
const sec = fs.existsSync(SECRET) ? JSON.parse(fs.readFileSync(SECRET, "utf8")) : {};
const r32 = () => crypto.randomBytes(32).toString("hex");
sec.employer ??= { secp: r32(), pq: r32() };
sec.m1 ??= { secp: r32(), pqA: r32(), pqB: r32() };
sec.m2 ??= { secp: r32(), pq: r32() };
sec.m3 ??= { secp: r32(), pq: r32() };
fs.mkdirSync(path.dirname(SECRET), { recursive: true });
fs.writeFileSync(SECRET, JSON.stringify(sec, null, 1), { mode: 0o600 }); fs.chmodSync(SECRET, 0o600);
const acct = (secp, pq) => unifiedAccountFromSeed(u8(secp), { pqcSecret: u8(pq) });
const E = await acct(sec.employer.secp, sec.employer.pq);
const M1A = await acct(sec.m1.secp, sec.m1.pqA), M1B = await acct(sec.m1.secp, sec.m1.pqB);
const M2 = await acct(sec.m2.secp, sec.m2.pq), M3 = await acct(sec.m3.secp, sec.m3.pq);
const seed = fs.readFileSync(ENV_FILE, "utf8").match(/^\s*seed\s*=\s*["']?([^"'\r\n]+?)["']?\s*$/mi)[1].trim().split(/\s+/).join(" ");
const main = await deriveUnifiedAccount(seed, 0);

// ---- evidence ----
const ev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {
  what: "Key rotation meets Coldread's pinned panel keys. After a panel member rotates its ML-DSA-87 key on x/pqc (MsgRotatePQCKey), neither the new key nor the retired one can sign for that member on a job created before the rotation.",
  builderRun: "Fresh test accounts created and funded for this run by the builder (main test wallet qor1326uun7dghxxnlhrr6nwne3z9s0p3w7a6frcus). The job takes no applications; its KEM key hashes are placeholders because no envelope is ever sealed to them. Diana testnet; QOR has no value.",
  script: "tools/rotation-pin.mjs", contract: CONTRACT, employer: E.evm, panel: [M1A.evm, M2.evm, M3.evm],
  m1KeyHashA: keccak256(hx(M1A.pqc.publicKey)), m1KeyHashB: keccak256(hx(M1B.pqc.publicKey)), startedAt: new Date().toISOString(), steps: [],
};
const save = () => fs.writeFileSync(OUT, JSON.stringify(ev, (k, v) => (typeof v === "bigint" ? v.toString() : v), 2) + "\n");
save();
const done = (id) => ev.steps.some((s) => s.id === id);

async function cosmosTx(acc, mode, messages, gas = "800000", fee = "100000") {
  const r = await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${acc.cosmos}`);
  const j = r.ok ? await r.json() : {};
  const a = j.account?.base_account ?? j.account ?? {};
  const signer = new EthNativeSigner(acc, { signMode: mode, rest: REST });
  const c = await StargateClient.connect(net.endpoints.rpc);
  try {
    return await signer.signAndBroadcast(c, { chainId: net.chainId, accountNumber: BigInt(a.account_number ?? 0), sequence: BigInt(a.sequence ?? 0), fee: { amount: [{ denom: "uqor", amount: fee }], gas }, messages });
  } finally { c.disconnect(); }
}
async function nativeRow(id, step, hash, extra = {}) {
  await sleep(2500);
  const j = await (await fetch(`${REST}/cosmos/tx/v1beta1/txs/${hash}`)).json().catch(() => ({}));
  const tr = j.tx_response ?? {};
  const hy = (tr.events ?? []).find((e) => e.type === "pqc_hybrid_verify");
  ev.steps.push({ id, step, lane: "native", hash, url: EXPL + hash, rest: `${REST}/cosmos/tx/v1beta1/txs/${hash}`, height: tr.height, code: tr.code, pqcHybridVerify: hy ? (hy.attributes ?? []).map((x) => `${x.key}=${x.value}`).join(" ") : null, ...extra });
  save(); console.log("NATIVE", id, hash, "code", tr.code);
  if (tr.code !== 0) throw new Error(`${id} failed with code ${tr.code}: ${tr.raw_log}`);
}
const decode = (e) => {
  const d = e?.walk?.((q) => typeof q?.data === "string")?.data ?? e?.data;
  try { return decodeErrorResult({ abi: COLDREAD_ABI, data: d }).errorName; } catch { return `undecoded ${String(e?.shortMessage ?? d).slice(0, 80)}`; }
};
const wallet = createWalletClient({ account: privateKeyToAccount(E.privateKey), chain, transport: http() });
async function evmStep(id, step, data, expect) {
  let predicted = "success";
  try { await pub.call({ account: E.evm, to: CONTRACT, data }); } catch (e) { predicted = decode(e); }
  if (predicted !== expect) throw new Error(`${id}: eth_call says ${predicted}, expected ${expect}; nothing sent`);
  const gas = expect === "success" ? ((await pub.estimateGas({ account: E.evm, to: CONTRACT, data })) * 13n) / 10n : 500_000n; // a reverting call cannot be estimated
  const gasPrice = ((await pub.getGasPrice()) * 13n) / 10n;
  const hash = await wallet.sendTransaction({ to: CONTRACT, data, gas, type: "legacy", gasPrice });
  const rc = await pub.waitForTransactionReceipt({ hash, timeout: 90_000 });
  let onChain = rc.status === "success" ? "success" : "reverted";
  if (onChain === "reverted") { try { await pub.call({ account: E.evm, to: CONTRACT, data, blockNumber: rc.blockNumber - 1n }); } catch (e) { onChain = decode(e); } }
  ev.steps.push({ id, step, lane: "evm", hash, url: EXPL + hash, block: String(rc.blockNumber), status: rc.status, predicted, onChain, gasUsed: String(rc.gasUsed) });
  save(); console.log("EVM", id, hash, rc.status, onChain);
  if (onChain !== expect) throw new Error(`${id}: chain answered ${onChain}, expected ${expect}`);
}
const send = (to, u) => bank.send({ fromAddress: main.cosmos, toAddress: to, amount: [{ denom: "uqor", amount: String(u) }] });

if (!done("N1")) {
  const r = await cosmosTx(main, "hybrid", [send(E.cosmos, 1_000_000), send(M1A.cosmos, 100_000), send(M2.cosmos, 100_000), send(M3.cosmos, 100_000)], "900000", "120000");
  await nativeRow("N1", "main test wallet funds the employer (1 QOR) and three panel members (0.1 QOR each); one hybrid tx", r.transactionHash);
}
for (const [id, who, a] of [["N2", "employer", E], ["N3", "panel member 1 (key A)", M1A], ["N4", "panel member 2", M2], ["N5", "panel member 3", M3]]) {
  if (done(id)) continue;
  if ((await keyStatus(a.evm)).registered) { ev.steps.push({ id, step: `${who}: already registered` }); save(); continue; }
  const pop = signProofOfPossession({ chainId: net.chainId, account: a.cosmos, keypair: a.pqc });
  const msg = buildRegisterPqcKeyMsg(a.cosmos, { pqcKeypair: a.pqc, ecdsaPubkey: u8(a.publicKey), proofOfPossession: pop });
  const r = await cosmosTx(a, "classical", [msg], "400000", "60000");
  await nativeRow(id, `${who} registers its ML-DSA-87 key with proof of possession (classical-signed, as the chain requires for the first key)`, r.transactionHash);
}
if (!done("N6")) {
  const gp = ((await pub.getGasPrice()) * 13n) / 10n;
  const maxValue = evmWindowCost({ gas: 2_000_000n, maxFeePerGas: gp }) * 4n + 100_000n;
  const r = await cosmosTx(E, "hybrid", [openEvmWindowMsg({ sender: E.cosmos, blocks: 2500, maxTxs: 4, maxValue, allowedTargets: [CONTRACT] })]);
  await nativeRow("N6", "employer opens its own EVM window, hybrid-signed, scoped to the Coldread contract only (4 txs, 2,500 blocks)", r.transactionHash, { maxValueUqor: String(maxValue) });
}
if (!done("E1")) {
  const now = await chainTs();
  const meta = new TextEncoder().encode(JSON.stringify({ title: "Key rotation test (builder-run, no applications)", v: 1 }));
  const kem = (s) => keccak256(toHex(`coldread/rotation-test/placeholder-kem/${s}/${sec.employer.secp.slice(0, 8)}`));
  const applyDeadline = now + 150n;
  const p = { employer: E.evm, panel: [M1A.evm, M2.evm, M3.evm], panelKemHash: [kem(1), kem(2), kem(3)], employerKemHash: kem(0), threshold: 2, maxShortlist: 1, minApplicants: 2, maxApplications: 10, applyDeadline, scoreCommitWindow: 3600n, reviewDeadline: applyDeadline + 3600n + 600n, revealWindow: 600n, metaHash: keccak256(hx(meta)), panelMultisig: "0x0000000000000000000000000000000000000000", nonce: await read("employerNonce", [E.evm]), sigDeadline: now + 1800n };
  const ph = await read("paramsHashOf", [p]);
  const d = await read("digestCreate", [E.evm, p.nonce, p.sigDeadline, ph]);
  const sig = hx(mldsa.sign(E.pqc.secretKey, pqMessage(d)));
  const before = await read("nextJobId");
  await evmStep("E1", "employer creates a job: panel of 3, threshold 2, no applications; the contract pins all four ML-DSA-87 key hashes", encodeFunctionData({ abi: COLDREAD_ABI, functionName: "createJob", args: [p, hx(meta), sig] }), "success");
  ev.jobId = String(before + 1n); ev.applyDeadline = new Date(Number(applyDeadline) * 1000).toISOString(); save();
  const po = await read("panelOf", [BigInt(ev.jobId)]);
  ev.pinnedPanelKeyHashes = po[1];
  save();
  if (po[1][0] !== ev.m1KeyHashA) throw new Error("member 1 pin is not key A");
}
const jobId = BigInt(ev.jobId);
if (!done("N7") && !done("N1b")) {
  const r = await cosmosTx(main, "hybrid", [send(M1A.cosmos, 200_000)], "300000", "60000");
  await nativeRow("N1b", "main test wallet tops up panel member 1 (0.2 QOR) for the rotation fee", r.transactionHash);
}
if (!done("N7")) {
  const txt = new TextEncoder().encode(rotationSignBytes(net.chainId, 1, M1A.cosmos, M1A.pqc.publicKey, M1B.pqc.publicKey));
  const msg = rotatePqcKeyMsg({ sender: M1A.cosmos, oldPublicKey: M1A.pqc.publicKey, newPublicKey: M1B.pqc.publicKey, oldSignature: mldsa.sign(M1A.pqc.secretKey, txt), newSignature: mldsa.sign(M1B.pqc.secretKey, txt) });
  const r = await cosmosTx(M1A, "hybrid", [msg], "900000", "120000");
  await nativeRow("N7", "panel member 1 rotates its x/pqc key A -> B (MsgRotatePQCKey: both keys sign; the tx is hybrid-signed with A)", r.transactionHash);
}
{
  const ks = await keyStatus(M1A.evm);
  ev.m1RegistryAfterRotation = { keyHash: ks.keyHash, isB: ks.keyHash === ev.m1KeyHashB, possessionProven: ks.proven };
  ev.m1PinAfterRotation = (await read("panelOf", [jobId]))[1][0];
  save();
  if (!ev.m1RegistryAfterRotation.isB) throw new Error("registry did not move to B");
}
while (Number(await read("stateOf", [jobId])) !== 2) { console.log("waiting for Review…"); await sleep(10_000); } // 2 = Review
const commit = async (idx, member, key, label) => {
  const commitHash = keccak256(toHex(`coldread/rotation-test/scores/${idx}/${label}/${r32()}`));
  const dl = (await chainTs()) + 1800n;
  const d = await read("digestScoreCommit", [jobId, idx, member, commitHash, dl]);
  const msg = pqMessage(d);
  const sig = hx(mldsa.sign(key.secretKey, msg));
  return { data: encodeFunctionData({ abi: COLDREAD_ABI, functionName: "commitScores", args: [jobId, idx, commitHash, dl, sig] }), sig, msg };
};
if (!done("E2")) await evmStep("E2", "control: panel member 2 commits its scores with its own key", (await commit(1, M2.evm, M2.pqc, "control")).data, "success");
for (const [id, label, key] of [["E3", "panel member 1 commits, signed with the NEW key B (the key the chain now holds for that account)", M1B.pqc], ["E4", "panel member 1 commits, signed with the RETIRED key A (the key the job pinned)", M1A.pqc]]) {
  if (done(id)) continue;
  const c = await commit(0, M1A.evm, key, id);
  if (!(await pqcVerify(key.publicKey, c.sig, c.msg))) throw new Error(`${id}: signature itself invalid; the test would prove nothing`);
  await evmStep(id, label, c.data, "BadSignature");
  ev.steps[ev.steps.length - 1].signatureValidPerPqcVerify = true; save();
}
{ const [commits, docs] = await read("scoreStatus", [jobId]); ev.scoreStatus = { commits: [...commits], docs: [...docs], note: "slot 0 = panel member 1 (refused twice, still empty), slot 1 = member 2 (control, committed)" }; save(); }
if (!done("N8")) {
  const r = await cosmosTx(E, "hybrid", [closeEvmWindowMsg(E.cosmos)], "400000", "60000");
  await nativeRow("N8", "employer closes its window (hybrid-signed)", r.transactionHash);
}
ev.finishedAt = new Date().toISOString(); save();
console.log(JSON.stringify({ jobId: ev.jobId, scoreStatus: ev.scoreStatus }));
