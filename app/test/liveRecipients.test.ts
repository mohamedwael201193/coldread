import { describe, it, expect } from 'vitest';
import { keccak256, type Hex } from 'viem';
import { hasRealKeys, parseMeta, resolveRecipients, type RecipientDeps } from '../src/lib/liveRecipients';

const EVM = ['0x31acBB309B86BD629a2A1dbfF49cd722130C519F', '0xa1Ed0866c29e7245F9C51c3ac9985fC6b8aFeC29', '0x81BE3BEc88FDF3087B231553a236e0cBFe80bc96'];
const pk = (i: number) => new Uint8Array(32).fill(i + 1);
const meta = (cards = EVM.map((e, i) => ({ address: `qor1member${i}`, evm: e, sha256: `hash${i}` }))) => ({ label: 'TEAM TEST', cards });
const input = () => ({ meta: meta(), panel: EVM, panelKemHash: ['0x01', '0x02', '0x03'] as Hex[], panelPkHash: EVM.map((_, i) => keccak256(pk(i))) });
const deps = (over: Partial<RecipientDeps> = {}): RecipientDeps => ({
  fetchCard: async (a) => ({ a }),
  verifyCard: async (_c, a) => ({ mlkemPublicKey: new Uint8Array([a.length]), x25519PublicKey: new Uint8Array([1]) }) as never,
  fetchPqPublicKey: async (a) => pk(Number(a.slice(-1))),
  ...over,
});

describe('live recipients (real keys, fail closed)', () => {
  it('seals to every panel member when every pin checks out', async () => {
    const r = await resolveRecipients(input(), deps());
    expect(r).toHaveLength(3);
  });
  it('refuses when a panel member has no pinned card', async () => {
    const i = input();
    i.meta = meta(meta().cards.slice(0, 2));
    await expect(resolveRecipients(i, deps())).rejects.toThrow(/No recipient card is pinned/);
  });
  it('refuses when the registered ML-DSA key does not match the pkHash stored by the contract', async () => {
    await expect(resolveRecipients(input(), deps({ fetchPqPublicKey: async () => pk(9) }))).rejects.toThrow(/not the key the contract stored/);
  });
  it('refuses when the card bytes do not match the pin', async () => {
    await expect(resolveRecipients(input(), deps({ fetchCard: async () => { throw new Error('card does not match the hash pinned'); } }))).rejects.toThrow(/does not match the hash pinned/);
  });
  it('refuses when the KEM key does not match the pinned hash', async () => {
    await expect(resolveRecipients(input(), deps({ verifyCard: async () => { throw new Error('KEM key does not match the hash pinned at job creation. Refusing to seal.'); } }))).rejects.toThrow(/Refusing to seal/);
  });
  it('a meta without cards is a LAB smoke job: no real keys', () => {
    expect(hasRealKeys({ label: 'DEMO' }, EVM)).toBe(false);
    expect(hasRealKeys(meta(), EVM)).toBe(true);
    expect(hasRealKeys(meta(meta().cards.slice(0, 2)), EVM)).toBe(false);
  });
  it('parseMeta reads the meta bytes and survives junk', () => {
    const hex = ('0x' + Buffer.from(JSON.stringify({ label: 'X', cards: [] })).toString('hex')) as Hex;
    expect(parseMeta(hex)?.label).toBe('X');
    expect(parseMeta('0xzz' as Hex)).toBeNull();
  });
});

import { classifyMeta } from '../src/lib/liveRecipients';
import { parsePqAccount } from '../src/lib/seal';
import fixture from './fixtures-pq-account.json';

const metaHex = (o: unknown) => ('0x' + Buffer.from(JSON.stringify(o)).toString('hex')) as Hex;

describe('classifyMeta: only a real LAB job may fall back to demo keys', () => {
  const lab = metaHex({ label: 'DEMO' });
  it('LAB job (log found, hash ok, no cards field) returns null', () => {
    expect(classifyMeta(lab, keccak256(lab), EVM)).toBeNull();
  });
  it('missing log or empty RPC answer throws', () => {
    expect(() => classifyMeta(undefined, keccak256(lab), EVM)).toThrow(/could not be read/);
    expect(() => classifyMeta('0x', keccak256(lab), EVM)).toThrow(/could not be read/);
  });
  it('meta that does not hash to the on-chain metaHash throws', () => {
    expect(() => classifyMeta(lab, keccak256(metaHex({ other: 1 })), EVM)).toThrow(/metaHash/);
  });
  it('unparseable meta throws', () => {
    const junk = '0x7b7b7b' as Hex;
    expect(() => classifyMeta(junk, keccak256(junk), EVM)).toThrow(/could not be parsed/);
  });
  it('partial cards throw, full cards return the meta', () => {
    const part = metaHex(meta(meta().cards.slice(0, 2)));
    expect(() => classifyMeta(part, keccak256(part), EVM)).toThrow(/only part of the panel/);
    const full = metaHex(meta());
    expect(classifyMeta(full, keccak256(full), EVM)?.cards).toHaveLength(3);
  });
});

