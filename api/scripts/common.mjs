// Shared helpers for api/scripts: env loading (files only, never echo),
// BigInt-safe logging, secret-file paths. Secrets are read into process
// memory only and never printed.
import { readFileSync, existsSync } from "node:fs";

export function envFileValue(file, key) {
  if (!existsSync(file)) return undefined;
  const text = readFileSync(file, "utf8");
  const m = text.match(new RegExp(`^\\s*${key}\\s*=\\s*["']?([^"'\\r\\n]+)`, "m"));
  return m ? m[1].trim() : undefined;
}

export function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`missing env ${name}`);
  return v;
}

export function bigJson(value) {
  return JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
}

export function log(tag, obj = {}) {
  console.log(`[${tag}] ${bigJson(obj)}`);
}

export const EVM_RPC = process.env.COLDREAD_EVM_RPC ?? "https://evm-testnet.qore.host";
export const REST_URL = process.env.COLDREAD_REST ?? "https://api-testnet.qore.host";
export const COMET_RPC = process.env.COLDREAD_RPC ?? "https://rpc-testnet.qore.host";
export const CONTRACT = process.env.COLDREAD_ADDRESS ?? "";
export const SECRET_DIR = process.env.QORE_SECRET_DIR ?? joinSecretDir();

function joinSecretDir() {
  // Default per plan; on this Linux VM the owner's Windows path does not exist.
  return `${process.env.HOME ?? "~"}/.secrets/coldread`;
}

export async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
