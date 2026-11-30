// relay: any funded ordinary account relays a stored {data} blob itself.
// Usage: node tools/relay.mjs --secret <file.json> --data 0x... [--to <contract>]
// The contract ignores msg.sender, so this works for any ML-DSA-signed action.
// Registers the PQ key first if needed, opens a window scoped to Coldread
// (400 blocks / 3 txs), estimates gas, sends, waits for the receipt.
// The secret file holds {secpKey, pqcSeed} — never printed.
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, hexToBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { TxClient, directSignerFromPrivateKey, ensurePqcRegistered, generatePqcKeypair, openEvmWindowMsg, fetchEvmWindow } from "@qorechain/sdk";
import { CONTRACT, COMET_RPC, EVM_RPC, REST_URL, log } from "./lib/chain.mjs";

const CHAIN = { id: 9800, name: "QoreChain Diana", nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 }, rpcUrls: { default: { http: [EVM_RPC] } } };

function parseArgs() {
  const args = { secret: null, data: null, to: CONTRACT };
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === "--secret") args.secret = process.argv[++i];
    else if (process.argv[i] === "--data") args.data = process.argv[++i];
    else if (process.argv[i] === "--to") args.to = process.argv[++i];
  }
  if (!args.secret || !args.data || !args.to) throw new Error("--secret <file> --data 0x... [--to <contract>] required");
  return args;
}

async function main() {
  const args = parseArgs();
  const secret = JSON.parse(readFileSync(args.secret, "utf8"));
  if (!secret.secpKey || !secret.pqcSeed) throw new Error("secret file must hold secpKey + pqcSeed");
  const account = privateKeyToAccount(secret.secpKey);
  const pqcKeypair = generatePqcKeypair(hexToBytes(secret.pqcSeed));
  const signer = await directSignerFromPrivateKey(hexToBytes(secret.secpKey), "qor");
  const [cosmosAccount] = await signer.getAccounts();
  const tx = await TxClient.connect({ rpcEndpoint: COMET_RPC, signer, pqcKeypair, rest: REST_URL });
  await ensurePqcRegistered(tx, { pqcKeypair });

  const window = await fetchEvmWindow({ rest: REST_URL, address: cosmosAccount.address }).catch(() => null);
  const targetsOk = window?.allowedTargets?.length === 1 && window.allowedTargets[0]?.toLowerCase() === args.to.toLowerCase();
  if (!window?.live || !targetsOk) {
    const msg = openEvmWindowMsg({ sender: cosmosAccount.address, blocks: 400, maxTxs: 3, maxValue: "10000000", allowedTargets: [args.to] });
    const res = await tx.signAndBroadcast([msg], { fee: "auto" });
    log("relay-window", { txHash: res.transactionHash });
    await new Promise((r) => setTimeout(r, 10_000));
  }
  const publicClient = createPublicClient({ transport: http(EVM_RPC) });
  const gas = await publicClient.estimateGas({ to: args.to, account: account.address, data: args.data });
  const wallet = createWalletClient({ account, transport: http(EVM_RPC) });
  const hash = await wallet.sendTransaction({ chain: CHAIN, to: args.to, data: args.data, gas: (gas * 11n) / 10n, gasPrice: ((await publicClient.getGasPrice()) * 13n) / 10n, account });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  log("relay-sent", { txHash: hash, blockNumber: receipt.blockNumber.toString(), gasUsed: receipt.gasUsed.toString(), status: receipt.status });
}

main().catch((err) => { console.error(err); process.exit(1); });
