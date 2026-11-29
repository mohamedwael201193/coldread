// Browser polyfill (must be the FIRST import in main.tsx): bip39 and a few
// lib call sites use Node's Buffer, which does not exist in browsers. The
// `buffer` package is the canonical browser implementation. It must run
// before any other app module evaluates, because some modules (e.g.
// Landing's HERO_BYTES) touch Buffer at module top level.
import { Buffer } from 'buffer';

if (typeof globalThis.Buffer === 'undefined') {
  (globalThis as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;
}
