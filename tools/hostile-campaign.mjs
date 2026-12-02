// Hostile-call campaign against the live Coldread contract (read-only, keyless, free).
//
// Seeds are the contract's own accepted transactions that carry ML-DSA-87 signatures
// (job posts, applications, score commits, shortlists, releases, acks). Each attempt takes a
// seed, applies one hostile change to a signature or the sender, and replays it as an
// eth_call at the block just before the seed landed, so the hostile change is the only
// difference from a call the chain accepted. An oracle predicts the outcome; any mismatch is
// a violation and exits 1.
//
//   node tools/hostile-campaign.mjs [--n 600] [--seed 42] [--out evidence/campaign/latest.json]
//
// Nothing is signed or sent. Diana testnet only.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeFunctionData, encodeFunctionData, decodeErrorResult, getAddress, toHex, hexToBytes, bytesToHex } from 'viem';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const N = Number(arg('--n', 600));
let rng = Number(arg('--seed', Date.now() % 2 ** 31)) >>> 0;
const RNG_SEED = rng;
const OUT = arg('--out', join(root, 'evidence', 'campaign', 'latest.json'));
const RPC = process.env.COLDREAD_EVM_RPC ?? 'https://evm-testnet.qore.host';
const abi = JSON.parse(readFileSync(join(root, 'contracts', 'deployments', 'abi.json'), 'utf8'));
const CONTRACT = JSON.parse(readFileSync(join(root, 'evidence', 'ledger.json'), 'utf8')).contract.toLowerCase();
const SIG_LEN = 4627;

const rand = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 2 ** 32; };
const pick = (a) => a[Math.floor(rand() * a.length)];
const randBytes = (n) => bytesToHex(Uint8Array.from({ length: n }, () => Math.floor(rand() * 256)));
const randAddr = () => getAddress(randBytes(20));
let id = 0;
async function rpc(method, params) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
      return await r.json();
    } catch (e) { if (i === 3) throw e; await new Promise((s) => setTimeout(s, 500 * (i + 1))); }
  }
}

// ---- seeds -------------------------------------------------------------------------------
function recordedHashes() {
  const hs = new Set();
  const scan = (q) => { for (const m of readFileSync(q, 'utf8').matchAll(/0x[0-9a-fA-F]{64}/g)) hs.add(m[0].toLowerCase()); };
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const q = join(d, f.name); if (f.isDirectory()) { if (!['campaign', 'ciphertexts', 'screenshots'].includes(f.name)) walk(q); } else if (/\.(json|md|txt)$/.test(f.name)) scan(q); } };
  walk(join(root, 'evidence')); walk(join(root, 'docs'));
  if (existsSync(join(root, 'README.md'))) scan(join(root, 'README.md'));
  return [...hs];
}
// Every path to a 4627-byte `bytes` value inside the decoded args (also inside arrays/tuples).
function sigPaths(v, path = []) {
  if (typeof v === 'string' && v.startsWith('0x') && (v.length - 2) / 2 === SIG_LEN) return [path];
  if (Array.isArray(v)) return v.flatMap((x, i) => sigPaths(x, [...path, i]));
  if (v && typeof v === 'object') return Object.keys(v).flatMap((k) => sigPaths(v[k], [...path, k]));
  return [];
}
const getAt = (v, p) => p.reduce((o, k) => o[k], v);
const clone = (v) => (Array.isArray(v) ? v.map(clone) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) : v);
function setAt(v, p, x) { const c = clone(v); let o = c; for (const k of p.slice(0, -1)) o = o[k]; o[p[p.length - 1]] = x; return c; }

async function loadSeeds() {
  const seeds = [];
  const hs = recordedHashes();
  for (let i = 0; i < hs.length; i += 8) {
    await Promise.all(hs.slice(i, i + 8).map(async (h) => {
      const tx = (await rpc('eth_getTransactionByHash', [h]))?.result;
      if (!tx || tx.to?.toLowerCase() !== CONTRACT) return;
      const rc = (await rpc('eth_getTransactionReceipt', [h]))?.result;
      if (!rc || rc.status !== '0x1') return;
      let d; try { d = decodeFunctionData({ abi, data: tx.input }); } catch { return; }
      const paths = sigPaths(d.args);
      if (!paths.length) return;
      seeds.push({ hash: h, from: tx.from, block: Number(tx.blockNumber), fn: d.functionName, args: d.args, paths });
    }));
  }
  return seeds;
}

async function outcome(from, data, block) {
  const r = await rpc('eth_call', [{ from, to: CONTRACT, data }, typeof block === 'number' ? toHex(block) : block]);
  if (r.result !== undefined) return 'success';
  const raw = r.error?.data;
  if (typeof raw === 'string' && raw.length >= 10) { try { return decodeErrorResult({ abi, data: raw }).errorName; } catch { return `unknown:${raw.slice(0, 10)}`; } }
  return `revert:${r.error?.message ?? 'no data'}`.slice(0, 80);
}

