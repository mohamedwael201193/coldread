// Chain access for the API: viem public client over the key-less /rpc proxy
// target (direct EVM host server-side), REST helpers, and the strict
// pqcKeyStatus decoder (plan pitfall 10: offset word 0x80; unregistered =
// 160 bytes; registered = 2752 bytes with a 2592-byte key).
import {
  createPublicClient,
  http,
  decodeErrorResult,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { config } from "./config.js";
import { COLDREAD_ABI } from "./abi.js";

export function publicClient(): PublicClient {
  return createPublicClient({ transport: http(config.evmRpc) });
}

export async function restGet<T>(path: string): Promise<T> {
  const res = await fetch(`${config.restUrl}${path}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`REST ${path} -> ${res.status}`);
  return (await res.json()) as T;
}

export interface KeyStatus {
  registered: boolean;
  algorithmId: number;
  key: Hex | null; // 2592-byte ML-DSA-87 public key when registered
  possessionProven: boolean;
}

const PQC_KEY_STATUS = "0x0000000000000000000000000000000000000a02" as Address;

/** Strict decode of pqcKeyStatus return data. Fail closed: anything malformed
 * returns {registered:false,...} with possessionProven false — callers treat
 * that as "key not usable", never as "accept". */
export function decodeKeyStatus(data: Hex): KeyStatus {
  const bytes = Buffer.from(data.slice(2), "hex");
  const notRegistered: KeyStatus = { registered: false, algorithmId: 0, key: null, possessionProven: false };
  try {
    if (bytes.length === 160) return notRegistered; // unregistered layout
    if (bytes.length !== 2752) return notRegistered;
    const offset = bytes.readBigUInt64BE(24);
    if (offset !== 0x80n) return notRegistered;
    const registered = bytes.readUInt8(32) !== 0;
    const algorithmId = Number(bytes.readBigUInt64BE(56));
    const possessionProven = bytes.readUInt8(64) !== 0;
    const keyLen = Number(bytes.readBigUInt64BE(96));
    if (keyLen !== 2592) return notRegistered;
    const key = `0x${bytes.subarray(160, 160 + 2592).toString("hex")}` as Hex;
    return { registered, algorithmId, key, possessionProven };
  } catch {
    return notRegistered;
  }
}

export async function keyStatus(client: PublicClient, address: Address): Promise<KeyStatus> {
  const data = (await client.call({
    to: PQC_KEY_STATUS,
    data: `0x${address.slice(2).padStart(64, "0")}` as Hex,
  })) as { data?: Hex };
  if (!data.data) return { registered: false, algorithmId: 0, key: null, possessionProven: false };
  return decodeKeyStatus(data.data);
}

export function keyUsable(s: KeyStatus): boolean {
  return s.registered && s.algorithmId === 1 && s.possessionProven && s.key !== null && s.key.length === 2 + 2592 * 2;
}

/** eth_call simulation of a relay tx as the relayer. On revert, decode the
 * custom error with the ABI and return it (answer 422 upstream). */
export async function simulateTx(
  client: PublicClient,
  from: Address,
  data: Hex,
): Promise<{ ok: true } | { ok: false; errorName: string; args: unknown[] }> {
  try {
    await client.call({ to: config.contractAddress, account: from, data });
    return { ok: true };
  } catch (err) {
    const e = err as { data?: Hex; message?: string };
    const raw = e.data ?? extractRevertData(e.message ?? "");
    if (raw) {
      try {
        const decoded = decodeErrorResult({ abi: COLDREAD_ABI, data: raw });
        return { ok: false, errorName: decoded.errorName, args: [...decoded.args] };
      } catch {
        return { ok: false, errorName: "UnknownRevert", args: [raw] };
      }
    }
    return { ok: false, errorName: "CallFailed", args: [e.message ?? "unknown"] };
  }
}

function extractRevertData(message: string): Hex | null {
  const m = message.match(/0x[0-9a-fA-F]{8,}/);
  return m ? (m[0] as Hex) : null;
}

export interface EvmWindow {
  live: boolean;
  remainingBlocks: bigint;
  remainingTxs: bigint;
  allowedTargets: string[];
  maxValueUqor: string;
}

export async function evmWindow(relayerQor1: string): Promise<EvmWindow> {
  const { fetchEvmWindow } = await import("@qorechain/sdk");
  const w = await fetchEvmWindow({ rest: config.restUrl, address: relayerQor1 });
  return {
    live: w.live === true,
    remainingBlocks: BigInt(w.remainingBlocks ?? 0),
    remainingTxs: BigInt(w.remainingTxs ?? 0),
    allowedTargets: [...(w.allowedTargets ?? [])],
    maxValueUqor: String(w.maxValue ?? 0),
  };
}

export async function bankBalanceUqor(qor1: string): Promise<bigint> {
  const data = await restGet<{ balances?: Array<{ denom: string; amount: string }> }>(
    `/cosmos/bank/v1beta1/balances/${qor1}`,
  );
  const row = (data.balances ?? []).find((b) => b.denom === "uqor");
  return BigInt(row?.amount ?? "0");
}
