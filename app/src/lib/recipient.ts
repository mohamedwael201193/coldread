// Browser account path (adapted from our own earlier project Pocket Drop,
// built during the same event): derive the secp + ML-DSA account from a
// master, register the ML-DSA-87 key with proof of possession, open a
// scoped EVM window for self-relay. The ONLY native message this file can
// build is MsgRegisterPQCKeyV2 (checked by nativeTx.assertNativeTxAllowed
// before signing); KEM registration is CLI-only and never appears here.
import { EthNativeSigner, buildRegisterPqcKeyMsg, getNetwork, signProofOfPossession, unifiedAccountFromSeed } from '@qorechain/sdk';
import { evmWindowStatus } from '@qorechain/evm';
import { mldsa } from '@qorechain/pqc';
import { StargateClient } from '@cosmjs/stargate';
import { keccak256, type Address, type Hex } from 'viem';
import { COSMOS_CHAIN_ID, COSMOS_REST, COSMOS_RPC } from './config';
import { keyStatus as chainKeyStatus } from './chain';
import { pqMessage } from './digests';
import { bytesToHex, hexToBytes } from './identity';
import { keyMaterial } from './keyderive';
import { assertNativeTxAllowed } from './nativeTx';

const net = getNetwork('testnet');
if (net.chainId !== COSMOS_CHAIN_ID) throw new Error('testnet only');

export type RecipientAccount = Awaited<ReturnType<typeof unifiedAccountFromSeed>>;

/** Account for a master: v2 domain-separated secp + ML-DSA leaves. */
export async function deriveFromMaster(master: Uint8Array): Promise<RecipientAccount> {
  const { secp, pqcSecret } = keyMaterial(master, 0n);
  return unifiedAccountFromSeed(secp, { pqcSecret });
}

/** Account from a 24-word BIP-39 mnemonic (reviewer / employer key load). */
export async function deriveFromMnemonic(mnemonic: string): Promise<RecipientAccount> {
  const { deriveUnifiedAccount } = await import('@qorechain/sdk');
  return deriveUnifiedAccount(mnemonic, 0);
}

async function seqOf(addr: string) {
  const r = await fetch(`${COSMOS_REST}/cosmos/auth/v1beta1/accounts/${addr}`);
  if (r.status === 404) return { accountNumber: 0n, sequence: 0n };
  if (!r.ok) throw new Error(`REST account lookup failed (HTTP ${r.status})`);
  const j = (await r.json()) as { account?: { base_account?: { account_number?: string; sequence?: string }; account_number?: string; sequence?: string } };
  const a = j.account?.base_account ?? j.account ?? {};
  return { accountNumber: BigInt(a.account_number ?? 0), sequence: BigInt(a.sequence ?? 0) };
}

async function cosmosTx(acct: RecipientAccount, mode: 'classical' | 'hybrid', messages: { typeUrl: string; value: Uint8Array }[], fee: string, gas: string): Promise<string> {
  assertNativeTxAllowed(messages);
  const s = await seqOf(acct.cosmos);
  const signer = new EthNativeSigner(acct, { signMode: mode, rest: COSMOS_REST });
  const params: Record<string, unknown> = {
    chainId: net.chainId,
    accountNumber: s.accountNumber,
    sequence: s.sequence,
    fee: { amount: [{ denom: 'uqor', amount: fee }], gas },
    messages,
  };
  if (mode === 'hybrid') params.signBytesVersion = await signer.resolveSignBytesVersion(net.chainId);
  const signed = signer.sign(params as never);
  const client = await StargateClient.connect(COSMOS_RPC);
  try {
    const res = await client.broadcastTx(signed.txRawBytes, 60_000, 1000);
    if (res.code !== 0) throw new Error(`tx ${res.transactionHash} failed (code ${res.code}): ${res.rawLog}`);
    return res.transactionHash;
  } finally {
    client.disconnect();
  }
}

export const keyStatus = (evm: Address) => chainKeyStatus(evm);

/** Register the ML-DSA-87 key with proof of possession (classical-signed). Read pqcKeyStatus first and never send it twice. */
export async function registerKey(acct: RecipientAccount): Promise<string> {
  const st = await keyStatus(acct.evm as Address);
  if (st.registered) throw new Error('Key already registered — refusing to send it twice.');
  const pop = signProofOfPossession({ chainId: net.chainId, account: acct.cosmos, keypair: acct.pqc });
  const msg = buildRegisterPqcKeyMsg(acct.cosmos, {
    pqcKeypair: acct.pqc,
    ecdsaPubkey: hexToBytes(acct.publicKey as Hex),
    proofOfPossession: pop,
  });
  const hash = await cosmosTx(acct, 'classical', [msg as { typeUrl: string; value: Uint8Array }], '60000', '400000');
  const after = await keyStatus(acct.evm as Address);
  if (!(after.registered && after.possessionProven)) throw new Error('Key registered but possession is not proven yet.');
  return hash;
}

export async function windowState(acct: RecipientAccount) {
  try {
    const w = await evmWindowStatus({ rest: COSMOS_REST, address: acct.cosmos });
    return { live: !!w.live, remainingTxs: w.remainingTxs, remainingValue: w.remainingValue, allowedTargets: w.allowedTargets as Address[] };
  } catch {
    return { live: false, remainingTxs: 0n, remainingValue: 0n, allowedTargets: [] as Address[] };
  }
}

// NOTE: the app never opens an EVM window. Self-relay (a window scoped to
// the contract) is the CLI tool's job (tools/relay.mjs): the plan's native
// allowlist permits exactly one native message in this app, the PQ key
// registration, and a window-open message would violate it. Every EVM call
// from the app goes through /api/tx (the relayer) instead.

/** Sign a Coldread digest with an ML-DSA key over the QoreX-compatible message bytes.
 * `secretKey` must be the FULL 4,896-byte ML-DSA-87 secret key of the
 * REGISTERED account key, i.e. `(await deriveFromMaster(master)).pqc.secretKey`. A key from
 * `mldsa.keygen(pqcSecret)` is a different key and fails on chain. The 32-byte seed throws a clear error. */
export async function signDigest(secretKey: Uint8Array, digest: Hex): Promise<Hex> {
  if (secretKey.length !== 4896) {
    throw new Error(
      `signDigest needs the full 4,896-byte ML-DSA-87 secret key (got ${secretKey.length} bytes). Use deriveFromMaster(master).pqc.secretKey — the 32-byte seed is not a signing key.`,
    );
  }
  return bytesToHex(mldsa.sign(secretKey, pqMessage(digest)));
}

/** keccak256 of the 2,592-byte ML-DSA-87 public key (the pinned key hash). */
export const keyHashOf = (pk: Uint8Array): Hex => keccak256(pk);
