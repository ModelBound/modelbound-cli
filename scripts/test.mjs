// Runs every test file under src on any operating system.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";

const tests = readdirSync("src", { recursive: true }).map(String).filter((f) => f.endsWith(".test.ts")).map((f) => path.join("src", f));
if (!tests.length) { console.error("No tests found."); process.exit(1); }
const { status } = spawnSync(process.execPath, ["--import", "tsx", "--test", ...tests], { stdio: "inherit" });
process.exit(status ?? 1);
