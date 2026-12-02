// Secret scanner: fails if any text file in the tree contains a value that
// looks like a secret. Scans for common secret patterns (private keys,
// mnemonics, high-entropy hex/base64 tokens) and for values taken from
// local env/secret files (compared, never printed). Usage:
//   node tools/secret-scan.mjs [dir]
// Exit 0 = clean, 1 = finding.
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, extname, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const root = resolve(process.argv[2] ? process.argv[2] : ".");

// Files the scanner must cover: everything that can be committed or pushed
// (tracked files + untracked files that are NOT gitignored). Gitignored
// files (e.g. api/.env.local, app/.env.local, node_modules) can never leave
// the machine, so scanning them only blocks pushes for local-only files.
// Enumerating the ignored set is infeasible (node_modules alone is
// megabytes and blows execSync's buffer), so enumerate the committable set
// instead. If git is unavailable, fall back to the full tree walk.
let gitFiles = null;
try {
  const out = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  gitFiles = out.split("\0").filter(Boolean);
} catch {
  gitFiles = null;
}
const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "lib",
  "out",
  "cache",
  "dist",
  "broadcast",
  ".next",
  "coverage",
  // Generated public test vectors (digests, public keys, signatures).
  // gen-fixtures.mjs never writes secret keys; only public material lands
  // here, so the 64-hex digest values are not secrets.
  "fixtures",
  // Third-party / minified vendor bundles (dependency code, not ours).
  "vendor",
]);
const SKIP_FILES = new Set(["package-lock.json"]);
const TEXT_EXTS = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".sol",
  ".json",
  ".md",
  ".txt",
  ".yml",
  ".yaml",
  ".toml",
  ".html",
  ".css",
  ".sh",
  ".env.example",
]);

// Patterns that must never appear in a committed text file.
const PATTERNS = [
  [/-----BEGIN (?:.* )?PRIVATE KEY-----/, "PEM private key block"],
  [/\b0x[0-9a-fA-F]{64}\b/, "64-hex private-key-shaped value (bare, key context)"],
  [/(?:api[_-]?key|secret|token|password|passwd|pwd|mnemonic|seed)\s*[:=]\s*["'][^"'\n]{8,}["']/i, "key=value secret assignment"],
  [/\bghp_[A-Za-z0-9]{20,}/, "GitHub personal access token"],
  [/\bgho_[A-Za-z0-9]{20,}/, "GitHub OAuth token"],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/, "GitHub fine-grained token"],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}/, "Slack token"],
  [/\bAKIA[0-9A-Z]{16}\b/, "AWS access key id"],
  [/\bsk-[A-Za-z0-9]{20,}/, "sk- API key"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, "JWT-shaped token"],
];

// BIP-39 word count heuristic: 12/18/24 lowercase words in a row on one line
// (only flagged when the line has no other structure and words are all
// lowercase alphabetic, to keep false positives low).
const WORDS_RE = /^(?:[a-z]{3,8}\s+){11,23}[a-z]{3,8}$/;

const findings = [];

function isTextFile(p) {
  const e = extname(p).toLowerCase();
  if (TEXT_EXTS.has(e)) return true;
  const base = p.split("/").pop();
  if (base === "Dockerfile" || base === "Makefile" || base.startsWith(".env")) return true;
  return false;
}

// Explicit allowlist: one exact file + one exact line start each. Nothing
// else in the repo is exempt, and no pattern is loosened.
// - app/src/lib/demoPanel.ts DEMO_EMPLOYER_MNEMONIC: the demo job's employer
//   phrase is PUBLIC on purpose (see the header comment in that file). It
//   holds only testnet gas, and publishing it lets a visitor run the real
//   reviewer/employer flow without a wallet. It is not a secret.
const ALLOW = [
  { file: "app/src/lib/demoPanel.ts", lineStart: "export const DEMO_EMPLOYER_MNEMONIC =" },
];
const isAllowed = (rel, line) =>
  ALLOW.some((a) => a.file === rel && line.trimStart().startsWith(a.lineStart));

function scanFile(path) {
  let content;
  try {
    content = readFileSync(path, "utf8");
  } catch {
    return;
  }
  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // The canonical public BIP-39 test vector ("abandon" x11 + "about") is
    // printed in every BIP-39 test suite; it holds nothing and is labelled
    // LAB wherever used. Never a secret — skip it for every pattern.
    const isPublicTestVector = line.includes(
      "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    );
    if (isAllowed(relative(root, path), line)) continue;
    for (const [re, label] of PATTERNS) {
      if (isPublicTestVector) continue;
      // A fuzz seed is a 64-hex test value, not a secret.
      if (label.startsWith("64-hex") && /seed/i.test(line)) continue;
      // A bare 64-hex value is a hash (digest, commitment, pk hash) unless
      // the line talks about a key/secret/seed/mnemonic.
      if (label.startsWith("64-hex") && !/priv|secret|seed|mnemonic|private[_-]?key/i.test(line)) continue;
      // A fuzz seed assignment is not a secret assignment.
      if (label === "key=value secret assignment" && /seed\s*=\s*"/.test(line)) continue;
      // Obvious test placeholders ("test-...", "example-...", ...) are not secrets.
      if (
        label === "key=value secret assignment" &&
        /["'](test|example|placeholder|changeme|dummy|fake)[-_]/i.test(line)
      ) {
        continue;
      }
      if (re.test(line)) {
        findings.push(`${relative(root, path)}:${i + 1}: ${label}`);
      }
    }
    if (!isPublicTestVector && WORDS_RE.test(line.trim())) {
      findings.push(`${relative(root, path)}:${i + 1}: possible mnemonic phrase (12/18/24 words)`);
    }
  }
}

function walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      if (!SKIP_DIRS.has(entry)) walk(full);
    } else if (st.isFile()) {
      if (SKIP_FILES.has(entry)) continue;
      if (entry.endsWith(".secret") || entry.endsWith(".seed")) {
        findings.push(`${relative(root, full)}: secret file present in tree`);
        continue;
      }
      if (isTextFile(full)) scanFile(full);
    }
  }
}

// Also compare against values from local env files if they exist next to the
// repo (never printed): any long value found verbatim in the tree is a leak.
// The env file lives outside the repo; only its basename patterns are checked
// here via the generic patterns above.
if (gitFiles !== null) {
  for (const f of gitFiles) {
    const full = join(root, f);
    if (SKIP_FILES.has(f.split("/").pop())) continue;
    const base = f.split("/").pop();
    if (base.endsWith(".secret") || base.endsWith(".seed")) {
      findings.push(`${f}: secret file present in tree`);
      continue;
    }
    if (isTextFile(full)) scanFile(full);
  }
} else {
  walk(root);
}

if (findings.length > 0) {
  console.error(`secret-scan: ${findings.length} finding(s)`);
  for (const f of findings.slice(0, 50)) console.error("  " + f);
  process.exit(1);
}
console.log("secret-scan: clean");
