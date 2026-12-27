import { Command } from "commander";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import chalk from "chalk";
import { callMcpTool, resolveSkillId } from "../core/skill.js";
import { localHarness } from "../lib/localHarness.js";
import { globalOpts, printJson } from "../lib/render.js";

type CheckStatus = "pass" | "warn" | "fail";

interface HarnessCheck {
  id: string;
  pillar: string;
  label: string;
  status: CheckStatus;
  detail: string;
  fix?: string;
}

interface HarnessResult {
  status: CheckStatus;
  score?: number;
  summary: string;
  pillars: Record<string, CheckStatus>;
  checks: HarnessCheck[];
}

const mark = (s: CheckStatus) =>
  s === "pass" ? chalk.green("PASS") : s === "warn" ? chalk.yellow("WARN") : chalk.red("FAIL");

const looksLikePath = (s: string) => /[\\/]|\.(md|mdc)$/i.test(s) || s.startsWith(".");

/** The skill file a path points at. A folder means the SKILL.md inside it. */
function localSkill(target: string): string | null {
  const full = path.resolve(process.cwd(), target);
  if (!existsSync(full)) return null;
  if (statSync(full).isFile()) return full;
  const inside = path.join(full, "SKILL.md");
  return existsSync(inside) ? inside : null;
}

/** The platform's answer for a skill in the library, or null when it has never been tested. */
async function librarySkill(slug: string, opts: { profile: string; mcpUrl?: string }): Promise<HarnessResult | null> {
  const id = await resolveSkillId(process.cwd(), slug, opts);
  const r = (await callMcpTool("check_harness", { skill_id: id }, opts)) as { status: CheckStatus; cleared?: boolean; score?: number; pillars?: Record<string, CheckStatus>; blocking?: HarnessCheck[]; evidence?: { passing_tests: number; real_runs: number; required_tests: number; required_runs: number } };
  if (!r?.pillars) return null;
  const e = r.evidence;
  const summary = r.cleared ? "Tested and used enough to run on its own." : e ? `${e.passing_tests} of ${e.required_tests} passing tests, ${e.real_runs} of ${e.required_runs} real runs.` : "Not cleared to run on its own yet.";
  return { status: r.status === "pass" && !r.cleared ? "warn" : r.status, score: r.score, summary, pillars: r.pillars, checks: r.blocking ?? [] };
}

/**
 * `mb harness` — one-shot "can this run unattended?".
 *
 * A file or folder on disk is checked right here, with no account. Anything else is
 * looked up as a skill in the ModelBound library. Exits non-zero on a failing gate.
 */
export function registerHarness(program: Command) {
  program
    .command("harness <file-or-skill>")
    .description("Is a skill safe to run unattended? Works offline on a local file")
    .option("--json", "Output raw JSON")
    .option("--strict", "Exit non-zero on cautions as well as failures")
    .action(async (slug: string, opts: { json?: boolean; strict?: boolean }, cmd: Command) => {
      opts.json ||= globalOpts(cmd).json;
      const file = localSkill(slug);
      if (!file && looksLikePath(slug)) throw new Error(`No skill file at ${slug}`);
      const safety: HarnessResult | null = file
        ? localHarness(readFileSync(file, "utf8"))
        : await librarySkill(slug, { profile: program.opts().profile ?? "default", mcpUrl: globalOpts(cmd).mcpUrl });

      if (!safety) {
        if (opts.json) {
          printJson({ status: "unknown", ready: false });
        } else {
          console.log(chalk.yellow("No harness result yet."));
          console.log(`Run ${chalk.cyan(`mb pipeline ${slug}`)} first.`);
        }
        process.exitCode = 1;
        return;
      }

      if (opts.json) {
        printJson(safety);
      } else {
        const header =
          safety.status === "fail"
            ? chalk.red("Supervised only")
            : safety.status === "warn"
              ? chalk.yellow("Ready with cautions")
              : chalk.green("Ready for unattended runs");
        console.log(`\n${header}  ${safety.score == null ? "" : chalk.dim(`${safety.score}%`)}`);
        console.log(chalk.dim(safety.summary));
        console.log("");
        for (const pillar of ["context", "permissions", "guardrails", "verification"]) {
          console.log(`  ${mark(safety.pillars?.[pillar] ?? "pass")}  ${pillar}`);
        }
        console.log("");
        for (const check of safety.checks ?? []) {
          if (check.status === "pass") continue;
          console.log(`  ${mark(check.status)}  ${check.label}`);
          console.log(`        ${chalk.dim(check.detail)}`);
          if (check.fix) console.log(`        ${chalk.cyan(check.fix)}`);
        }
      }

      if (safety.status === "fail" || (opts.strict && safety.status === "warn")) {
        process.exitCode = 1;
      }
    });
}
