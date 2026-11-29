import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('vite/preload-helper')) return 'preload';
          if (!id.includes('/node_modules/')) return undefined;
          if (/\/node_modules\/(react|react-dom|react-router|react-router-dom|@remix-run\/router|scheduler)\//.test(id)) return 'react';
          if (/\/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion';
          // viem + the QoreChain stack share @noble/hashes and import each
          // other at module top level (viem's keccak init calls noble's
          // 64-bit split). Splitting them into two chunks caused a TDZ
          // crash at startup ("Cannot access 'Lo' before initialization"):
          // each chunk's top level ran before the other's consts existed.
          // They MUST live in one chunk so Rollup can order the statements.
          if (/\/node_modules\/(viem|@qorechain|@cosmjs|@scure|@noble|bip39)\//.test(id)) return 'qore';
          return undefined;
        },
      },
    },
  },
  test: { environment: 'node', include: ['test/**/*.test.ts'], testTimeout: 60_000 },
});