describe('parsePqAccount reads the real REST shape', () => {
  it('base64 key, 2592 bytes, hashes to the on-chain pkHash of panel1', () => {
    const k = parsePqAccount(fixture, 'qor1xxktkvyms67k9x32rkllf8xhygfsc5vlv3xkfk');
    expect(k.length).toBe(2592);
    expect(keccak256(k)).toBe('0xc5a5175f1806ac21e52281cb11793793a6765481c1319bdb4f2e90d687439783');
  });
  it('rejects missing key, wrong length, unproven possession, old shape', () => {
    expect(() => parsePqAccount({ found: false }, 'x')).toThrow(/No ML-DSA/);
    expect(() => parsePqAccount({ account: { public_key: 'AAAA', possession_proven: true } }, 'x')).toThrow(/expected 2592/);
    expect(() => parsePqAccount({ account: { ...fixture.account, possession_proven: false } }, 'x')).toThrow(/proven possession/);
    expect(() => parsePqAccount({ key: { public_key: '0x00' } }, 'x')).toThrow(/No ML-DSA/);
  });
});

import { readFileSync } from 'node:fs';
describe('Apply copy follows the verified key result', () => {
  const src = readFileSync(new URL('../src/pages/Apply.tsx', import.meta.url), 'utf8');
  it('the live consent text and sealing line depend on keysInfo, not a hard-coded LAB claim', () => {
    expect(src).toContain("keysInfo.kind === 'real'");
    expect(src).toContain("registered keys, verified against the chain pins");
    expect(src).not.toMatch(/Sealing to: 3 reviewers, keys verified: yes \(LAB sample keys\)\. Identity/);
  });
  it('a live job does not inherit the LAB fee text', () => {
    expect(src).toContain("status: 'No fee set by the owner'");
  });
});

import { jobFields } from '../src/lib/liveRecipients';
describe('jobFields reads a named viem object and a tuple', () => {
  const mh = ('0x' + 'ab'.repeat(32)) as Hex;
  it('named object', () => { expect(jobFields({ createdBlock: 11011843n, metaHash: mh })).toEqual({ createdBlock: 11011843n, metaHash: mh }); });
  it('tuple', () => { const t: unknown[] = []; t[14] = 5n; t[12] = mh; expect(jobFields(t)).toEqual({ createdBlock: 5n, metaHash: mh }); });
  it('throws when a field is missing, never returns undefined', () => {
    expect(() => jobFields({ metaHash: mh })).toThrow(/creation block/);
    expect(() => jobFields({ createdBlock: 1n })).toThrow(/metaHash/);
    expect(() => jobFields(undefined)).toThrow();
  });
});

import { cardMatchesPin } from '../src/lib/seal';
import { createHash } from 'node:crypto';
describe('card pin comparison', () => {
  const bytes = new TextEncoder().encode('{"card":"example"}');
  const bare = createHash('sha256').update(bytes).digest('hex');
  it('accepts the bare hex sha256 that the job meta carries, with or without 0x', () => {
    expect(cardMatchesPin(bytes, bare)).toBe(true);
    expect(cardMatchesPin(bytes, '0x' + bare.toUpperCase())).toBe(true);
  });
  it('rejects any other hash', () => { expect(cardMatchesPin(bytes, '00'.repeat(32))).toBe(false); });
});

describe('Apply step copy on a live job', () => {
  const src = readFileSync(new URL('../src/pages/Apply.tsx', import.meta.url), 'utf8');
  it('funding line and pre-seal review use live wording when the job is live', () => {
    expect(src).toContain('on this job the step funds the throwaway account');
    expect(src).toContain("sealed to the 3 panel members (Coldread-operated keys, verified against the chain pins)");
  });
});

describe('Employer desk on a live build', () => {
  const emp = readFileSync(new URL('../src/pages/Employer.tsx', import.meta.url), 'utf8');
  const chk = readFileSync(new URL('../src/lib/accountCheck.ts', import.meta.url), 'utf8');
  it('checks every member on chain (PQ key with possession, KEM key, verified card) before posting', () => {
    expect(emp).toContain("import('../lib/accountCheck')");
    expect(emp).toContain('disabled={!deployed || !allReady || !textOk');
    expect(chk).toContain('keyUsable');
    expect(chk).toContain('fetchKemKeyStatus');
    expect(chk).toContain('verifyCard');
  });
  it('signs the job digest with QoreX, never with a key in the page', () => {
    expect(emp).toContain('qorexSignDigest(acct.qor, prep.digest)');
    expect(emp).not.toMatch(/mldsa\.sign|DEMO_EMPLOYER_MNEMONIC/);
  });
});
