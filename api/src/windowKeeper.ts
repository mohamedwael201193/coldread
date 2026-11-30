// Window keeper: renews the RELAYER's scoped EVM window from inside the
// long-running Render process, so Apply keeps working without a human or a
// CI secret. Same renewal as scripts/renew-window.mjs, with guards:
//   - opt-in: runs only when WINDOW_KEEPER=1 and both RELAYER_SECP_KEY and
//     RELAYER_PQC_SEED are present in the service env;
//   - Diana testnet only: refuses any other chain id / cosmos chain / REST host;
//   - the derived relayer account must equal RELAYER_QOR1 when that is set;
//   - the window is scoped to the single Coldread contract, value-capped
//     (maxValue below), gas-capped (fee gas 800000, 100000 uqor);
//   - spend cap: at most MAX_RENEWALS_PER_DAY renewals per rolling 24 h and a
//     minimum balance before it will sign;
//   - one renewal at a time; every renewal logs its tx hash (never keys).
// Keys come from process env only and are never printed.
import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, fetchEvmWindow, getNetwork, openEvmWindowMsg, unifiedAccountFromSeed } from "@qorechain/sdk";
import { evmWindowCost } from "@qorechain/evm";
import { hexToBytes, type Hex } from "viem";
import { config } from "./config.js";
import { bankBalanceUqor } from "./chain.js";
import { logError, logInfo, logWarn } from "./log.js";

export const GAS_CAP = 2_500_000n; // largest per-call cap in api/ops/gas.json
export const WINDOW_BLOCKS = 17280; // about 6.9 h
export const WINDOW_TXS = 50;
export const WINDOW_APPLIES = 10; // applies the value budget covers at the gas cap
export const HEADROOM_UQOR = 500_000n;
export const RENEW_BELOW_BLOCKS = 8000n;
export const RENEW_BELOW_TXS = 10n;
export const MAX_RENEWALS_PER_DAY = 8;
export const MIN_BALANCE_UQOR = 1_000_000n;
const CHECK_EVERY_MS = 10 * 60 * 1000;
const FIRST_CHECK_MS = 90 * 1000;

export interface WindowView {
  live: boolean;
  remainingBlocks: bigint;
  remainingTxs: bigint;
  allowedTargets: string[];
  /** Unspent value budget in uqor (value plus max fee), when the node reports it. */
  remainingValue?: bigint;
}

/** 0x-prefixed 32-byte hex, the real format of both relayer secrets. */
export const KEY_FORMAT = /^0x[0-9a-fA-F]{64}$/;

/** Pure decision: should the keeper open a new window now? */
export function needsRenewal(w: WindowView | null, contract: string, oneApplyCost?: bigint): boolean {
  if (!w || !w.live) return true;
  const scoped = w.allowedTargets.length === 1 && w.allowedTargets[0]?.toLowerCase() === contract.toLowerCase();
  if (!scoped) return true;
  if (w.remainingBlocks < RENEW_BELOW_BLOCKS || w.remainingTxs < RENEW_BELOW_TXS) return true;
  // Out of value budget: fewer funds left than one apply at the gas cap.
  return oneApplyCost !== undefined && w.remainingValue !== undefined && w.remainingValue < oneApplyCost;
}

/** Derive the unified relayer account. Throws a FIXED message: viem and the SDK
 *  echo their whole input in errors, so the raw error is never surfaced. */
export async function deriveRelayer(secp: string, pqc: string): Promise<Awaited<ReturnType<typeof unifiedAccountFromSeed>>> {
  try {
    return await unifiedAccountFromSeed(hexToBytes(secp as Hex), { pqcSecret: hexToBytes(pqc as Hex) });
  } catch {
    throw new Error("relayer key derivation failed (details not shown)");
  }
}

/** Fixed-string error text: nothing thrown before a successful derivation is echoed. */
export function safeMessage(err: unknown, derived: boolean): string {
  if (!derived) return "setup error before key derivation (details not shown)";
  return String((err as Error)?.message ?? err).slice(0, 200);
}

/** Pure guard: refuse to run on anything but Diana testnet. */
export function isDianaTestnet(c: { chainId: number; cosmosChain: string; restUrl: string; cometRpc: string; evmRpc: string }): boolean {
  const host = (u: string) => {
    try { return new URL(u).hostname; } catch { return ""; }
  };
  return (
    c.chainId === 9800 &&
    c.cosmosChain === "qorechain-diana" &&
    host(c.restUrl) === "api-testnet.qore.host" &&
    host(c.cometRpc) === "rpc-testnet.qore.host" &&
    host(c.evmRpc) === "evm-testnet.qore.host"
  );
}

/** Pure spend cap: renewals allowed in the rolling 24 h. */
export function renewalAllowed(history: number[], now: number): boolean {
  return history.filter((t) => now - t < 24 * 3600 * 1000).length < MAX_RENEWALS_PER_DAY;
}

