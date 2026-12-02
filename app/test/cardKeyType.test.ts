import { describe, it, expect } from 'vitest';
import { deriveUnifiedAccount } from '@qorechain/sdk';
import { signRecipientCard, verifyRecipientCard, deriveSealKeys } from '@qorechain/qoreseal';
import { classicalKeyFromPrivate } from '@qorechain/qoresign';
import { hexToBytes } from 'viem';

// Same public BIP-39 test vector the LAB sample uses. A card for a unified account must be signed with the
// eth_secp256k1 key type; the default secp256k1 type signs fine but fails verification (ADDRESS_MISMATCH).
const MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const sign = async (type?: 'eth_secp256k1') => {
  const account = await deriveUnifiedAccount(MNEMONIC, 0);
  const keys = deriveSealKeys({ mnemonic: MNEMONIC, index: 0 });
  const card = signRecipientCard({
    chainId: 'qorechain-diana', address: account.cosmos, keys,
    classicalKey: classicalKeyFromPrivate(hexToBytes(account.privateKey as `0x${string}`), type),
    pqKey: { secretKey: account.pqc.secretKey },
  });
  return { account, keys, card };
};
describe('recipient card key type (kit regression)', () => {
  it('a card signed with eth_secp256k1 verifies for the unified cosmos address', async () => {
    const { account, keys, card } = await sign('eth_secp256k1');
    const r = verifyRecipientCard({ card, chainId: 'qorechain-diana', address: account.cosmos, pqPublicKey: account.pqc.publicKey, mlkemPublicKey: keys.mlkemPublicKey });
    expect(r.mlkemPublicKey.length).toBe(1568);
  });
  it('the default secp256k1 type is rejected at verification', async () => {
    const { account, keys, card } = await sign();
    expect(() => verifyRecipientCard({ card, chainId: 'qorechain-diana', address: account.cosmos, pqPublicKey: account.pqc.publicKey, mlkemPublicKey: keys.mlkemPublicKey })).toThrow(/ADDRESS_MISMATCH|does not verify/);
  });
});
