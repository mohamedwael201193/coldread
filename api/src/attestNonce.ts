// One-use nonces for attestations. A nonce is claimed with SET NX and a TTL,
// so the same signed text cannot be replayed inside its freshness window.
// Upstash when configured; a process-local map otherwise (correct on a single
// instance, which is what this service is). A KV failure is reported, never
// swallowed: the caller answers 503 rather than pretending it checked.
import { config, hasKv } from "./config.js";

const mem = new Map<string, number>();

export type NonceClaim = "fresh" | "replay";

const ttlFor = (ttlSeconds: number) => Math.max(60, Math.min(ttlSeconds, 24 * 3600));

export async function claimNonce(nonce: string, ttlSeconds: number): Promise<NonceClaim> {
  const ttl = ttlFor(ttlSeconds);
  const k = `coldread:attest-nonce:${nonce}`;
  const now = Date.now();

  // Drop expired memory entries so the map cannot grow without bound.
  mem.forEach((at, key) => {
    if (at + ttl * 1000 < now) mem.delete(key);
  });

  if (!hasKv()) {
    if (mem.has(k)) return "replay";
    mem.set(k, now);
    return "fresh";
  }

  const res = await fetch(`${config.upstashUrl}/set/${encodeURIComponent(k)}/1?EX=${ttl}&NX=1`, {
    headers: { Authorization: `Bearer ${config.upstashToken}` },
  });
  if (!res.ok) throw new Error(`nonce store unavailable (HTTP ${res.status})`);
  const body = (await res.json()) as { result?: string | null };
  if (body.result === "OK") {
    mem.set(k, now);
    return "fresh";
  }
  return "replay";
}
