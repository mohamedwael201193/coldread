// keyderive tests (plan §2.2): HKDF-SHA256 parity against Node's built-in
// reference, domain separation, and BIP-39 roundtrip with the public test
// mnemonic (abandon x11 + about — never a real secret).
import { hkdfSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  K_SALT,
  MLDSA_TAG,
  SECP_TAG,
  hkdfSha256,
  hmacSha256,
  masterK,
  masterPqcSecret,
  masterSecpKey,
  masterToWords,
  newMaster,
  wordsToMaster,
} from '../src/lib/keyderive';

const u8 = (hex: string) => new Uint8Array(Buffer.from(hex, 'hex'));

describe('hkdfSha256 — parity with node:crypto', () => {
  const vectors = [
    { ikm: u8('0b'.repeat(22)), salt: u8('000102030405060708090a0b0c'), info: u8('f0f1f2f3f4f5f6f7f8f9'), len: 42 },
    { ikm: u8('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f404142434445464748494a4b4c4d4e4f'), salt: u8('606162636465666768696a6b6c6d6e6f707172737475767778797a7b7c7d7e7f808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9fa0a1a2a3a4a5a6a7a8a9aaabacadaeaf'), info: u8('b0b1b2b3b4b5b6b7b8b9babbbcbdbebfc0c1c2c3c4c5c6c7c8c9cacbcccdcecfd0d1d2d3d4d5d6d7d8d9dadbdcdddedfe0e1e2e3e4e5e6e7e8e9eaebecedeeeff0f1f2f3f4f5f6f7f8f9fafbfcfdfeff'), len: 82 },
    { ikm: u8('0b'.repeat(22)), salt: u8(''), info: u8(''), len: 42 },
    { ikm: u8('deadbeef'), salt: u8('cafebabe'), info: u8('636f6c64726561642f6b65792f7631'), len: 32 },
  ];
  for (const [i, v] of vectors.entries()) {
    it(`vector ${i} matches node:crypto hkdfSync`, () => {
      const ref = new Uint8Array(hkdfSync('sha256', v.ikm, v.salt, v.info, v.len));
      expect(hkdfSha256(v.ikm, v.salt, v.info, v.len)).toEqual(ref);
    });
  }
  it('is deterministic and length-exact', () => {
    const a = hkdfSha256(u8('01'), u8('02'), u8('03'), 64);
    expect(a.length).toBe(64);
    expect(hkdfSha256(u8('01'), u8('02'), u8('03'), 64)).toEqual(a);
  });
  it('counter loop: output longer than one hash block is not a repeat', () => {
    const out = hkdfSha256(u8('aa'.repeat(16)), u8('bb'.repeat(16)), u8('cc'.repeat(8)), 96);
    expect(out.slice(0, 32)).not.toEqual(out.slice(32, 64));
    expect(out.slice(32, 64)).not.toEqual(out.slice(64, 96));
  });
});

describe('hmacSha256', () => {
  it('matches node:crypto for a known vector', async () => {
    const { createHmac } = await import('node:crypto');
    const ref = createHmac('sha256', u8('0b'.repeat(20))).update(u8('4869205468657265')).digest();
    expect(Buffer.from(hmacSha256(u8('0b'.repeat(20)), u8('4869205468657265')))).toEqual(ref);
  });
});

describe('domain separation (§2.2)', () => {
  const master = u8('11'.repeat(32));
  it('secp and mldsa derivations differ', () => {
    expect(masterSecpKey(master)).not.toEqual(masterPqcSecret(master));
  });
  it('tags are the plan domains', () => {
    expect(SECP_TAG).toBe('coldread/key/v1/secp256k1');
    expect(MLDSA_TAG).toBe('coldread/key/v1/mldsa87');
    expect(K_SALT).toBe('coldread/K/v1');
  });
  it('K differs per jobId', () => {
    expect(masterK(master, 1n)).not.toEqual(masterK(master, 2n));
    expect(masterK(master, 1n)).toEqual(masterK(master, 1n));
    expect(masterK(master, 1n).length).toBe(32);
  });
  it('different masters differ', () => {
    expect(masterSecpKey(u8('11'.repeat(32)))).not.toEqual(masterSecpKey(u8('22'.repeat(32))));
  });
});

describe('BIP-39 roundtrip', () => {
  const TEST_MNEMONIC = `${'abandon '.repeat(11)}about`;
  it('wordsToMaster recovers the all-zero entropy of the test mnemonic', () => {
    expect(wordsToMaster(TEST_MNEMONIC)).toEqual(new Uint8Array(16));
  });
  it('master -> words -> master roundtrips', () => {
    const m = newMaster(() => u8('0123456789abcdef0123456789abcdef'));
    expect(wordsToMaster(masterToWords(m))).toEqual(m);
  });
  it('invalid words throw', () => {
    expect(() => wordsToMaster('not real words at all here')).toThrow();
  });
});
