// nativeTx tests (plan §8.1 hard constraint 1): the web app may sign exactly
// ONE native message type — the ML-DSA-87 key registration with PoP.
// KEM registration is CLI-only and must never appear in the app.
import { describe, expect, it } from 'vitest';
import {
  ALLOWED_NATIVE_TYPE_URLS,
  FORBIDDEN_KEM_STRINGS,
  assertNativeTxAllowed,
  isAllowedNativeTypeUrl,
} from '../src/lib/nativeTx';

const REG = '/qorechain.pqc.v1.MsgRegisterPQCKeyV2';

describe('allowlist', () => {
  it('contains exactly the one registration type', () => {
    expect([...ALLOWED_NATIVE_TYPE_URLS]).toEqual([REG]);
  });
  it('allows the registration', () => {
    expect(isAllowedNativeTypeUrl(REG)).toBe(true);
    expect(() => assertNativeTxAllowed([{ typeUrl: REG }])).not.toThrow();
  });
  it('refuses every KEM message type', () => {
    for (const u of [
      '/qorechain.pqc.v1.MsgRegisterKEMKey',
      '/qorechain.pqc.v1.MsgRemoveKEMKey',
      '/qorechain.pqc.v1.MsgRegisterPQCKey',
      '/cosmos.bank.v1beta1.MsgSend',
      '',
    ]) {
      expect(isAllowedNativeTypeUrl(u)).toBe(false);
      expect(() => assertNativeTxAllowed([{ typeUrl: u }])).toThrow(/refused by the app allowlist/);
    }
  });
  it('refuses a mixed batch even when the allowed message is present', () => {
    expect(() =>
      assertNativeTxAllowed([{ typeUrl: REG }, { typeUrl: '/qorechain.pqc.v1.MsgRegisterKEMKey' }]),
    ).toThrow();
  });
  it('refuses an empty type URL and a case variant', () => {
    expect(isAllowedNativeTypeUrl('/qorechain.pqc.v1.msgregisterpqcKeyV2')).toBe(false);
  });
});

describe('forbidden strings', () => {
  it('lists the KEM-registration builders', () => {
    expect([...FORBIDDEN_KEM_STRINGS]).toEqual([
      'MsgRegisterKEMKey',
      'MsgRemoveKEMKey',
      'registerKemKey',
      'buildRegisterKemKeyMessage',
    ]);
  });
});
