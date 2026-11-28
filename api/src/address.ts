// EVM 0x address <-> Cosmos qor1 bech32 conversion (qorechain-diana,
// prefix "qor1"). Pure, no network.
import { bech32 } from "@scure/base";
import { hexToBytes, bytesToHex, type Address, type Hex } from "viem";

export function evmToQor1(address: Address): string {
  const bytes = hexToBytes(address);
  const words = bech32.toWords(bytes);
  return bech32.encode("qor", words, 1023);
}

export function qor1ToEvm(qor1: string): Address {
  const { words } = bech32.decode(qor1, 1023);
  return bytesToHex(bech32.fromWords(words)) as Address;
}

export function normalizeToQor1(address: string): string {
  if (address.startsWith("qor1")) return address;
  return evmToQor1(address as Address);
}

export function normalizeToEvm(address: string): Address {
  if (address.startsWith("0x")) return address as Address;
  return qor1ToEvm(address);
}

export function isEvmAddress(s: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(s);
}

export function asHex(h: string): Hex {
  return (h.startsWith("0x") ? h : `0x${h}`) as Hex;
}