// ---- hostile changes and what they must produce ----------------------------------------------
const flipBit = (hex) => { const b = hexToBytes(hex); const i = Math.floor(rand() * b.length); b[i] ^= 1 << Math.floor(rand() * 8); return bytesToHex(b); };
const SIG_REFUSED = (got) => got === 'BadSignature';
const CHANGES = {
  'control: the recorded call, unchanged': (s) => ({ args: s.args, ok: (g) => g === 'success' }),
  'control: the same call sent by a stranger': (s) => ({ args: s.args, from: randAddr(), ok: (g) => g === 'success' }),
  'one bit flipped in an ML-DSA-87 signature': (s) => { const p = pick(s.paths); return { args: setAt(s.args, p, flipBit(getAt(s.args, p))), ok: SIG_REFUSED }; },
  'a 65-byte classical signature instead': (s) => ({ args: setAt(s.args, pick(s.paths), randBytes(65)), ok: SIG_REFUSED }),
  'a signature one byte short': (s) => { const p = pick(s.paths); return { args: setAt(s.args, p, getAt(s.args, p).slice(0, -2)), ok: SIG_REFUSED }; },
  'random bytes of the right length': (s) => ({ args: setAt(s.args, pick(s.paths), randBytes(SIG_LEN)), ok: SIG_REFUSED }),
  'a valid signature from another accepted call': (s, seeds) => {
    const mine = new Set(s.paths.map((p) => getAt(s.args, p)));
    const other = seeds.flatMap((x) => x.paths.map((p) => getAt(x.args, p))).filter((g) => !mine.has(g));
    if (!other.length) return null;
    return { args: setAt(s.args, pick(s.paths), pick(other)), ok: SIG_REFUSED };
  },
  'the recorded call replayed today': (s) => ({ args: s.args, block: 'latest', ok: (g) => g !== 'success' }),
};

// ---- run ---------------------------------------------------------------------------------
const seeds = await loadSeeds();
if (!seeds.length) { console.error('no accepted signed calls found'); process.exit(2); }
const head = Number((await rpc('eth_blockNumber', [])).result);
const byKind = {}; const violations = []; let done = 0;
async function attempt() {
  const s = pick(seeds); const name = pick(Object.keys(CHANGES));
  const plan = CHANGES[name](s, seeds); if (!plan) return;
  const data = encodeFunctionData({ abi, functionName: s.fn, args: plan.args });
  const got = await outcome(plan.from ?? s.from, data, plan.block ?? s.block - 1);
  const key = `${s.fn}: ${name}`;
  byKind[key] ??= { runs: 0, asPredicted: 0, outcomes: {} };
  byKind[key].runs++; byKind[key].outcomes[got] = (byKind[key].outcomes[got] ?? 0) + 1;
  if (plan.ok(got)) byKind[key].asPredicted++; else violations.push({ kind: key, seed: s.hash, got });
  done++;
}
for (let i = 0; i < N; i += 4) await Promise.all(Array.from({ length: Math.min(4, N - i) }, attempt));
const isControl = (k) => k.includes('control');
const hostile = Object.entries(byKind).filter(([k]) => !isControl(k)).reduce((n, [, v]) => n + v.runs, 0);
const hostileAccepted = Object.entries(byKind).filter(([k]) => !isControl(k)).reduce((n, [, v]) => n + (v.outcomes.success ?? 0), 0);
const report = {
  what: 'Hostile-call campaign against the live Coldread contract: accepted ML-DSA-87-signed calls replayed with one hostile change each, as free eth_calls at the block before the original landed.',
  contract: CONTRACT, chainId: 9800, rpc: RPC, headAtStart: head, ranAt: new Date().toISOString(), rngSeed: RNG_SEED,
  seeds: seeds.map((s) => ({ hash: s.hash, fn: s.fn, block: s.block, signatures: s.paths.length })),
  attempts: done, hostile, hostileAccepted, controls: done - hostile, asPredicted: done - violations.length, violations, byKind,
  reproduce: `node tools/hostile-campaign.mjs --n ${N} --seed ${RNG_SEED}`,
};
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(report, null, 1) + '\n');
const fns = [...new Set(seeds.map((s) => s.fn))];
console.log(`${done} calls (${hostile} hostile, ${done - hostile} controls) on ${seeds.length} accepted calls (${fns.join(', ')}); as predicted: ${done - violations.length}; hostile accepted: ${hostileAccepted}`);
for (const [k, v] of Object.entries(byKind).sort()) console.log(`  ${v.asPredicted}/${v.runs}  ${k}  ${JSON.stringify(v.outcomes)}`);
if (violations.length) { console.log('VIOLATIONS', JSON.stringify(violations.slice(0, 5))); process.exit(1); }
