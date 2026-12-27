import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

// The commands that use the platform, against a server that answers the way the real one does:
// for an account with a plan (a trial and older plans included), one without, a rejected key and an outage.
const NO_PLAN = "This uses the ModelBound platform, which needs a plan. Local checks work without an account. See https://modelbound.co/platform";
const DOWN = "Account data is temporarily unavailable. Try again in a moment.";
const ID = "11111111-1111-4111-8111-111111111111";
let account: "plan" | "none" | "rejected" | "outage" = "plan";

const server = createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw || "{}");
  const send = (status: number, value: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(value)); };
  const mcp = req.url!.startsWith("/mcp");
  if (account === "rejected") return send(401, { error: "invalid_token", error_description: "Invalid or revoked API key" });
  if (account === "outage") return send(503, mcp ? { error: "temporarily_unavailable", error_description: DOWN } : { error: DOWN });
  if (!mcp) return account === "none" ? send(402, { error: NO_PLAN, code: "plan_required" }) : send(200, { tokens_saved: 3, savings_pct: 10, optimized_content: "shorter" });
  const payload = { error: "plan_required", message: NO_PLAN };
  const text = `[MCP_ERROR] plan_required: ${NO_PLAN}\nDO NOT write this response to disk — it is an error envelope, not file content.\n${JSON.stringify(payload)}`;
  if (account === "none") return send(200, { jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text }], structuredContent: payload, isError: true } });
  const done = body.params.name === "check_harness"
    ? { skill_id: ID, cleared: false, status: "fail", score: 60, pillars: { context: "pass", permissions: "fail", guardrails: "pass", verification: "warn" }, blocking: [{ pillar: "permissions", label: "Write tools need approval", status: "fail" }], evidence: { passing_tests: 1, required_tests: 3, real_runs: 0, required_runs: 5 } }
    : { skill_id: ID, slug: "demo", action: "updated", body_md: "# From the cloud\n" };
  return send(200, { jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text: JSON.stringify(done) }], structuredContent: done } });
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
after(() => server.close());
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const home = mkdtempSync(path.join(os.tmpdir(), "modelbound platform "));
const key = "mb_live_test_0000000000000000";
mkdirSync(path.join(home, ".modelbound"));
writeFileSync(path.join(home, ".modelbound/auth-cache.json"), JSON.stringify({ [createHash("sha256").update(key).digest("hex")]: { fingerprint: "", validatedAt: Date.now(), valid: true } }));
const file = path.join(home, ".claude/skills/demo/SKILL.md");
mkdirSync(path.dirname(file), { recursive: true });
const ORIGINAL = "---\nname: demo\ndescription: Use when testing.\n---\nMy own words.\n";

function cli(url: string, ...args: string[]): Promise<{ status: number | null; out: string }> {
  writeFileSync(file, ORIGINAL);
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, XDG_CONFIG_HOME: home, MODELBOUND_API_KEY: key, MODELBOUND_API_URL: url, MODELBOUND_MCP_URL: `${url}/mcp`, NO_COLOR: "1" };
  const child = spawn(process.execPath, ["--import", import.meta.resolve("tsx"), path.resolve("src/index.ts"), ...args], { cwd: home, env });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  return new Promise((done) => child.on("close", (status) => done({ status, out })));
}
const target = ".claude/skills/demo/SKILL.md";
const COMMANDS = [["optimize", target], ["sync", target], ["push", target], ["pull", "demo", "--out", target]];
const REFUSED = [...COMMANDS, ["harness", "demo"]];

test("with a plan, the platform commands work", async () => {
  account = "plan";
  for (const c of COMMANDS) {
    const r = await cli(base, ...c);
    assert.equal(r.status, 0, `${c[0]}: ${r.out}`);
  }
  assert.equal(readFileSync(file, "utf8"), "# From the cloud\n");
});

test("harness with a skill name uses the library's answer", async () => {
  account = "plan";
  const r = await cli(base, "harness", "demo");
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /Supervised only/);
  assert.match(r.out, /1 of 3 passing tests/);
  assert.match(r.out, /Write tools need approval/);
});

for (const [state, says] of [["none", /needs a plan/], ["rejected", /didn't accept your sign-in/], ["outage", /temporarily unavailable/]] as const) {
  test(`${state}: the reason is shown, nothing claims success and the file is untouched`, async () => {
    account = state;
    for (const c of REFUSED) {
      const r = await cli(base, ...c);
      assert.equal(r.status, 1, c[0]);
      assert.match(r.out, says, c[0]);
      assert.doesNotMatch(r.out, /MCP_ERROR|Synced|Pulled|Optimized/);
      if (state === "outage") assert.doesNotMatch(r.out, /needs a plan/);
      assert.equal(readFileSync(file, "utf8"), ORIGINAL, c[0]);
    }
  });
}

test("no connection: says so and points to the checks that still work", async () => {
  for (const c of REFUSED) {
    const r = await cli("http://127.0.0.1:9", ...c);
    assert.equal(r.status, 1, c[0]);
    assert.match(r.out, /Couldn't reach/);
    assert.match(r.out, /modelbound check/);
    assert.equal(readFileSync(file, "utf8"), ORIGINAL);
  }
});
