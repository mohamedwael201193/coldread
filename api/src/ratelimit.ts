// Rate limiting: IPs are only ever hashed with a random per-UTC-day salt.
// The salt lives in KV (Upstash) with a 24 h TTL when configured, otherwise in
// process memory; only counters survive. Raw IPs are never stored or logged.
import { createHash, randomBytes } from "node:crypto";
import { config, hasKv } from "./config.js";

export function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

export function hashIp(ip: string, salt: string): string {
  return createHash("sha256").update(`${salt}|${ip}`).digest("hex");
}

async function kvGet(key: string): Promise<string | null> {
  if (!hasKv()) return null;
  const res = await fetch(`${config.upstashUrl}/get/${encodeURIComponent(key)}`, {
    headers: { Authorization: `Bearer ${config.upstashToken}` },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { result?: string | null };
  return data.result ?? null;
}

async function kvSet(key: string, value: string, ttlSeconds: number): Promise<void> {
  if (!hasKv()) return;
  await fetch(`${config.upstashUrl}/set/${encodeURIComponent(key)}/${encodeURIComponent(value)}?EX=${ttlSeconds}`, {
    headers: { Authorization: `Bearer ${config.upstashToken}` },
  });
}

async function kvIncr(key: string): Promise<number> {
  if (!hasKv()) return -1;
  const res = await fetch(`${config.upstashUrl}/incr/${encodeURIComponent(key)}`, {
    headers: { Authorization: `Bearer ${config.upstashToken}` },
  });
  if (!res.ok) return -1;
  const data = (await res.json()) as { result?: number };
  return data.result ?? -1;
}

const memSalts = new Map<string, string>();
const memCounters = new Map<string, number>();

export async function dailySalt(): Promise<string> {
  const day = utcDay();
  const key = `coldread:salt:${day}`;
  const fromKv = await kvGet(key);
  if (fromKv) return fromKv;
  const mem = memSalts.get(day);
  if (mem) return mem;
  const salt = randomBytes(16).toString("hex");
  memSalts.set(day, salt);
  await kvSet(key, salt, 24 * 3600);
  return salt;
}

/** Increment a daily counter for a hashed identity. Returns the new count. */
export async function dailyCount(kind: string, hashedId: string, limit: number): Promise<{ count: number; limited: boolean }> {
  const day = utcDay();
  const key = `coldread:count:${day}:${kind}:${hashedId}`;
  if (hasKv()) {
    const count = await kvIncr(key);
    if (count === 1) {
      // First hit today: set the TTL so the key expires with the day.
      await fetch(`${config.upstashUrl}/expire/${encodeURIComponent(key)}/86400`, {
        headers: { Authorization: `Bearer ${config.upstashToken}` },
      });
    }
    return { count, limited: count > limit };
  }
  const cur = (memCounters.get(key) ?? 0) + 1;
  memCounters.set(key, cur);
  return { count: cur, limited: cur > limit };
}

/** Global daily counter (funder cap). Returns {spent, limited}. */
export async function dailySpend(kind: string, amount: bigint): Promise<{ spent: bigint; limited: boolean }> {
  const day = utcDay();
  const key = `coldread:spend:${day}:${kind}`;
  if (hasKv()) {
    const res = await fetch(`${config.upstashUrl}/incrby/${encodeURIComponent(key)}/${amount.toString()}`, {
      headers: { Authorization: `Bearer ${config.upstashToken}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { result?: number };
      const spent = BigInt(data.result ?? 0);
      return { spent, limited: spent > config.funderDailyCapUqor };
    }
  }
  const cur = BigInt(memCounters.get(key) ?? 0) + amount;
  memCounters.set(key, Number(cur));
  return { spent: cur, limited: cur > config.funderDailyCapUqor };
}

/** Test hook: clear in-memory counters/salts. */
export function __resetRateLimitMemory(): void {
  memSalts.clear();
  memCounters.clear();
}
