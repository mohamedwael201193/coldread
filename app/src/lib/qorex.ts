// QoreX wallet (window.qorex.native): the employer connects their own wallet
// and signs a job attestation with it. Two things this file never does: hold
// a key, and verify a signature in the page. The API checks the signature
// against the ML-DSA-87 key the account has registered on chain, because a
// page can only prove what a client sent it (QoreChain's own dApp guide says
// the same: verify on the server).
//
// Detected by the method, not by a version: QoreX app 1.2.0 has
// signArbitrary but declares no capabilities array.
import { useEffect, useState } from 'react';
import { API_BASE, COSMOS_CHAIN_ID } from './config';

/** The signature object QoreX's signArbitrary returns (QoreSign message-v1). */
export interface QorexMessageSignature {
  signatureType: 'ml-dsa-87-hybrid' | 'secp256k1';
  classical: { keyType: string; publicKey: string; signature: string };
  pq?: { algorithmId: number; signature: string };
}

interface QorexNative {
  capabilities?: string[];
  enable: (chainId: string) => Promise<unknown>;
  getKey: (chainId: string) => Promise<{ bech32Address?: string; address?: string; algo?: string }>;
  signArbitrary: (chainId: string, address: string, message: string) => Promise<QorexMessageSignature>;
}

/** The injected provider, or undefined when QoreX is not in this browser. */
export function qorexNative(): QorexNative | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { qorex?: { native?: QorexNative } }).qorex?.native;
}

/**
 * The provider, re-read until it appears. QoreX injects window.qorex after the
 * page has started, so a single read at first render sees nothing on a fresh
 * load (found by a real-wallet test: 3 of 3 fresh loads of /employer). Poll
 * every 200 ms for 5 s, and read again on load, focus and visibility change.
 */
