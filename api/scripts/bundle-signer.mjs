// Bundle the funder signer (ESM-only @cosmjs/@qorechain deps) into one ESM
// file Vercel's Node runtime can load: api/src/vendor/funder-signer.mjs.
// Re-run after changing @qorechain/sdk: node scripts/bundle-signer.mjs
import { build } from "esbuild";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const apiDir = join(here, "..");

await build({
  entryPoints: [join(apiDir, "src", "funder-signer.entry.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  outfile: join(apiDir, "src", "vendor", "funder-signer.mjs"),
  logLevel: "info",
  // CJS deps in the graph (ws via @cosmjs) call bare require() for Node
  // builtins at import time; esbuild's ESM output rejects dynamic require,
  // so provide a real one (standard createRequire banner). Without this the
  // bundle throws on import (verified: "Dynamic require of events").
  banner: {
    js: "import { createRequire as __coldreadCreateRequire } from 'node:module'; const require = __coldreadCreateRequire(import.meta.url);",
  },
});
console.log("bundled funder signer -> src/vendor/funder-signer.mjs");
