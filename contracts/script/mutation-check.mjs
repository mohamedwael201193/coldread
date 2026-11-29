// Mutation check for Coldread (G7, plan 6.2.7): each mutation in
// mutations.json is applied (one exact string replacement), the named suite
// is run, and the file is restored. A mutation is KILLED if >=1 test in the
// suite fails. The accept-all mutation (M00) is run separately against the
// realcrypto profile and must fail >=10 real-crypto tests (plan 6.2.5).
// Results go to mutations-results.json; MUTATION.md summarises them.
//   node script/mutation-check.mjs [--only M01,M02] [--skip-accept-all]
// Run in the background — each mutation recompiles Coldread.sol with via_ir.
// Forge is run under `nice -n 10` so sibling builds are not starved.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";

const root = process.cwd();
const defs = JSON.parse(readFileSync("script/mutations.json", "utf8"));
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7)?.split(",") ?? null;
const skipAcceptAll = process.argv.includes("--skip-accept-all");

function runForge(args, profile) {
  const env = { ...process.env, PATH: `${process.env.HOME}/.foundry/bin:${process.env.PATH}` };
  if (profile) env.FOUNDRY_PROFILE = profile;
  const r = spawnSync("nice", ["-n", "10", "forge", ...args], { cwd: root, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return (r.stdout ?? "") + (r.stderr ?? "");
}

function countFails(out) {
  // Deduplicate: forge prints each failure once in the run and again in the
  // "Failing tests:" summary at the end.
  const fails = [...new Set([...out.matchAll(/\[FAIL[^\]]*\]\s+(\w+)\(\)/g)].map((m) => m[1]))];
  const passed = (out.match(/\[PASS\]/g) ?? []).length;
  return { fails, passed, failed: fails.length };
}

const results = [];
const list = defs.mutations.filter((m) => !only || only.includes(m.id));
for (const m of list) {
  const path = m.file;
  const orig = readFileSync(path, "utf8");
  const occurrences = orig.split(m.search).length - 1;
  if (occurrences !== 1) {
    console.log(`${m.id}: SKIP — search occurs ${occurrences}x (must be exactly 1): ${m.search.slice(0, 80)}`);
    results.push({ ...m, killed: false, skipped: `search occurs ${occurrences}x`, failedTests: [] });
    continue;
  }
  writeFileSync(path, orig.replace(m.search, m.replace));
  let res;
  try {
    const out = runForge(["test", "--match-contract", m.suite]);
    res = countFails(out);
  } finally {
    writeFileSync(path, orig);
  }
  const killed = res.failed > 0;
  console.log(`${m.id}: ${killed ? "KILLED" : "SURVIVED"} (${res.failed} failed, ${res.passed} passed in ${m.suite}) — ${m.what}`);
  if (!killed) console.log(`  !! SURVIVED: ${m.file}: ${m.search} -> ${m.replace}`);
  results.push({ ...m, killed, failedTests: res.fails, passedTests: res.passed });
}

// Accept-all (M00) against the real-crypto profile.
let acceptAll = null;
if (!skipAcceptAll) {
  const m = defs.acceptAll;
  const orig = readFileSync(m.file, "utf8");
  const occurrences = orig.split(m.search).length - 1;
  if (occurrences !== 1) {
    console.log(`M00: SKIP — search occurs ${occurrences}x`);
    acceptAll = { ...m, killed: false, skipped: `search occurs ${occurrences}x`, failedTests: [] };
  } else {
    writeFileSync(m.file, orig.replace(m.search, m.replace));
    let res;
    try {
      const out = runForge(["test"], "realcrypto");
      res = countFails(out);
    } finally {
      writeFileSync(m.file, orig);
    }
    console.log(`M00 (accept-all): ${res.failed} real-crypto tests failed, ${res.passed} passed`);
    console.log(`  failed: ${res.fails.join(", ")}`);
    acceptAll = { ...m, killed: res.failed >= 10, failedTests: res.fails, passedTests: res.passed };
  }
}

const killed = results.filter((r) => r.killed).length;
const survived = results.filter((r) => !r.killed && !r.skipped);
console.log(`\nmutations: ${killed}/${results.length} killed, ${survived.length} survived`);
if (acceptAll) console.log(`accept-all: ${acceptAll.failedTests.length} failed (needs >=10): ${acceptAll.killed ? "PASS" : "FAIL"}`);
writeFileSync("mutations-results.json", JSON.stringify({ runAt: new Date().toISOString(), results, acceptAll }, null, 2));
const ok = survived.length === 0 && (!acceptAll || acceptAll.killed);
process.exit(ok ? 0 : 1);
