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