async function hybridTx(acc: Awaited<ReturnType<typeof unifiedAccountFromSeed>>, messages: unknown[]): Promise<{ code: number; transactionHash?: string }> {
  const net = getNetwork("testnet");
  const r = await fetch(`${config.restUrl}/cosmos/auth/v1beta1/accounts/${acc.cosmos}`);
  const j = (r.ok ? await r.json() : {}) as { account?: { base_account?: { account_number?: string; sequence?: string }; account_number?: string; sequence?: string } };
  const a = j.account?.base_account ?? j.account ?? {};
  const signer = new EthNativeSigner(acc, { signMode: "hybrid", rest: config.restUrl });
  const client = await StargateClient.connect(config.cometRpc);
  try {
    return (await signer.signAndBroadcast(client, {
      chainId: net.chainId,
      accountNumber: BigInt(a.account_number ?? 0),
      sequence: BigInt(a.sequence ?? 0),
      fee: { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" },
      messages,
    } as never)) as { code: number; transactionHash?: string };
  } finally {
    client.disconnect();
  }
}

export function startWindowKeeper(): void {
  if (process.env.WINDOW_KEEPER !== "1") return;
  const secp = process.env.RELAYER_SECP_KEY;
  const pqc = process.env.RELAYER_PQC_SEED;
  if (!secp || !pqc) {
    logWarn("window_keeper_disabled", { reason: "missing relayer key material" });
    return;
  }
  if (!KEY_FORMAT.test(secp) || !KEY_FORMAT.test(pqc)) {
    logError("window_keeper_disabled", { reason: "invalid key format (not shown)" });
    return;
  }
  if (!config.contractAddress) {
    logWarn("window_keeper_disabled", { reason: "contract address not set" });
    return;
  }
  if (!isDianaTestnet(config)) {
    logError("window_keeper_refused", { reason: "not Diana testnet" });
    return;
  }
  const history: number[] = [];
  let busy = false;
  let relayerQor1 = "";
  let acct: Awaited<ReturnType<typeof unifiedAccountFromSeed>> | null = null;

  async function tick(): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      if (!acct) {
        acct = await deriveRelayer(secp as string, pqc as string);
        relayerQor1 = acct.cosmos;
        const expected = process.env.RELAYER_QOR1;
        if (expected && expected !== relayerQor1) {
          acct = null;
          throw new Error("derived relayer account does not match RELAYER_QOR1, refusing");
        }
        logInfo("window_keeper_started", { relayer: relayerQor1 });
      }
      const gp = (await fetch(config.evmRpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_gasPrice", params: [] }) }).then((r) => r.json())) as { result: string };
      const gasPriceWei = BigInt(gp.result);
      const oneApply = evmWindowCost({ gas: GAS_CAP, maxFeePerGas: (gasPriceWei * 13n) / 10n });
      const raw = await fetchEvmWindow({ rest: config.restUrl, address: relayerQor1 }).catch(() => null);
      const w: WindowView | null = raw
        ? { live: raw.live === true, remainingBlocks: BigInt(raw.remainingBlocks ?? 0), remainingTxs: BigInt(raw.remainingTxs ?? 0), allowedTargets: [...(raw.allowedTargets ?? [])], remainingValue: raw.remainingValue === undefined ? undefined : BigInt(raw.remainingValue) }
        : null;
      if (!needsRenewal(w, config.contractAddress, oneApply)) return;
      const now = Date.now();
      if (!renewalAllowed(history, now)) {
        logWarn("window_keeper_capped", { perDay: MAX_RENEWALS_PER_DAY });
        return;
      }
      const bal = await bankBalanceUqor(relayerQor1);
      if (bal < MIN_BALANCE_UQOR) {
        logWarn("window_keeper_low_balance", { balanceUqor: bal.toString() });
        return;
      }
      const maxValue = oneApply * BigInt(WINDOW_APPLIES) + HEADROOM_UQOR;
      const msg = openEvmWindowMsg({
        sender: relayerQor1,
        blocks: WINDOW_BLOCKS,
        maxTxs: WINDOW_TXS,
        maxValue: maxValue.toString(),
        allowedTargets: [config.contractAddress],
      });
      history.push(now);
      const res = await hybridTx(acct, [msg]);
      if (res.code !== 0) throw new Error(`open window failed (code ${res.code})`);
      logInfo("window_keeper_renewed", { txHash: res.transactionHash ?? "", maxValueUqor: maxValue.toString(), blocks: WINDOW_BLOCKS });
    } catch (err) {
      logError("window_keeper_error", { message: safeMessage(err, acct !== null) });
    } finally {
      busy = false;
    }
  }

  setTimeout(() => {
    void tick();
    setInterval(() => void tick(), CHECK_EVERY_MS).unref?.();
  }, FIRST_CHECK_MS).unref?.();
}
