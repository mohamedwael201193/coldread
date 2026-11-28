// Native (Cosmos) transaction allowlist (plan §8.1 hard constraint 1).
// The web app may sign exactly ONE native tx type: the ML-DSA-87 key
// registration with proof of possession. KEM registration is CLI-only
// (the reviewer kit) and must never appear in app code or in the bundle.
//
// Any native message whose type URL is not in this enum is refused before
// signing. The bundle grep test (test/kemGrep.test.ts) enforces that the
// forbidden strings never reach the built output.
import { z } from 'zod';

export const ALLOWED_NATIVE_TYPE_URLS = ['/qorechain.pqc.v1.MsgRegisterPQCKeyV2'] as const;
export const NativeTypeUrl = z.enum(ALLOWED_NATIVE_TYPE_URLS);
export type NativeTypeUrl = z.infer<typeof NativeTypeUrl>;

/** True only for the one native message the app may ever sign. */
export function isAllowedNativeTypeUrl(typeUrl: string): boolean {
  return (ALLOWED_NATIVE_TYPE_URLS as readonly string[]).includes(typeUrl);
}

/** Throws unless every message in the tx is the allowed registration. */
export function assertNativeTxAllowed(messages: { typeUrl: string }[]): void {
  for (const m of messages) {
    if (!isAllowedNativeTypeUrl(m.typeUrl)) {
      throw new Error(`Native message refused by the app allowlist: ${m.typeUrl}`);
    }
  }
}

/** Strings that must never appear in app/ source or the built bundle. */
export const FORBIDDEN_KEM_STRINGS = [
  'MsgRegisterKEMKey',
  'MsgRemoveKEMKey',
  'registerKemKey',
  'buildRegisterKemKeyMessage',
] as const;
