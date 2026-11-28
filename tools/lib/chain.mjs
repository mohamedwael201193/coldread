// Shared chain helpers for the CLI tools (Node ESM, viem-based).
// Mirrors api/src/chain.ts decode logic; tools must not import TS sources.
import { createPublicClient, http, decodeErrorResult } from "viem";
import { COLDREAD_ABI } from "./abi.mjs";

export const EVM_RPC = process.env.COLDREAD_EVM_RPC ?? "https://evm-testnet.qore.host";
export const REST_URL = process.env.COLDREAD_REST ?? "https://api-testnet.qore.host";
export const COMET_RPC = process.env.COLDREAD_RPC ?? "https://rpc-testnet.qore.host";
export const CHAIN_ID = 9800;
export const COSMOS_CHAIN = "qorechain-diana";
export const CONTRACT = process.env.COLDREAD_ADDRESS ?? "";
export const DEPLOY_BLOCK = BigInt(process.env.COLDREAD_DEPLOY_BLOCK ?? "0");

export function client() {
  return createPublicClient({ transport: http(EVM_RPC) });
}

export async function restGet(path) {
  const res = await fetch(`${REST_URL}${path}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`REST ${path} -> ${res.status}`);
  return res.json();
}

export async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** GET with exponential back-off (shared per-IP rate limit, pitfall 16). */
export async function fetchWithBackoff(url, opts = {}, tries = 5) {
  let delay = 400;
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, opts);
    if (res.status === 429 || res.status === 1015) {
      await sleep(delay);
      delay *= 2;
      continue;
    }
    return res;
  }
  throw new Error(`fetch ${url} rate-limited after ${tries} tries`);
}

export function decodeKeyStatus(data) {
  const bytes = Buffer.from(data.slice(2), "hex");
  const notRegistered = { registered: false, algorithmId: 0, key: null, possessionProven: false };
  try {
    if (bytes.length === 160) return notRegistered;
    if (bytes.length !== 2752) return notRegistered;
    if (bytes.readBigUInt64BE(24) !== 0x80n) return notRegistered;
    const registered = bytes.readUInt8(32) !== 0;
    const algorithmId = Number(bytes.readBigUInt64BE(56));
    const possessionProven = bytes.readUInt8(64) !== 0;
    const keyLen = Number(bytes.readBigUInt64BE(96));
    if (keyLen !== 2592) return notRegistered;
    return { registered, algorithmId, key: `0x${bytes.subarray(160, 160 + 2592).toString("hex")}`, possessionProven };
  } catch {
    return notRegistered;
  }
}

const PQC_KEY_STATUS = "0x0000000000000000000000000000000000000a02";

export async function keyStatus(c, address) {
  const { data } = await c.call({ to: PQC_KEY_STATUS, data: `0x${address.slice(2).padStart(64, "0")}` });
  if (!data) return { registered: false, algorithmId: 0, key: null, possessionProven: false };
  return decodeKeyStatus(data);
}

export function keyUsable(s) {
  return s.registered && s.algorithmId === 1 && s.possessionProven && s.key !== null && s.key.length === 2 + 2592 * 2;
}

export function decodeRevert(data) {
  try {
    const d = decodeErrorResult({ abi: COLDREAD_ABI, data });
    return { name: d.errorName, args: [...d.args].map(String) };
  } catch {
    return { name: "UnknownRevert", args: [data] };
  }
}

/** BigInt-safe JSON stringify (SDK PR #3: plain stringify throws on gasUsed). */
export function bigJson(value, space = 0) {
  return JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v), space);
}

export function log(tag, obj) {
  console.log(`[${tag}] ${bigJson(obj)}`);
}
