// Is this account ready to sit on a Coldread job (as employer or panel)?
// Three reads, all from the chain or the site, no trust in the page:
//   1. pqcKeyStatus: an ML-DSA-87 key, 2,592 bytes, possession proven
//      (QoreX registers it on the account's first send),
//   2. the KEM registry: an ML-KEM-1024 key, whose sha256 is what createJob pins,
//   3. a signed recipient card served at /cards/<qor1>.json that verifies
//      against both keys (verifyRecipientCard).
import type { Address, Hex } from 'viem';

export interface AccountReadiness {
  qor: string;
  evm: Address;
  pq: { ok: boolean; why: string };
  kem: { ok: boolean; why: string; kemHash?: Hex };
  card: { ok: boolean; why: string; sha256?: string };
  ready: boolean;
}

const short = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 180);

export async function checkAccount(addr: string): Promise<AccountReadiness> {
  const [{ qorToEvm, evmToQor }, chain, seal] = await Promise.all([
    import('@qorechain/sdk'), import('./chain'), import('./seal'),
  ]);
  const a = addr.trim();
  let qor: string;
  let evm: Address;
  if (/^0x[0-9a-fA-F]{40}$/.test(a)) { evm = a as Address; qor = evmToQor(a); }
  else if (/^qor1[0-9a-z]{38,}$/.test(a)) { qor = a; evm = qorToEvm(a) as Address; }
  else throw new Error(`"${a}" is not a qor1 or 0x address.`);

  let pq = { ok: false, why: '' };
  try {
    const s = await chain.keyStatus(evm);
    pq = chain.keyUsable(s)
      ? { ok: true, why: `ML-DSA-87 key, ${s.keyBytes.toLocaleString('en-US')} bytes on chain, possession proven` }
      : { ok: false, why: !s.registered ? 'No ML-DSA-87 key yet. Send one transaction from QoreX to register it.' : !s.possessionProven ? 'Key registered without proof of possession.' : `Key is ${s.keyBytes} bytes, algo ${s.algoId}.` };
  } catch (e) { pq = { ok: false, why: `Key read failed: ${short(e)}` }; }

  let kem: AccountReadiness['kem'] = { ok: false, why: '' };
  try {
    const k = await seal.fetchKemKeyStatus(qor);
    if (k.registered && k.publicKey && k.publicKey.length === 1568) {
      kem = { ok: true, why: `ML-KEM-1024 key, ${k.publicKey.length.toLocaleString('en-US')} bytes on chain, registered at block ${String(k.registeredHeight ?? '')}`, kemHash: seal.hexSha256(k.publicKey) };
    } else kem = { ok: false, why: 'No ML-KEM-1024 key. Register one with tools/qorex-kit.mjs register-kem.' };
  } catch (e) { kem = { ok: false, why: `KEM read failed: ${short(e)}` }; }

  let card: AccountReadiness['card'] = { ok: false, why: '' };
  try {
    const res = await fetch(`/cards/${qor}.json`);
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) card = { ok: false, why: 'No recipient card on this site yet. Make one with tools/qorex-kit.mjs card.' };
    else {
      const bytes = new Uint8Array(await res.arrayBuffer());
      const sha = seal.hexSha256(bytes).slice(2);
      if (kem.kemHash) {
        await seal.verifyCard(JSON.parse(new TextDecoder().decode(bytes)), qor, kem.kemHash);
        card = { ok: true, why: 'Signed card verifies against both keys on chain', sha256: sha };
      } else card = { ok: false, why: 'Card found, but there is no KEM key to check it against.' };
    }
  } catch (e) { card = { ok: false, why: `Card does not verify: ${short(e)}` }; }

  return { qor, evm, pq, kem, card, ready: pq.ok && kem.ok && card.ok };
}
