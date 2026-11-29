// Coverage gate for Coldread (G7): parses the lcov report and requires 100%
// lines, branches and functions for contracts/src/. Branches are
// approximate under via_ir --ir-minimum (see docs/PROBES.md PR-21) — the
// gate reports the numbers and exits 1 below 100% so a human can judge
// whether a shortfall is a real gap or an IR artifact.
//   FOUNDRY_PROFILE=coverage forge coverage --report lcov \
//     --no-match-coverage "test/|script/|test-real/|test-live/"
//   node script/coverage-gate.mjs [lcov.info]
import { readFileSync } from "node:fs";

const file = process.argv[2] ?? "lcov.info";
const text = readFileSync(file, "utf8");

// lcov format: SF:<path> ... LF:<lines found> LH:<lines hit>
// BRF:<branches found> BRH:<branches hit> FNF:<functions found> FNH:<functions hit>
// Only contracts/src/ counts (the gate is for the contract, not the harness).
const perFile = new Map();
let current = null;
for (const line of text.split("\n")) {
  if (line.startsWith("SF:")) {
    current = line.slice(3);
    if (!perFile.has(current)) perFile.set(current, { LF: 0, LH: 0, BRF: 0, BRH: 0, FNF: 0, FNH: 0 });
  } else if (current) {
    const m = line.match(/^(LF|LH|BRF|BRH|FNF|FNH):(\d+)$/);
    if (m) perFile.get(current)[m[1]] = Number(m[2]);
  }
}

let LF = 0, LH = 0, BRF = 0, BRH = 0, FNF = 0, FNH = 0;
for (const [path, v] of perFile) {
  if (!path.includes("contracts/src/") && !path.endsWith("/src/Coldread.sol") && !path.endsWith("/src/PqcLib.sol")) continue;
  LF += v.LF; LH += v.LH; BRF += v.BRF; BRH += v.BRH; FNF += v.FNF; FNH += v.FNH;
  const lp = v.LF ? ((v.LH / v.LF) * 100).toFixed(1) : "100.0";
  const bp = v.BRF ? ((v.BRH / v.BRF) * 100).toFixed(1) : "100.0";
  const fp = v.FNF ? ((v.FNH / v.FNF) * 100).toFixed(1) : "100.0";
  console.log(`${path}: lines ${v.LH}/${v.LF} (${lp}%), branches ${v.BRH}/${v.BRF} (${bp}%), functions ${v.FNH}/${v.FNF} (${fp}%)`);
}
const lp = LF ? (LH / LF) * 100 : 100;
const bp = BRF ? (BRH / BRF) * 100 : 100;
const fp = FNF ? (FNF === 0 ? 100 : (FNH / FNF) * 100) : 100;
console.log(`TOTAL src/: lines ${LH}/${LF} (${lp.toFixed(2)}%), branches ${BRH}/${BRF} (${bp.toFixed(2)}%), functions ${FNH}/${FNF} (${fp.toFixed(2)}%)`);
const ok = lp >= 100 && bp >= 100 && fp >= 100;
console.log(ok ? "coverage-gate: PASS (100% lines/branches/functions)" : "coverage-gate: FAIL (below 100%)");
process.exit(ok ? 0 : 1);
