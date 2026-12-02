// The inbox module hand-encodes two protobuf messages; check them against cosmjs.
import { describe, expect, it } from 'vitest';
import { MsgSend } from 'cosmjs-types/cosmos/bank/v1beta1/tx';
import { encodeInboxKem, encodeMsgSend, inboxFromWords, inboxPin, newInboxWords } from '../src/lib/inbox';

describe('inbox module', () => {
  it('MsgSend bytes match cosmjs-types', () => {
    const from = 'qor1326u0000000000000000000000000000000000';
    const to = 'qor1inbox00000000000000000000000000000000';
    const mine = encodeMsgSend(from, to, 250000n);
    const ref = MsgSend.encode({ fromAddress: from, toAddress: to, amount: [{ denom: 'uqor', amount: '250000' }] }).finish();
    expect(mine.typeUrl).toBe('/cosmos.bank.v1beta1.MsgSend');
    expect(Buffer.from(mine.value).toString('hex')).toBe(Buffer.from(ref).toString('hex'));
  });
  it('KEM message: sender, algorithm 2, 1,568-byte key; anything else refused', () => {
    const pk = new Uint8Array(1568).fill(7);
    const m = encodeInboxKem('qor1abc', pk);
    expect(Array.from(m.value.slice(0, 9))).toEqual([0x0a, 7, ...Buffer.from('qor1abc')]);
    expect(Array.from(m.value.slice(9, 15))).toEqual([0x10, 0x02, 0x1a, 0xa0, 0x0c, 7]);
    expect(m.value.length).toBe(9 + 2 + 3 + 1568);
    expect(() => encodeInboxKem('qor1abc', new Uint8Array(32))).toThrow();
  });
  it('words make a distinct account with a 32-byte X25519 pin', async () => {
    const i = await inboxFromWords(newInboxWords());
    expect(i.words.split(' ')).toHaveLength(24);
    expect(i.qor).toMatch(/^qor1/);
    const p = inboxPin(i);
    expect(p.x25519).toMatch(/^[0-9a-f]{64}$/);
    expect(p.kind).toBe('inbox');
    expect(i.keys.mlkemPublicKey.length).toBe(1568);
  }, 60_000);
});
