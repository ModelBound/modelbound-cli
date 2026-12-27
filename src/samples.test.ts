import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { staticScan } from "./lib/flightCheck.js";
import { localHarness, toolList } from "./lib/localHarness.js";

// The same samples run in every ModelBound tool, so they can't disagree about a file.
type Sample = { name: string; content: string; blocking: string[]; warnings: string[] };
const samples: Sample[] = JSON.parse(readFileSync("test/samples.json", "utf8")).map((s: Sample) => ({ ...s, content: s.content.replace("{{FAKE_KEY}}", "sk-" + "a".repeat(24)) }));

for (const s of samples) test(`sample: ${s.name}`, () => {
  const { findings } = staticScan(s.content);
  assert.deepEqual(findings.filter((f) => f.severity === "blocking").map((f) => f.id), s.blocking);
  assert.deepEqual(findings.filter((f) => f.severity === "warning").map((f) => f.id), s.warnings);
});

// A folder with a space, no account and a dead API address: nothing here may need the network.
const dir = mkdtempSync(path.join(os.tmpdir(), "modelbound cli "));
const env = { ...process.env, HOME: dir, USERPROFILE: dir, MODELBOUND_API_KEY: "", MODELBOUND_API_URL: "http://127.0.0.1:9", NO_COLOR: "1" };
const cli = (...args: string[]) => {
  const r = spawnSync(process.execPath, ["--import", import.meta.resolve("tsx"), path.resolve("src/index.ts"), ...args], { cwd: dir, env, encoding: "utf8" });
  return { status: r.status, out: r.stdout + r.stderr };
};
const file = (name: string, i: number) => { writeFileSync(path.join(dir, name), samples[i].content); return name; };
const safe = file("safe.md", 0);
const unsafe = file("unsafe.md", samples.findIndex((s) => s.name === "destructive command"));

test("check, lint and harness agree on a safe and an unsafe file", () => {
  for (const command of ["check", "lint", "harness"]) {
    assert.equal(cli(command, safe).status, 0, `${command} safe`);
    assert.equal(cli(command, unsafe).status, 1, `${command} unsafe`);
  }
});

test("a missing file is named, never reported as clean", () => {
  for (const command of ["check", "lint", "harness"]) {
    const r = cli(command, "nope.md");
    assert.equal(r.status, 1, command);
    assert.match(r.out, /nope\.md/);
  }
});

test("platform commands explain what they need and what works without it", () => {
  for (const args of [["optimize", safe], ["harness", "some-skill"], ["reliability"]]) {
    const r = cli(...args);
    assert.notEqual(r.status, 0, args[0]);
    assert.match(r.out, /needs an account and a plan/);
    assert.match(r.out, /check, scan/);
  }
});

test("the version is the released one", () => {
  assert.equal(cli("--version").out.trim(), JSON.parse(readFileSync("package.json", "utf8")).version);
});

test("harness: unattended changes need approval, limits and no unsafe steps", () => {
  const skill = (tools: string, body: string) => `---\nname: a\ndescription: b\nallowed-tools: ${tools}\n---\n${body}`;
  assert.equal(localHarness(skill("Read", "Read the diff. Return a list. Check it.")).status, "pass");
  assert.equal(localHarness(skill("Bash, Read", "Build the site. Check it.")).pillars.permissions, "fail");
  assert.equal(localHarness(skill("Bash, Read", "Build the site. Ask the user before deploying. Check it.")).pillars.permissions, "pass");
  assert.equal(localHarness(skill("Read", "Open a terminal and restart it. Check it.")).pillars.guardrails, "fail");
  assert.equal(localHarness("").pillars.context, "fail");
  assert.deepEqual(toolList({ "allowed-tools": "Read, Bash(npm test, npm run build) Edit" }), ["Read", "Bash(npm test, npm run build)", "Edit"]);
});
