// Packs this package, installs it in an empty folder with a space in its name, and runs it there
// with no account. Works the same on macOS, Windows and Linux.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const windows = process.platform === "win32";
const npm = (args, cwd) => execFileSync("npm", args, { cwd, encoding: "utf8", shell: windows, stdio: ["ignore", "pipe", "inherit"] });
const { name, version } = JSON.parse(readFileSync("package.json", "utf8"));
const root = mkdtempSync(path.join(os.tmpdir(), "modelbound install "));
const project = path.join(root, "my project");
mkdirSync(project);
const [pack] = JSON.parse(npm(["pack", "--json", "--silent"], process.cwd()).replace(/^[^[]*/, ""));
writeFileSync(path.join(project, "package.json"), JSON.stringify({ private: true, dependencies: { [name]: `file:${path.resolve(pack.filename).replaceAll("\\", "/")}` } }));
npm(["install", "--no-audit", "--no-fund", "--silent"], project);

const samples = JSON.parse(readFileSync("test/samples.json", "utf8"));
const content = (n) => samples.find((s) => s.name === n).content;
writeFileSync(path.join(project, "safe.md"), content("safe"));
writeFileSync(path.join(project, "unsafe.md"), content("destructive command"));
const env = { ...process.env, HOME: root, USERPROFILE: root, MODELBOUND_API_KEY: "", MODELBOUND_API_URL: "http://127.0.0.1:9", NO_COLOR: "1" };
const run = (args) => {
  const bin = path.join(project, "node_modules", ".bin", `modelbound${windows ? ".cmd" : ""}`);
  const r = spawnSync(windows ? `"${bin}"` : bin, args, { cwd: project, env, encoding: "utf8", shell: windows });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
};
let failed = 0;
const expect = (args, status, text) => {
  const r = run(args);
  const good = r.status === status && (!text || r.out.includes(text));
  if (!good) failed++;
  console.log(`${good ? "ok  " : "FAIL"} ${args.join(" ")} (exit ${r.status})${good ? "" : `\n${r.out}`}`);
};
expect(["--version"], 0, version);
expect(["check", "safe.md"], 0, "all clear");
expect(["check", "unsafe.md"], 1, "Destructive shell command");
expect(["lint", "unsafe.md"], 1, "Destructive shell command");
expect(["harness", "safe.md"], 0);
expect(["harness", "unsafe.md"], 1);
expect(["new", "my-skill", "-d", "Use-when-testing-the-install", "-o", "skills/my-skill/SKILL.md"], 0, "created");
expect(["scan", "."], 0, "SKILL.md");
expect(["optimize", "safe.md"], 1, "needs an account and a plan");
if (failed) process.exit(1);
console.log(`${name} ${version} installs and runs with no account`);
