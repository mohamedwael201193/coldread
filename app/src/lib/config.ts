import type { Chain } from 'viem';

const env = import.meta.env;
export const API_BASE: string = env.VITE_API_BASE || 'https://coldread-api.vercel.app';
export const EVM_RPC: string = env.VITE_EVM_RPC || 'https://evm-testnet.qore.host';
// CometBFT RPC and Cosmos REST go through the API's key-less CORS proxy (those hosts send no CORS headers).
export const COSMOS_RPC = `${API_BASE}/api/rpc`;
export const COSMOS_REST = `${API_BASE}/api/rest`;
// Set by Builder 1 at deploy time (contracts/deployments/diana.json). Empty until then:
// the app runs in LAB/snapshot mode and says so on every screen.
export const COLDREAD_ADDRESS = (env.VITE_COLDREAD_ADDRESS || '') as `0x${string}` | '';
// Live-contract flags, derived from the env above with no chain import:
// Jobs/Status/Release read these without pulling viem (or the qore chunk)
// into the boot bundle. chain.ts re-exports them for its own callers.
export const deployed = COLDREAD_ADDRESS !== '';
export const contractAddress = COLDREAD_ADDRESS;
// The job open to outside applicants, and the job whose full round is on chain (both from QoreX wallets).
export const OPEN_JOB_ID: string = env.VITE_OPEN_JOB_ID || '20';
export const SHOWCASE_JOB_ID: string = env.VITE_SHOWCASE_JOB_ID || '19';
/** Jobs 1 to 18 are early smoke and test runs and job 22 is a labelled inbox-key check. They stay on chain and
 *  reachable by link, but the default jobs list hides them behind a toggle. */
export const isArchivedJob = (id: string | number): boolean => {
  const n = Number(id);
  return Number.isInteger(n) && ((n >= 1 && n <= 18) || n === 22);
};
export const CHAIN_ID = 9800;
export const COSMOS_CHAIN_ID = 'qorechain-diana';
export const EXPLORER = 'https://explore.qore.network';
// The standalone explorer defaults to Mainnet; with ?network=testnet it renders
// a Diana EVM 0x hash (status, block, gas, signature type), checked 2 Dec 2026.
// The Dashboard explorer reads the network from its own header toggle.
export const DASHBOARD_EXPLORER = 'https://dashboard.qorechain.io/explorer';
export const FAUCET_URL = 'https://dashboard.qorechain.io/faucet';
export const SOURCE_URL = 'https://github.com/mohamedwael201193/coldread';
export const TESTNET_BADGE = 'Testnet — Diana, no monetary value';

export const isEvmHash = (hash: string) => /^0x[0-9a-fA-F]{64}$/.test(hash);
export const explorerTxUrl = (hash: string) => `${EXPLORER}/tx/${hash}?network=testnet`;
export const txUrl = (hash: string) => (isEvmHash(hash) ? `/check/${hash}` : explorerTxUrl(hash));
export const addrUrl = (addr: string) => `${EXPLORER}/address/${addr}?network=testnet`;
export const dashTxUrl = (hash: string) => `${DASHBOARD_EXPLORER}/tx/${hash}`;

// Plain chain literal, NOT viem's defineChain(): defineChain is a runtime
// value import, so using it here pulled all of viem (and, through it, the
// 706 kB qore chunk) into the boot bundle — every module imports config.
// The literal is exactly defineChain's runtime result (formatters/fees/
// serializers undefined, no .extend — nothing in the repo calls extend),
// typed as Chain so a shape drift fails the build, not the deploy.
export const dianaChain: Chain = {
  id: CHAIN_ID,
  name: 'QoreChain Diana Testnet',
  nativeCurrency: { name: 'QOR', symbol: 'QOR', decimals: 18 },
  rpcUrls: { default: { http: [EVM_RPC] } },
  blockExplorers: { default: { name: 'Qore Explorer', url: EXPLORER } },
  testnet: true,
  formatters: undefined,
  fees: undefined,
  serializers: undefined,
};

// Protocol limits (Coldread.sol constants, RECORDED from the shipped contract).
export const LIMITS = {
  maxMetaBytes: 8 * 1024,
  maxSkillsEnvBytes: 16 * 1024,
  maxSkillsPlainBytes: 6_144,
  minIdCtBytes: 64,
  maxIdCtBytes: 10 * 1024,
  maxIdPlainBytes: 8_192,
  maxReleaseEnvBytes: 14 * 1024,
  maxScoresDocBytes: 32 * 1024,
  minPanel: 3,
  maxPanel: 5,
  maxShortlistCeiling: 10,
  maxApplicationsCeiling: 250,
} as const;

/** Notes shown under an on-chain job title that cannot be edited. */
export const TITLE_NOTES: Record<string, string> = {
  '21': 'This is the title exactly as stored on chain. A test script typed into a field that already held an example title, so two titles ran together ("Cut a 40-second product film" and "Edit a 60-second launch film"). Chain data cannot be edited; the job form now starts empty.',
};
