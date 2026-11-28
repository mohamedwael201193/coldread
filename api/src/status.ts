// Watch status store for GET/POST /api/status. POST requires STATUS_HMAC.
// The watch workflow posts the last reverify summary; GET serves it LIVE.
// KV-backed when configured, in-memory otherwise.
import { createHmac, timingSafeEqual } from "node:crypto";
import { config, hasKv } from "./config.js";

export interface WatchStatus {
  updatedAt: string;
  windowLive: boolean;
  relayerBalanceUqor: string;
  funderBalanceUqor: string;
  lastBlock: string;
  reverify: { passed: number; failed: number };
  note?: string;
}

const KEY = "coldread:watch-status";
let memStatus: WatchStatus | null = null;

export function verifyStatusHmac(secret: string, bodyText: string, signature: string): boolean {
  const expected = createHmac("sha256", secret).update(bodyText).digest("hex");
  try {
    const a = Buffer.from(signature, "hex");
    const b = Buffer.from(expected, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function getWatchStatus(): Promise<WatchStatus | null> {
  if (hasKv()) {
    const res = await fetch(`${config.upstashUrl}/get/${encodeURIComponent(KEY)}`, {
      headers: { Authorization: `Bearer ${config.upstashToken}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { result?: string | null };
      if (data.result) {
        try {
          return JSON.parse(data.result) as WatchStatus;
        } catch {
          return null;
        }
      }
    }
    return null;
  }
  return memStatus;
}

export async function setWatchStatus(s: WatchStatus): Promise<void> {
  memStatus = s;
  if (hasKv()) {
    await fetch(`${config.upstashUrl}/set/${encodeURIComponent(KEY)}/${encodeURIComponent(JSON.stringify(s))}`, {
      headers: { Authorization: `Bearer ${config.upstashToken}` },
    });
  }
}

export function __resetWatchMemory(): void {
  memStatus = null;
}
