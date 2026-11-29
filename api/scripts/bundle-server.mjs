// Bundle the long-running API server (Render) into one ESM file:
// api/dist/server.mjs. Same pattern as bundle-signer.mjs: esbuild bundles
// the TS entry + all handlers + viem + @qorechain deps. Run after
// bundle-signer.mjs (funder.ts imports the generated vendor bundle).
//   node scripts/bundle-server.mjs
import { build } from "esbuild";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const apiDir = join(here, "..");
mkdirSync(join(apiDir, "dist"), { recursive: true });

await build({
  entryPoints: [join(apiDir, "server.entry.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  outfile: join(apiDir, "dist", "server.mjs"),
  logLevel: "info",
  // CJS deps in the graph (ws via @cosmjs) call bare require() for Node
  // builtins at import time; esbuild's ESM output rejects dynamic require,
  // so provide a real one (standard createRequire banner). The identifier
  // MUST differ from bundle-signer.mjs's: the vendor bundle is inlined
  // into this bundle, so a shared name would be declared twice.
  banner: {
    js: "import { createRequire as __coldreadServerCreateRequire } from 'node:module'; const require = __coldreadServerCreateRequire(import.meta.url);",
  },
});
console.log("bundled api server -> dist/server.mjs");
