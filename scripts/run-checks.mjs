// Runs every browser check and the accessibility audit against a fresh production build and writes one report.
// usage: npm run checks            (report in .checks/report.md)
//        npm run checks:report     (same, then pushes the report alone to the checks-report branch)
//        npm run checks:webkit     (same checks in WebKit, the engine under every browser on an iPhone)
// Works in Windows PowerShell, macOS and Linux. It changes no tracked file; the push writes only the report.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 4173;
// 127.0.0.1, not "localhost": inside the CI container "localhost" can resolve to an address the server is not on.
const HOST = "127.0.0.1";
const URL = `http://${HOST}:${PORT}/`;
// The lab build (src/study/settings.ts): features built before the principal investigator's sign-off, switched on.
// Its checks run against a second preview, so the caregiver build above is tested exactly as phones get it.
const LAB_PORT = 4174;
const LAB_URL = `http://${HOST}:${LAB_PORT}/`;
const LAB_DIR = "dist-lab";
// file is the script; out, when set, is the file it writes instead of a screenshot folder.
const CHECKS = [
  { name: "flows", file: "e2e/flows.cjs" },
  { name: "navigation", file: "e2e/navigation.cjs" },
  { name: "scores-period", file: "e2e/scores-period.cjs" },
  { name: "theme", file: "e2e/theme.cjs" },
  { name: "patient-switcher", file: "e2e/patient-switcher.cjs" },
  { name: "sheet", file: "e2e/sheet.cjs" },
  { name: "today", file: "e2e/today.cjs" },
  { name: "twoweeks", file: "e2e/twoweeks.cjs" },
  { name: "rollover", file: "e2e/rollover.cjs" },
  { name: "small phone", file: "e2e/small-phone.cjs" },
  { name: "screenshots", file: "e2e/screenshots.cjs" },
  { name: "accessibility", file: "docs/audits/axe-run.cjs", out: "axe-wcag22aa.json" },
];
const LAB_CHECKS = [
  { name: "lab: caregivers", file: "e2e/caregivers.cjs" },
  { name: "lab: blind rating", file: "e2e/blind-rating.cjs" },
  { name: "lab: clock", file: "e2e/clock.cjs" },
  { name: "lab: before chips", file: "e2e/before-chips.cjs" },
  { name: "lab: protected backup", file: "e2e/protect-backup.cjs" },
  { name: "lab: watching hours", file: "e2e/watching.cjs" },
  { name: "lab: it stopped", file: "e2e/it-stopped.cjs" },
  { name: "lab: research export", file: "e2e/research-export.cjs" },
  { name: "lab: change reasons", file: "e2e/change-reasons.cjs" },
  { name: "lab: correct behavior", file: "e2e/correct-behavior.cjs" },
  { name: "lab: lab notes", file: "e2e/lab-labels.cjs" },
];
// The PIN is switched off in both builds (design note 030 step 5). Its check runs against a lab build
// made with the PIN asked for, served on the lab port once the lab checks are done.
const PIN_DIR = "dist-lab-pin";
const PIN_CHECKS = [{ name: "lab with PIN: sign-in", file: "e2e/sign-in.cjs" }];
const REPORT_BRANCH = "checks-report";
const push = process.argv.includes("--push");
const webkit = process.argv.includes("--browser=webkit") || process.env.BROWSER === "webkit";
if (webkit) process.env.BROWSER = "webkit"; // read by e2e/browser.cjs in every check
const BROWSER = webkit ? "webkit" : "chromium";
// The screenshot baselines are Chromium renders, so that check runs in Chromium only.
const CHROMIUM_ONLY = new Set(["screenshots"]);
const OUT = path.join(os.tmpdir(), "cmai-e2e");

const run = (cmd, args, opts = {}) =>
  spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", shell: process.platform === "win32", ...opts });
const git = (...args) => run("git", args, { shell: false }).stdout?.trim() ?? "";
const say = (m) => console.log(`[checks] ${m}`);

