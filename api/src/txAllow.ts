// /api/tx selector allowlist + per-selector gas caps (source of truth:
// ops/gas.json — this file mirrors it; api/test/gas.test.ts asserts equality).
// Target is ALWAYS the Coldread contract address. Anything else: 403.
import { toFunctionSelector, type Hex } from "viem";

export const ALLOWED_FUNCTIONS = [
  "createJob((address,address[],bytes32[],bytes32,uint8,uint8,uint16,uint16,uint64,uint64,uint64,uint64,bytes32,address,uint256,uint64),bytes,bytes)",
  "submitApplication(uint64,address,bytes,bytes,bytes32,uint64,bytes)",
  "withdraw(bytes32,uint64,bytes)",
  "commitScores(uint64,uint8,bytes32,uint64,bytes)",
  "revealScores(uint64,uint8,bytes,bytes32)",
  "commitShortlist(uint64,bytes32[],uint8[],bytes[],uint64)",
  "release(bytes32,bytes,uint64,bytes)",
  "ackRelease(bytes32,uint8,bool,uint64,bytes)",
  "markExpired(uint64)",
] as const;

export type AllowedFunctionName =
  | "createJob"
  | "submitApplication"
  | "withdraw"
  | "commitScores"
  | "revealScores"
  | "commitShortlist"
  | "release"
  | "ackRelease"
  | "markExpired";

export const SELECTOR_TO_FUNCTION = new Map<Hex, AllowedFunctionName>();
for (const sig of ALLOWED_FUNCTIONS) {
  const name = sig.slice(0, sig.indexOf("(")) as AllowedFunctionName;
  SELECTOR_TO_FUNCTION.set(toFunctionSelector(sig as never), name);
}

export function selectorOf(data: Hex): Hex {
  return data.slice(0, 10) as Hex;
}

export function allowedFunction(data: Hex): AllowedFunctionName | null {
  if (!data.startsWith("0x") || data.length < 10) return null;
  return SELECTOR_TO_FUNCTION.get(selectorOf(data)) ?? null;
}

/** Per-selector gas caps (measured caps go in ops/gas.json; defaults are the
 * plan's pre-probe ceilings — PR-05/PR-06 replace them with measured values).
 * Gas is floored at 50% of the limit on Diana, so caps stay near estimate. */
export const GAS_CAPS: Record<AllowedFunctionName, number> = {
  createJob: 2_500_000,
  submitApplication: 2_500_000,
  withdraw: 1_500_000,
  commitScores: 1_500_000,
  revealScores: 2_000_000,
  commitShortlist: 2_500_000,
  release: 2_500_000,
  ackRelease: 1_500_000,
  markExpired: 500_000,
};

export const MAX_TX_DATA_BYTES = 48 * 1024;
