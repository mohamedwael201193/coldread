// Export the Coldread ABI from the build artifact (the single source of
// truth) into api/src/abi.ts, and a JSON copy into
// contracts/deployments/abi.json. The sibling script scripts/export-abi.mjs
// then re-exports api/src/abi.ts to tools/lib/abi.json for the CLI tools.
// Run after every contract change (and after `forge build`):
//   node script/export-abi.mjs
// The generated api/src/abi.ts keeps the existing TS shape
// (`export const COLDREAD_ABI = [...] as const;`). The script prints the
// diff vs the previous api/src/abi.ts (added/removed/renamed functions) so
// a stale hand-written entry can never silently survive: `apply` was such
// a case — the contract's function is `submitApplication` (solc rejects
// `apply` as a reserved keyword), and the API/app ABIs listed `apply` plus
// public `jobs`/`apps` getters that do not exist (the mappings are internal;
// use `getJob`/`getApp`).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const contracts = join(here, "..");
const repo = join(contracts, "..");

const artPath = join(contracts, "out", "Coldread.sol", "Coldread.json");
if (!existsSync(artPath)) {
  console.error("build artifact missing — run `forge build` first:", artPath);
  process.exit(1);
}
const art = JSON.parse(readFileSync(artPath, "utf8"));
const abi = art.abi;

// Previous api ABI function names (for the diff summary only): match only
// top-level function entries (`type: "function"` followed by `name:`).
const apiAbiPath = join(repo, "api", "src", "abi.ts");
let prevNames = new Set();
if (existsSync(apiAbiPath)) {
  const prev = readFileSync(apiAbiPath, "utf8");
  for (const m of prev.matchAll(/type:\s*"function",\s*\n\s*name:\s*"(\w+)"/g)) prevNames.add(m[1]);
}

function fmtValue(v, indent) {
  if (Array.isArray(v)) {
    if (v.length === 0) return "[]";
    const items = v.map((x) => fmtValue(x, indent + 2));
    return `[\n${items.map((s) => " ".repeat(indent + 2) + s).join(",\n")}\n${" ".repeat(indent)}]`;
  }
  if (v && typeof v === "object") {
    const keys = Object.keys(v);
    const parts = keys.map((k) => `${k}: ${fmtValue(v[k], indent + 2)}`);
    return `{\n${parts.map((s) => " ".repeat(indent + 2) + s).join(",\n")}\n${" ".repeat(indent)}}`;
  }
  if (typeof v === "string") return JSON.stringify(v);
  return String(v);
}

// Keep solc's ABI entry key order (type, name, inputs, outputs,
// stateMutability / indexed) — the artifact already has it.
const entries = abi.map((e) => "  " + fmtValue(e, 2)).join(",\n");
const ts =
  `// Coldread contract ABI — GENERATED from the build artifact\n` +
  `// (contracts/out/Coldread.sol/Coldread.json) by\n` +
  `// contracts/script/export-abi.mjs. Do not edit by hand: regenerate after\n` +
  `// every contract change (forge build, then node script/export-abi.mjs,\n` +
  `// then node scripts/export-abi.mjs to re-export for tools/).\n` +
  `// Builder 1 (contracts) owns Coldread.sol; this file is its mirror.\n` +
  `// Function selectors / event topics are what the relayer allowlist and\n` +
  `// the indexer rely on.\n` +
  `export const COLDREAD_ABI = [\n${entries},\n] as const;\n`;

writeFileSync(apiAbiPath, ts);

const depDir = join(contracts, "deployments");
mkdirSync(depDir, { recursive: true });
writeFileSync(join(depDir, "abi.json"), JSON.stringify(abi, null, 2) + "\n");

const newNames = new Set(abi.filter((e) => e.type === "function").map((e) => e.name));
const added = [...newNames].filter((n) => !prevNames.has(n));
const removed = [...prevNames].filter((n) => !newNames.has(n));
console.log(`exported ABI (${abi.length} entries, ${newNames.size} functions) to api/src/abi.ts + contracts/deployments/abi.json`);
if (added.length) console.log("  functions added vs previous api ABI:", added.join(", "));
if (removed.length) console.log("  functions removed vs previous api ABI:", removed.join(", "));
