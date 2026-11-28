// Zod validation for every API body. No plaintext-bearing body is accepted:
// /api/tx takes opaque calldata only, /api/fund takes addresses + PoW fields,
// /api/panel/sig takes a digest + a signature (public data).
import { z } from "zod";

export const hexSchema = z.string().regex(/^0x[0-9a-fA-F]*$/, "must be 0x hex");
export const bytes32Schema = z.string().regex(/^0x[0-9a-fA-F]{64}$/, "must be bytes32");
export const addressSchema = z
  .string()
  .regex(/^(0x[0-9a-fA-F]{40}|qor1[0-9a-z]{38,})$/, "must be a 0x or qor1 address");

export const fundBodySchema = z.object({
  address: addressSchema,
  jobId: z.union([z.number().int().nonnegative(), z.string().regex(/^\d+$/)]),
  challenge: z.string().min(16).max(256),
  nonce: z.string().regex(/^\d+$/).max(30),
});

export const txBodySchema = z.object({
  data: hexSchema.max(2 + 48 * 1024 * 2, "calldata over 48 KB"),
});

export const panelSigBodySchema = z.object({
  jobId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  memberIdx: z.number().int().min(0).max(4),
  digest: bytes32Schema,
  sigDeadline: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  signature: z.string().regex(/^0x[0-9a-fA-F]{9254}$/, "signature must be 4627 bytes"),
});

export const statusBodySchema = z.object({
  windowLive: z.boolean(),
  relayerBalanceUqor: z.string().regex(/^\d+$/),
  funderBalanceUqor: z.string().regex(/^\d+$/),
  lastBlock: z.string().regex(/^\d+$/),
  reverify: z.object({ passed: z.number().int().nonnegative(), failed: z.number().int().nonnegative() }),
  note: z.string().max(500).optional(),
});

export type FundBody = z.infer<typeof fundBodySchema>;
export type TxBody = z.infer<typeof txBodySchema>;
export type PanelSigBody = z.infer<typeof panelSigBodySchema>;
