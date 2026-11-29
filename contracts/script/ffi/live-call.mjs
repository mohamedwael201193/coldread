#!/usr/bin/env node
// Live eth_call bridge for the Foundry live suite (profile `live`).
// A Foundry fork CANNOT test QoreChain's custom precompiles (revm does not
// know 0x0a01/0x0a02, so they read as empty accounts and every call returns
// empty/false). This script calls the REAL Diana node instead, so the test
// asserts on genuine precompile behaviour. Read-only: a single eth_call,
// no transaction, no key, no funding.
//
//   node script/ffi/live-call.mjs <to0x> <data0x>
//     -> abi.encode(bool success, bytes returndata) as 0x hex
// On an RPC error the call reports success=false with empty returndata.
import { createPublicClient, http, defineChain, encodeAbiParameters } from 'viem';

const chain = defineChain({
  id: 9800,
  name: 'diana',
  nativeCurrency: { name: 'QOR', symbol: 'QOR', decimals: 18 },
  rpcUrls: { default: { http: ['https://evm-testnet.qore.host'] } },
});
const pub = createPublicClient({ chain, transport: http() });

const [to, data] = process.argv.slice(2);
let success = false;
let ret = '0x';
try {
  const r = await pub.call({ to, data });
  success = true;
  ret = r.data;
} catch {
  success = false;
  ret = '0x';
}
process.stdout.write(
  encodeAbiParameters(
    [{ type: 'bool' }, { type: 'bytes' }],
    [success, ret],
  ),
);
