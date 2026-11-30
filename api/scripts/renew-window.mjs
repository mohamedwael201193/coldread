// renew-window: open (or renew) the RELAYER's EVM window scoped to the single
// Coldread contract target. Run by .github/workflows/renew-window.yml every
// 2h and on demand (--force). Fails if /api/health still shows no live window.
// Window: 17280 blocks (~6.9h), allowedTargets [Coldread],
// maxValue = evmWindowCost({gas: gasCap, maxFeePerGas: 1.3 * live eth_gasPrice}) * WINDOW_APPLIES + headroom.
// The value budget, not the tx count, is the real limit: size WINDOW_APPLIES to what the demo needs.
// The RELAYER_PQC_SEED lives only in GitHub Actions secrets / the local secret
// file — never in Vercel env, never printed.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, getNetwork, openEvmWindowMsg, unifiedAccountFromSeed } from "@qorechain/sdk";
import { evmWindowCost, evmWindowStatus } from "@qorechain/evm";
import { hexToBytes } from "viem";
import { COMET_RPC, CONTRACT, EVM_RPC, REST_URL, SECRET_DIR, log, sleep } from "./common.mjs";

const GAS_CAP = 2_500_000; // largest per-call cap in api/ops/gas.json
const WINDOW_BLOCKS = 17280;
const WINDOW_TXS = 50;
const WINDOW_APPLIES = 10; // applies the value budget covers at the gas cap
const HEADROOM_UQOR = 500_000n;
const RENEW_BELOW_BLOCKS = 8000;
const RENEW_BELOW_TXS = 10;

function loadRelayerSecret() {
  const file = join(SECRET_DIR, "relayer.json");
  if (!existsSync(file)) throw new Error(`relayer secret file missing: ${file} (run setup-relayer.mjs first)`);
  const data = JSON.parse(readFileSync(file, "utf8"));
  if (!data.secpKey || !data.pqcSeed) throw new Error("relayer.json must hold secpKey + pqcSeed");
  return data;
}

// The relayer signs EVM transactions with viem, so the account that holds the
// balance and the window is the UNIFIED account of the same key
// (unifiedAccountFromSeed), not the plain hash160 address of directSigner.
async function hybridTx(acc, messages) {
  const net = getNetwork("testnet");
  const r = await fetch(`${REST_URL}/cosmos/auth/v1beta1/accounts/${acc.cosmos}`);
  const j = r.ok ? await r.json() : {};
  const a = j.account?.base_account ?? j.account ?? {};
  const signer = new EthNativeSigner(acc, { signMode: "hybrid", rest: REST_URL });
  const client = await StargateClient.connect(COMET_RPC);
  try {
    return await signer.signAndBroadcast(client, {
      chainId: net.chainId,
      accountNumber: BigInt(a.account_number ?? 0),
      sequence: BigInt(a.sequence ?? 0),
      fee: { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" },
      messages,
    });
  } finally {
    client.disconnect();
  }
}

async function main() {
  const force = process.argv.includes("--force");
  if (!CONTRACT) throw new Error("COLDREAD_ADDRESS not set");
  const { secpKey, pqcSeed } = loadRelayerSecret();
  const acct = await unifiedAccountFromSeed(hexToBytes(secpKey), { pqcSecret: hexToBytes(pqcSeed) });
  const relayerQor1 = acct.cosmos;
  log("renew-window", { relayer: relayerQor1, evm: acct.evm });
  const current = await evmWindowStatus({ rest: REST_URL, address: relayerQor1 }).catch(() => null);
  const live = current && BigInt(current.remainingBlocks ?? "0") > 0n && BigInt(current.remainingTxs ?? "0") > 0n;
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
  // maxFeePerGas is in wei per gas: price it from the live network, not a constant.
  const gp = await fetch(EVM_RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_gasPrice", params: [] }) }).then((r) => r.json());
  const gasPriceWei = BigInt(gp.result);
  const maxValue = evmWindowCost({ gas: BigInt(GAS_CAP), maxFeePerGas: (gasPriceWei * 13n) / 10n }) * BigInt(WINDOW_APPLIES) + HEADROOM_UQOR;
  log("renew-window", { gasPriceWei: gasPriceWei.toString(), maxValueUqor: maxValue.toString() });
  const msg = openEvmWindowMsg({
    sender: relayerQor1,
    blocks: WINDOW_BLOCKS,
    maxTxs: WINDOW_TXS,
    maxValue: maxValue.toString(),
    allowedTargets: [CONTRACT],
  });
  const res = await hybridTx(acct, [msg]);
  if (res.code !== 0) throw new Error(`open window failed (code ${res.code})`);
  const hash = res.transactionHash;
  log("renew-window", { status: "opened", txHash: hash });
  await sleep(10_000); // wait 10s after renewal before relaying
  const after = await evmWindowStatus({ rest: REST_URL, address: relayerQor1 });
  if (!after.found || BigInt(after.remainingBlocks ?? "0") <= 0n) {
    throw new Error("window not live after renewal");
  }
  log("renew-window", { status: "live", remainingBlocks: String(after.remainingBlocks), remainingTxs: String(after.remainingTxs) });
}

main().catch((err) => { console.error(err); process.exit(1); });
