// Structured logging: tx hashes and counts only. Never log request bodies,
// addresses beyond tx hashes, IPs, secrets, plaintext or KEM/ML-DSA material.
export type LogFields = Record<string, string | number | boolean | undefined>;

export function logInfo(event: string, fields: LogFields = {}): void {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ level: "info", event, ...fields }));
}

export function logWarn(event: string, fields: LogFields = {}): void {
  // eslint-disable-next-line no-console
  console.warn(JSON.stringify({ level: "warn", event, ...fields }));
}

export function logError(event: string, fields: LogFields = {}): void {
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ level: "error", event, ...fields }));
}
