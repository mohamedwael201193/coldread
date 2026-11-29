// renew-window: open (or renew) the RELAYER's EVM window scoped to the single
// Coldread contract target. Run by .github/workflows/renew-window.yml every
// 2h and on demand (--force). Fails if /api/health still shows no live window.
// Window: 17280 blocks (~6.9h), 500 txs, allowedTargets [Coldread],
// maxValue = evmWindowCost({gas: gasCap, maxFeePerGas: 1.3*gasPrice})*500 + 1.5M.
// The RELAYER_PQC_SEED lives only in GitHub Actions secrets / the local secret
// file — never in Vercel env, never printed.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { TxClient, directSignerFromPrivateKey, openEvmWindowMsg, fetchEvmWindow, generatePqcKeypair, ensurePqcRegistered } from "@qorechain/sdk";
import { evmWindowCost } from "@qorechain/evm";
import { hexToBytes } from "viem";
import { COMET_RPC, CONTRACT, EVM_RPC, REST_URL, SECRET_DIR, log, sleep } from "./common.mjs";

const GAS_CAP = 2_500_000; // largest per-call cap in api/ops/gas.json
const WINDOW_BLOCKS = 17280;
const WINDOW_TXS = 500;
const RENEW_BELOW_BLOCKS = 8000;
const RENEW_BELOW_TXS = 50;

function loadRelayerSecret() {
  const file = join(SECRET_DIR, "relayer.json");
  if (!existsSync(file)) throw new Error(`relayer secret file missing: ${file} (run setup-relayer.mjs first)`);
  const data = JSON.parse(readFileSync(file, "utf8"));
  if (!data.secpKey || !data.pqcSeed) throw new Error("relayer.json must hold secpKey + pqcSeed");
  return data;
}

async function main() {
  const force = process.argv.includes("--force");
  if (!CONTRACT) throw new Error("COLDREAD_ADDRESS not set");
  const { secpKey, pqcSeed } = loadRelayerSecret();
  const signer = await directSignerFromPrivateKey(hexToBytes(secpKey), "qor");
  const [account] = await signer.getAccounts();
  const relayerQor1 = account.address;
  const pqcKeypair = generatePqcKeypair(hexToBytes(pqcSeed));
  const tx = await TxClient.connect({ rpcEndpoint: COMET_RPC, signer, pqcKeypair, rest: REST_URL });
  await ensurePqcRegistered(tx, { pqcKeypair, rest: REST_URL });

  const current = await fetchEvmWindow({ rest: REST_URL, address: relayerQor1 }).catch(() => null);
  const live = current && current.found && BigInt(current.remainingBlocks ?? "0") > 0n && BigInt(current.remainingTxs ?? "0") > 0n;
  const targetsOk = current?.allowedTargets?.length === 1 && current.allowedTargets[0]?.toLowerCase() === CONTRACT.toLowerCase();
  if (live && targetsOk && !force) {
    const blocks = BigInt(current.remainingBlocks);
    const txs = BigInt(current.remainingTxs);
    if (blocks >= BigInt(RENEW_BELOW_BLOCKS) && txs >= BigInt(RENEW_BELOW_TXS)) {
      log("renew-window", { status: "live-sufficient", remainingBlocks: blocks.toString(), remainingTxs: txs.toString() });
      return;
    }
  }
  log("renew-window", { status: "renewing", force, live: Boolean(live) });
  const gasPrice = 100_000n; // 0.1 uqor/gas floor, in uqor units per gas
  const maxValue = evmWindowCost({ gas: BigInt(GAS_CAP), maxFeePerGas: (gasPrice * 13n) / 10n }) * BigInt(WINDOW_TXS) + 1_500_000n;
  const msg = openEvmWindowMsg({
    sender: relayerQor1,
    blocks: WINDOW_BLOCKS,
    maxTxs: WINDOW_TXS,
    maxValue: maxValue.toString(),
    allowedTargets: [CONTRACT],
  });
  const res = await tx.signAndBroadcast([msg], "auto");
  const hash = res.transactionHash;
  log("renew-window", { status: "opened", txHash: hash });
  await sleep(10_000); // wait 10s after renewal before relaying
  const after = await fetchEvmWindow({ rest: REST_URL, address: relayerQor1 });
  if (!after.found || BigInt(after.remainingBlocks ?? "0") <= 0n) {
    throw new Error("window not live after renewal");
  }
  log("renew-window", { status: "live", remainingBlocks: String(after.remainingBlocks), remainingTxs: String(after.remainingTxs) });
}

main().catch((err) => { console.error(err); process.exit(1); });