export function useQorexNative(): { native: QorexNative | undefined; searching: boolean } {
  const [native, setNative] = useState<QorexNative | undefined>(() => qorexNative());
  const [searching, setSearching] = useState(() => !qorexNative());
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const check = () => { const n = qorexNative(); if (n) setNative((cur) => cur ?? n); return !!n; };
    if (check()) { setSearching(false); return; }
    const started = Date.now();
    const timer = window.setInterval(() => {
      const found = check();
      if (found || Date.now() - started > 5000) { window.clearInterval(timer); setSearching(false); }
    }, 200);
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    window.addEventListener('load', check);
    window.addEventListener('focus', check);
    window.addEventListener('qorex#initialized', check);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('load', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('qorex#initialized', check);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  return { native, searching: searching && !native };
}

/** True when this build can sign a message. App 1.2.0 declares no capabilities. */
export function canSignMessage(native: QorexNative | undefined): boolean {
  if (!native) return false;
  return native.capabilities?.includes('signArbitrary') === true || typeof native.signArbitrary === 'function';
}

export interface QorexAccount {
  /** The qor1… address QoreX selected. */
  qor: string;
  /** The same account as a 0x address — one 20-byte account, two encodings. */
  evm: `0x${string}`;
  /** "secp256k1", or "ethsecp256k1" for a coin-60 account. */
  algo: string;
}

/**
 * Connect: one approval per site, and it reveals only the public address.
 * QoreX must be on the Diana testnet — a dApp cannot switch the network, so a
 * mainnet wallet gets a plain instruction instead of a broken call.
 */
export async function connectQorex(): Promise<QorexAccount> {
  const native = qorexNative();
  if (!native) throw new Error('QoreX is not in this browser, so there is no wallet to connect.');
  await native.enable(COSMOS_CHAIN_ID);
  const key = await native.getKey(COSMOS_CHAIN_ID);
  const qor = key?.bech32Address ?? key?.address ?? '';
  if (!/^qor1[0-9a-z]{38,}$/.test(qor)) {
    throw new Error('QoreX returned no qorechain-diana address. Switch QoreX to the Diana testnet, then connect again.');
  }
  // Same account bytes, EVM encoding: the SDK's own conversion, loaded on
  // demand so the crypto chunk stays out of the boot bundle.
  const { qorToEvm } = await import('@qorechain/sdk');
  return { qor, evm: qorToEvm(qor) as `0x${string}`, algo: key?.algo ?? 'secp256k1' };
}

/** The host this page is served from — the site the attestation is for. */
export function siteHost(): string {
  return typeof location === 'undefined' ? '' : location.host.toLowerCase();
}

/** 16 random bytes as hex: one attestation, one use. */
export function randomNonce(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/**
 * The exact text the wallet signs and the API verifies: one field per line, in
 * this order, nine lines. The server parses the same nine lines and checks
 * every one of them against the request and the chain, so the text has to say
 * what it is for — version, site, chain, employer, the job's two hashes, a
 * nonce and a time — not just what it is about.
 */
export function jobAttestation(a: {
  qor: string;
  paramsHash: string;
  metaHash: string;
  domain: string;
  nonce: string;
  issuedAt: string;
}): string {
  return [
    'Coldread job attestation',
    'version: 1',
    `domain: ${a.domain}`,
    `chain: ${COSMOS_CHAIN_ID}`,
    `employer: ${a.qor}`,
    `paramsHash: ${a.paramsHash}`,
    `metaHash: ${a.metaHash}`,
    `nonce: ${a.nonce}`,
    `issuedAt: ${a.issuedAt}`,
  ].join('\n');
}

/** Ask QoreX to sign the attestation. A refusal (code 4001) is a normal answer. */
export async function signAttestation(qor: string, message: string): Promise<QorexMessageSignature> {
  const native = qorexNative();
  if (!native) throw new Error('QoreX is not in this browser, so there is nothing to sign with.');
  if (!canSignMessage(native)) throw new Error('This QoreX build cannot sign a message (no signArbitrary).');
  return native.signArbitrary(COSMOS_CHAIN_ID, qor, message);
}

export type VerifyResult =
  | { ok: true; possessionProven: boolean; signatureType: string; pqPresent: boolean; hybridProven: boolean }
  | { ok: false; code: string; message: string };

/** Hand the signature to the API, which checks it against the on-chain key. */
export async function verifyAttestation(qor: string, message: string, signature: QorexMessageSignature): Promise<VerifyResult> {
  const res = await fetch(`${API_BASE}/api/qorex/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ signer: qor, message, signature }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    possessionProven?: boolean;
    signatureType?: string;
    pqPresent?: boolean;
    hybridProven?: boolean;
    error?: { code?: string; message?: string };
    code?: string;
    message?: string;
  };
  if (res.ok && body.ok) {
    return {
      ok: true,
      possessionProven: body.possessionProven === true,
      signatureType: String(body.signatureType ?? ''),
      pqPresent: body.pqPresent === true,
      hybridProven: body.hybridProven === true,
    };
  }
  return {
    ok: false,
    code: String(body.error?.code ?? body.code ?? `HTTP${res.status}`),
    message: String(body.error?.message ?? body.message ?? 'the API did not accept the signature'),
  };
}

/**
 * What may be claimed after a check. Only both halves checked is the strong
 * sentence; a classical-only signature is labelled as exactly that.
 */
export function attestationLabel(v: { possessionProven: boolean; hybridProven: boolean; signatureType: string }, signer: string): string {
  if (v.hybridProven) {
    return `Signature ${v.signatureType} verified against the key registered on chain for ${signer}: classical and post-quantum halves both proven, possession proven. The text carries this job's two hashes, this site, this chain and a one-use nonce, so it cannot be reused for another job or replayed.`;
  }
  return `Signature accepted on the classical half only (${v.signatureType}); the post-quantum half is not proven for ${signer}. That is a weaker statement than a hybrid attestation, and this page does not claim more.`;
}

/** A plain sentence for the codes a person can hit. */
export function explainVerifyFailure(code: string, message: string): string {
  if (code === 'KEY_NOT_REGISTERED') {
    return 'This QoreX account has no ML-DSA-87 key registered on chain yet. Send one transaction from QoreX first (the wallet registers the key on its first one), then sign again.';
  }
  if (code === 'ReplayedAttestation') {
    return 'This attestation was already used. Sign again to get a fresh one: each one carries a one-use nonce.';
  }
  if (code === 'AttestationDomain' || code === 'AttestationChain' || code === 'AttestationEmployer') {
    return `The attestation does not match this site, chain or signer (${code}), so nothing was accepted.`;
  }
  if (code === 'AttestationIssuedAt') {
    return 'The attestation is older than its ten-minute window. Sign again: the page stamps a fresh time each time.';
  }
  if (code === 'NonceStoreUnavailable') {
    return 'The replay guard is unavailable, so nothing was accepted. Try again in a moment.';
  }
  if (code === 'KEY_MISMATCH' || code === 'CLASSICAL_SIGNATURE_INVALID' || code === 'PQ_SIGNATURE_INVALID') {
    return `The signature does not verify against the key registered on chain (${code}). Nothing was recorded.`;
  }
  return `${code}: ${message}`;
}
