// API-side indexer: decoded event cache straight from chain logs.
// Response carries {fromBlock, toBlock, source:"chain"}. Used by
// GET /api/index/:jobId. Mirrors tools/indexer.mjs logic for the same job;
// the committed evidence/ledger.json remains the durable mirror.
import { parseEventLogs, type Hex } from "viem";
import { config } from "./config.js";
import { publicClient } from "./chain.js";
import { COLDREAD_ABI } from "./abi.js";

export interface IndexedEvent {
  eventName: string;
  blockNumber: string;
  transactionHash: Hex;
  logIndex: number;
  args: Record<string, unknown>;
}

export async function indexJobEvents(jobId: bigint, fromBlock: bigint, toBlock: bigint): Promise<{ fromBlock: string; toBlock: string; source: "chain"; jobId: string; events: IndexedEvent[] }> {
  const client = publicClient();
  const CHUNK = 2000n; // log-range chunk; PR-05 measures the real limit
  const events: IndexedEvent[] = [];
  let from = fromBlock;
  while (from <= toBlock) {
    const to = from + CHUNK - 1n > toBlock ? toBlock : from + CHUNK - 1n;
    const logs = await client.getLogs({
      address: config.contractAddress,
      fromBlock: from,
      toBlock: to,
    });
    const parsed = parseEventLogs({ abi: COLDREAD_ABI, logs, strict: false });
    for (const e of parsed) {
      const jobMatch = (e.args as Record<string, unknown>).jobId;
      if (jobMatch !== undefined && BigInt(String(jobMatch)) !== jobId) continue;
      events.push({
        eventName: e.eventName,
        blockNumber: e.blockNumber.toString(),
        transactionHash: e.transactionHash,
        logIndex: e.logIndex,
        args: JSON.parse(JSON.stringify(e.args, (_k, v) => (typeof v === "bigint" ? v.toString() : v))) as Record<string, unknown>,
      });
    }
    from = to + 1n;
  }
  return { fromBlock: fromBlock.toString(), toBlock: toBlock.toString(), source: "chain", jobId: jobId.toString(), events };
}
