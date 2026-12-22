#!/usr/bin/env node
import { spawnSync } from "node:child_process";

const isWindows = process.platform === "win32";
const npmCmd = isWindows ? "npm.cmd" : "npm";
const npxCmd = isWindows ? "npx.cmd" : "npx";

const withE2e = process.argv.includes("--e2e");
const only = process.argv.find((arg) => arg.startsWith("--only="))?.split("=")[1];

const checks = [
  { name: "lint", cmd: npxCmd, args: ["eslint", "."] },
  { name: "typecheck", cmd: npxCmd, args: ["tsc", "--noEmit"] },
  { name: "unit", cmd: npmCmd, args: ["run", "test"] },
  { name: "build", cmd: npmCmd, args: ["run", "build"] },
];

if (withE2e) {
  checks.push({ name: "e2e", cmd: npmCmd, args: ["run", "test:e2e"] });
}

const selected = only ? checks.filter((check) => check.name === only) : checks;
if (selected.length === 0) {
  console.error(`Unknown check "${only}". Options: ${checks.map((c) => c.name).join(", ")}`);
  process.exit(1);
}

const results = [];
for (const check of selected) {
  console.log(`\n=== ${check.name} ===`);
  const started = Date.now();
  const result = spawnSync(check.cmd, check.args, {
    stdio: "inherit",
    shell: isWindows,
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  results.push({ name: check.name, ok: result.status === 0, status: result.status, seconds });
}

console.log("\n=== summary ===");
for (const result of results) {
  console.log(`${result.ok ? "PASS" : "FAIL"}  ${result.name} (${result.seconds}s)`);
}
if (results.some((result) => !result.ok)) {
  process.exit(1);
}
