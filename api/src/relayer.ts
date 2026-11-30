// Relayer: sends allowlisted EVM calldata inside the relayer's scoped window.
// The contract ignores msg.sender — every action is ML-DSA-signed by its actor,
// so the relayer can neither forge nor (beyond delay) censor selectively
// without it being visible. Window renewal lives in api/scripts/renew-window.mjs.
import {
  createWalletClient,
  http,
  type Address,
  type Hex,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { config } from "./config.js";
import { publicClient, simulateTx } from "./chain.js";
import { GAS_CAPS, allowedFunction, type AllowedFunctionName } from "./txAllow.js";
import { ApiError, causeOf } from "./errors.js";
import { logError } from "./log.js";

export interface RelayResult {
  txHash: Hex;
  blockNumber: bigint;
  gasUsed: bigint;
  status: "success" | "reverted";
  functionName: AllowedFunctionName;
}

export function relayerAccount() {
  if (!config.relayerSecpKey) throw new ApiError(503, "RelayerNotConfigured", "relayer key not configured");
  return privateKeyToAccount(config.relayerSecpKey);
}

export function relayerWallet(): WalletClient {
  const account = relayerAccount();
  return createWalletClient({ account, transport: http(config.evmRpc) });
}

const CHAIN = {
  id: 9800,
  name: "QoreChain Diana",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [config.evmRpc] } },
} as const;

export async function relayTx(data: Hex): Promise<RelayResult> {
  const fn = allowedFunction(data);
  if (!fn) throw new ApiError(403, "SelectorNotAllowed", "calldata selector is not allowlisted");
  if (!config.contractAddress) throw new ApiError(503, "ContractNotConfigured", "contract address not configured");
  const client = publicClient();
  const account = relayerAccount();
  const sim = await simulateTx(client, account.address, data);
  if (!sim.ok) {
    throw new ApiError(422, "SimulationReverted", `contract would revert: ${sim.errorName}`, {
      errorName: sim.errorName,
      args: sim.args.map((a) => String(a)),
    });
  }
  const gasCap = BigInt(GAS_CAPS[fn]);
  let estimate: bigint;
  try {
    estimate = await client.estimateGas({ to: config.contractAddress, account: account.address, data });
  } catch {
    estimate = gasCap;
  }
  // Diana floors gasUsed at 50% of the limit: keep the limit near the estimate.
  const gasLimit = estimate > gasCap ? gasCap : (estimate * 11n) / 10n;
  const wallet = relayerWallet();
  // Price from the live network (Diana's base fee moves), 30% headroom, as in deploy-lib.
  const gasPrice = ((await client.getGasPrice()) * 13n) / 10n;
  let hash: Hex;
  try {
    hash = await wallet.sendTransaction({
      chain: CHAIN,
      to: config.contractAddress,
      data,
      gas: gasLimit,
      gasPrice,
      account,
    } as never);
  } catch (err) {
    logError("broadcast-failed", { functionName: fn, gasLimit: gasLimit.toString(), gasPrice: gasPrice.toString(), message: causeOf(err as { shortMessage?: string; message?: string }) });
    throw new ApiError(502, "BroadcastFailed", "the relayer could not broadcast the transaction; try again");
  }
  const receipt = await client.waitForTransactionReceipt({ hash });
  return {
    txHash: hash,
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed,
    status: receipt.status,
    functionName: fn,
  };
}

export function relayerAddress(): Address {
  return relayerAccount().address;
}
