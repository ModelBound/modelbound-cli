import { Command } from "commander";
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { staticScan } from "../lib/flightCheck.js";
import { renderScan } from "./check.js";
import { registerRepoLocal } from "./repoLocal.js";

async function readSkill(filePath: string): Promise<string> {
  try { return await fs.readFile(filePath, "utf8"); } catch { throw new Error(`Can't read ${filePath}`); }
}

export function registerRepo(p: Command) {
  p.command("detect").description("Detect IDE layouts in the current repo").action(async () => {
    const cwd = process.cwd();
    const checks: [string, string][] = [
      [".cursor", "Cursor"],
      [".claude/skills", "Claude Code"],
      [".github/copilot", "Copilot"],
      [".amazonq/rules", "Amazon Q"],
      [".windsurfrules", "Windsurf"],
    ];
    for (const [dir, name] of checks) {
      try { await fs.access(path.join(cwd, dir)); process.stdout.write(`✓ ${name}  (${dir})\n`); }
      catch { /* */ }
    }
  });

  p.command("ls").description("List local skills/rules")
    .option("--type <kind>", "skill | rule", "skill")
    .action(async (opts) => {
      const cwd = process.cwd();
      const root = opts.type === "rule" ? ".cursor" : ".claude/skills";
      try {
        const entries = await fs.readdir(path.join(cwd, root), { withFileTypes: true });
        for (const e of entries) process.stdout.write(`${e.isDirectory() ? "📁" : "📄"} ${path.join(root, e.name)}\n`);
      } catch { process.stdout.write(`(no ${root}/ found)\n`); }
    });

  p.command("lint <path>").description("Check one skill or rule file: format, size and safety").action(async (filePath: string) => {
    const content = await readSkill(filePath);
    if (!/^\uFEFF?---\r?\n/.test(content)) process.stdout.write("• missing frontmatter\n");
    if (content.length > 64_000) process.stdout.write("• over 64 KB, consider splitting it\n");
    const result = staticScan(content);
    renderScan(filePath, result);
    if (result.blocking) process.exitCode = 1;
  });

  p.command("validate <path>").description("Validate a skill against the SKILL.md spec").action(async (filePath: string) => {
    const front = (await readSkill(filePath)).match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/)?.[1];
    const problem = front === undefined ? "no frontmatter" : !/^name\s*:\s*\S/m.test(front) ? "frontmatter missing name" : !/^description\s*:\s*\S/m.test(front) ? "frontmatter missing description" : null;
    process.stdout.write(problem ? `✖ ${problem}\n` : "✓ valid\n");
    if (problem) process.exitCode = 1;
  });

  registerRepoLocal(p);
}