// Each setup step must pass before the checks can mean anything.
function setup() {
  const steps = [
    ["Install dependencies", "npm", ["ci"]],
    ["Install " + BROWSER, "npx", ["playwright", "install", BROWSER]],
    // The PIN is named off for these two, so a variable left in the shell cannot switch it on.
    ["Build", "npm", ["run", "build"], { VITE_STUDY_PIN: "off" }],
    ["Build (lab)", "npx", ["vite", "build", "--outDir", LAB_DIR], { VITE_STUDY_MODE: "lab", VITE_STUDY_PIN: "off" }],
    [
      "Build (lab with PIN)",
      "npx",
      ["vite", "build", "--outDir", PIN_DIR],
      { VITE_STUDY_MODE: "lab", VITE_STUDY_PIN: "on" },
    ],
  ].filter(([name]) => !(name === "Install chromium" && process.env.CHROME)); // CHROME points at a Chromium already on the machine
  for (const [name, cmd, args, env] of steps) {
    say(name);
    const r = run(cmd, args, { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
    if (r.status !== 0) return `${name} failed:\n${tail(clean(r.stderr || r.stdout || String(r.error)))}`;
  }
  return null;
}

const tail = (text, n = 15) => text.trim().split(/\r?\n/).slice(-n).join("\n");
// eslint-disable-next-line no-control-regex -- strips terminal color codes (ESC [ ... m) from tool output
const clean = (text = "") => text.replace(/\x1b\[[0-9;]*m/g, "");

async function startServer(port = PORT, outDir = "dist") {
  const url = `http://${HOST}:${port}/`;
  const vite = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  const server = spawn(
    process.execPath,
    [vite, "preview", "--host", HOST, "--port", String(port), "--strictPort", "--outDir", outDir],
    {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let log = "";
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw new Error(`The preview server stopped:\n${tail(log)}`);
    try {
      if ((await fetch(url)).ok) return server;
    } catch {
      // not answering yet; try again
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  server.kill();
  throw new Error(`The preview server did not answer on port ${port} within 30 seconds:\n${tail(log)}`);
}

function runCheck({ name, file, out: outFile }, url = URL) {
  say(`Running ${name}`);
  const dir = path.join(OUT, name.replace(/[^a-z0-9-]+/gi, "-"));
  fs.mkdirSync(dir, { recursive: true });
  const out = outFile ? path.join(dir, outFile) : dir;
  const r = spawnSync(process.execPath, [path.join(ROOT, file), url, out], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 10 * 60_000,
  });
  const lines = `${r.stdout}\n${r.stderr}`.split(/\r?\n/);
  // The e2e scripts print "ok" per check; the audit prints "0 violation rules" per clean screen.
  const passed = lines.filter((l) => /^\s*ok\b/.test(l) || /: 0 violation rules/.test(l)).length;
  if (r.status === 0) return { name, ok: true, passed };
  // The scripts stop at the first failure and print it as "FAIL: ...". Keep that line exactly.
  // Anything else (a crash, a timeout) gets the head of the error, which names the cause.
  const fail = lines.find((l) => l.includes("FAIL:"));
  const head = clean(r.stderr)
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(0, 3)
    .join("\n");
  const detail = fail ?? (r.error ? String(r.error) : head || "Stopped with no output.");
  return { name, ok: false, passed, detail };
}

function report({ setupError, results }) {
  const ok = !setupError && results.every((r) => r.ok);
  const dirty = git("status", "--porcelain") !== "";
  const lines = [
    "# CMAI browser checks",
    "",
    `RESULT: ${ok ? "PASS" : "FAIL"}`,
    "",
    `- Commit: ${git("log", "-1", "--format=%h %s")}${dirty ? " (with uncommitted changes)" : ""}`,
    `- Branch: ${git("rev-parse", "--abbrev-ref", "HEAD")}`,
    `- Ran at: ${new Date().toISOString()}`,
    `- Browser: ${BROWSER}`,
    `- Node ${process.version} on ${process.platform}`,
    "",
  ];
  if (setupError) lines.push("## Setup", "", "```", setupError, "```", "");
  for (const r of results) {
    lines.push(`## ${r.name}: ${r.ok ? "PASS" : "FAIL"} (${r.passed} ok)`, "");
    if (!r.ok) lines.push("```", r.detail, "```", "");
  }
  lines.push("Written by scripts/run-checks.mjs. Screenshots stay on the machine that ran it.", "");
  return { ok, text: lines.join("\n") };
}

// Commits the report as the only file on the checks-report branch, without touching the
// working tree, the index or any other branch.
function pushReport(file) {
  run("git", ["fetch", "origin", REPORT_BRANCH], { shell: false });
  const parent = git("rev-parse", "--verify", "-q", `origin/${REPORT_BRANCH}`);
  const blob = git("hash-object", "-w", file);
  const tree = run("git", ["mktree"], { shell: false, input: `100644 blob ${blob}\treport.md\n` }).stdout.trim();
  const msg = `Checks report for ${git("log", "-1", "--format=%h")}`;
  const commit = git("commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", msg);
  const r = run("git", ["push", "origin", `${commit}:refs/heads/${REPORT_BRANCH}`], { shell: false });
  if (r.status !== 0) throw new Error(`Could not push the report:\n${tail(r.stderr)}`);
  say(`Report pushed to the ${REPORT_BRANCH} branch`);
}

const results = [];
let setupError = setup();
if (!setupError) {
  let server, labServer, pinServer;
  const stopped = (s) => new Promise((r) => (s.exitCode !== null || s.signalCode !== null ? r() : s.once("exit", r)));
  try {
    server = await startServer();
    for (const check of CHECKS) if (!(webkit && CHROMIUM_ONLY.has(check.name))) results.push(runCheck(check));
    labServer = await startServer(LAB_PORT, LAB_DIR);
    for (const check of LAB_CHECKS) results.push(runCheck(check, LAB_URL));
    // Same port, so the lab preview has to be gone before the PIN one starts.
    labServer.kill();
    await stopped(labServer);
    pinServer = await startServer(LAB_PORT, PIN_DIR);
    for (const check of PIN_CHECKS) results.push(runCheck(check, LAB_URL));
  } catch (e) {
    setupError = e.message;
  } finally {
    server?.kill();
    labServer?.kill();
    pinServer?.kill();
  }
}

const { ok, text } = report({ setupError, results });
const file = path.join(ROOT, ".checks", "report.md");
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, text);
console.log("\n" + text);
if (push) pushReport(file);
process.exit(ok ? 0 : 1);
