// refill: top up RELAYER and FUNDER from the dedicated treasury account when
// either balance is under 3 QOR. The treasury holds a limited float and is
// NEVER the owner's main wallet. Run by .github/workflows/refill-relayer.yml.
// Secret: REFILL_SECRET (a secp private key hex) via env only.
import { TxClient, directSignerFromPrivateKey } from "@qorechain/sdk";
import { hexToBytes } from "viem";
import { COMET_RPC, REST_URL, log, requireEnv } from "./common.mjs";

const TOPUP_UQOR = 5_000_000n; // 5 QOR
const LOW_UQOR = 3_000_000n;

async function balance(qor1) {
  const res = await fetch(`${REST_URL}/cosmos/bank/v1beta1/balances/${qor1}`);
  const data = await res.json();
  const row = (data.balances ?? []).find((b) => b.denom === "uqor");
  return BigInt(row?.amount ?? "0");
}

async function main() {
  const relayerQor1 = requireEnv("RELAYER_QOR1");
  const funderQor1 = requireEnv("FUNDER_QOR1");
  const secret = requireEnv("REFILL_SECRET");
  const signer = await directSignerFromPrivateKey(hexToBytes(secret), "qor");
  const tx = await TxClient.connect({ rpcEndpoint: COMET_RPC, signer });
  for (const [role, addr] of [["relayer", relayerQor1], ["funder", funderQor1]]) {
    const bal = await balance(addr);
    log("refill-check", { role, balanceUqor: bal.toString() });
    if (bal < LOW_UQOR) {
      const res = await tx.bankSend(addr, [{ denom: "uqor", amount: TOPUP_UQOR.toString() }], { fee: "auto" });
      log("refill-sent", { role, txHash: res.transactionHash, amountUqor: TOPUP_UQOR.toString() });
    }
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
