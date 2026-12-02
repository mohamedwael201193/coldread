// Who a LIVE application is sealed to.
//
// A live job's meta (hash-pinned on chain by createJob: keccak256(meta) == metaHash) carries
// one signed recipient card per panel member. For every panel member this module:
//   1. finds the card entry for the member's EVM address,
//   2. fetches /cards/<cosmos>.json and checks its sha256 against the pin in the meta,
//   3. reads the member's registered ML-KEM key from the chain and checks sha256(key) against the
//      kemHash pinned in createJob,
//   4. reads the member's registered ML-DSA key from the chain and checks keccak256(key) against the
//      pkHash the contract stored, which binds the cosmos address to the EVM address,
//   5. verifies the card signatures.
// Any failure refuses to seal. A job whose meta carries no cards (jobs 1 and 2) is a LAB smoke job
// that was created with label-hash pins: the caller keeps the public LAB sample keys for it and says so.
import { keccak256, type Hex } from 'viem';
import type { SealRecipient } from './seal';

export interface CardPin { address: string; evm: string; sha256: string }
export interface JobMeta { cards?: CardPin[]; employerCard?: { address: string; evm?: string; sha256?: string; x25519?: string; kind?: string }; label?: string }

export interface RecipientDeps {
  fetchCard: (address: string, expectedSha256: string) => Promise<unknown>;
  verifyCard: (card: unknown, address: string, pinnedKemHash: Hex) => Promise<SealRecipient>;
  fetchPqPublicKey: (address: string) => Promise<Uint8Array>;
}

export function parseMeta(metaHex: Hex): JobMeta | null {
  try {
    const bytes = Uint8Array.from(Buffer.from(metaHex.slice(2), 'hex'));
    const j = JSON.parse(new TextDecoder().decode(bytes)) as JobMeta;
    return j && typeof j === 'object' ? j : null;
  } catch {
    return null;
  }
}

/**
 * Decide from the JobCreated log what a job seals to. Returns the verified meta for a real-keys job,
 * null ONLY for a LAB job (log found, meta bytes hash to the on-chain metaHash, JSON parsed, no `cards` field at all).
 * Anything else throws, so a missing log, an empty RPC answer, junk meta or partial cards never fall back to demo keys.
 */
export function classifyMeta(metaHex: Hex | undefined, metaHash: Hex, panel: readonly string[]): JobMeta | null {
  if (!metaHex || metaHex === '0x') throw new Error('The job creation event could not be read from the chain. Refusing to seal.');
  if (keccak256(metaHex).toLowerCase() !== metaHash.toLowerCase()) throw new Error('The job meta does not match the metaHash stored on chain. Refusing to seal.');
  const meta = parseMeta(metaHex);
  if (!meta) throw new Error('The job meta could not be parsed. Refusing to seal.');
  if (!('cards' in meta)) return null;
  if (!hasRealKeys(meta, panel)) throw new Error('The job meta pins cards for only part of the panel. Refusing to seal.');
  return meta;
}

/** true when the meta pins real recipient cards for the whole panel. */
export const hasRealKeys = (meta: JobMeta | null, panel: readonly string[]) =>
  !!meta?.cards && panel.every((p) => meta.cards!.some((c) => c.evm?.toLowerCase() === p.toLowerCase()));

export async function resolveRecipients(
  input: { meta: JobMeta; panel: readonly string[]; panelKemHash: readonly Hex[]; panelPkHash: readonly Hex[] },
  deps: RecipientDeps,
): Promise<SealRecipient[]> {
  const out: SealRecipient[] = [];
  for (let i = 0; i < input.panel.length; i++) {
    const evm = input.panel[i];
    const pin = input.meta.cards?.find((c) => c.evm?.toLowerCase() === evm.toLowerCase());
    if (!pin) throw new Error(`No recipient card is pinned for panel member ${evm}. Refusing to seal.`);
    const pk = await deps.fetchPqPublicKey(pin.address);
    if (keccak256(pk).toLowerCase() !== input.panelPkHash[i].toLowerCase()) {
      throw new Error(`The ML-DSA key registered for ${pin.address} is not the key the contract stored for ${evm}. Refusing to seal.`);
    }
    const card = await deps.fetchCard(pin.address, pin.sha256);
    out.push(await deps.verifyCard(card, pin.address, input.panelKemHash[i]));
  }
  if (out.length === 0) throw new Error('Refusing to seal: no verified recipients.');
  return out;
}

/** viem returns getJob as a NAMED object; older callers index by position. Accept both, never guess. */
export function jobFields(job: unknown): { createdBlock: bigint; metaHash: Hex } {
  const j = job as Record<string | number, unknown>;
  const createdBlock = (j?.createdBlock ?? j?.[14]) as bigint | undefined;
  const metaHash = (j?.metaHash ?? j?.[12]) as Hex | undefined;
  if (typeof createdBlock !== 'bigint') throw new Error('The job creation block could not be read from the chain. Refusing to seal.');
  if (typeof metaHash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(metaHash)) throw new Error('The job metaHash could not be read from the chain. Refusing to seal.');
  return { createdBlock, metaHash };
}

/** Network side: read the job, its meta and the pins from the chain. Returns null for a LAB smoke job. */
export async function loadLiveRecipients(jobId: bigint): Promise<SealRecipient[] | null> {
  const [{ readJob, pub }, { fetchCard, verifyCard, fetchPqPublicKey }, { contractAddress }, { COLDREAD_ABI }] = await Promise.all([
    import('./chain'), import('./seal'), import('./config'), import('./contract'),
  ]);
  const { job, panel } = await readJob(jobId);
  const { createdBlock, metaHash } = jobFields(job);
  const logs = await pub.getLogs({
    address: contractAddress as Hex,
    event: COLDREAD_ABI.find((x: { type: string; name?: string }) => x.type === 'event' && x.name === 'JobCreated') as never,
    args: { jobId } as never,
    fromBlock: createdBlock,
    toBlock: createdBlock,
  });
  const addrs = [...(panel[0] as readonly string[])];
  const meta = classifyMeta((logs[0] as unknown as { args?: { meta?: Hex } } | undefined)?.args?.meta, metaHash, addrs);
  if (!meta) return null;
  return resolveRecipients(
    { meta, panel: addrs, panelKemHash: [...(panel[2] as readonly Hex[])], panelPkHash: [...(panel[1] as readonly Hex[])] },
    { fetchCard: fetchCard as RecipientDeps['fetchCard'], verifyCard: verifyCard as RecipientDeps['verifyCard'], fetchPqPublicKey },
  );
}

/** The newest job whose meta pins real recipient cards (null when none, or when the chain cannot be read). */
export async function findRealKeysJob(): Promise<bigint | null> {
  const { nextJobId } = await import('./chain');
  const last = await nextJobId();
  for (let id = last; id >= 1n && id > last - 12n; id--) {
    try {
      const r = await loadLiveRecipients(id);
      if (r) return id;
    } catch {
      // a job whose pins do not verify is not a usable real-keys job; keep looking
    }
  }
  return null;
}
