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
});
console.log("bundled funder signer -> src/vendor/funder-signer.mjs");
