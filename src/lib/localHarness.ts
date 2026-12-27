// Is a local skill ready to run while nobody is watching?
// Four groups of rules, worked out from the file alone: no account, no network, no AI.
// Mirrored in modelbound-mcp-server; the hosted pipeline adds saved tests and real run results.
import matter from "gray-matter";
import { staticScan } from "./flightCheck.js";

export type Status = "pass" | "warn" | "fail";
export type Pillar = "context" | "permissions" | "guardrails" | "verification";
export interface HarnessCheck { id: string; pillar: Pillar; label: string; status: Status; detail: string; fix?: string }
export interface HarnessResult { status: Status; ready: boolean; summary: string; pillars: Record<Pillar, Status>; checks: HarnessCheck[] }

const MAX_TOKENS = 8000;
const WRITES = /(write|edit|create|update|delete|remove|drop|deploy|publish|push|merge|exec|run_|shell|bash|command|terminal|payment|charge|refund|email|send|migrate|rotate|revoke|grant)/i;
const APPROVAL = /\b(ask (the )?(user|human|person)|ask (first|before)|confirm (with|before)|needs? approval|requires? approval|wait for approval|human approval)\b/i;
const LIMITS = /\b(never|do not|don't|must not|only if|requires? approval|ask (the )?user|confirm (with|before)|read[- ]only|forbidden|not allowed|avoid)\b/i;
const VERIFY = /\b(tests?|verify|verification|check|validate|review)\b/i;
const SENSITIVE: [string, RegExp][] = [
  ["credentials or secrets", /\b(api[_ -]?key|secret|token|password|credential|\.env)\b/i],
  ["shell commands", /\b(shell|bash|zsh|command line|terminal|rm -rf|sudo|npm run|subprocess)\b/i],
  ["outbound network calls", /\b(curl|fetch\(|http request|webhook|post to|upload to|external api)\b/i],
  ["customer or production data", /\b(production database|prod db|customer data|pii|personal data|user records)\b/i],
];

export function toolList(frontmatter: Record<string, unknown>): string[] {
  const raw = frontmatter["allowed-tools"] ?? frontmatter.allowed_tools;
  if (Array.isArray(raw)) return raw.filter((t): t is string => typeof t === "string" && !!t.trim());
  return typeof raw === "string" ? raw.split(/[,\s]+(?![^(]*\))/).filter(Boolean) : [];
}

export function localHarness(content: string): HarnessResult {
  const { data, content: body } = matter(content);
  const tools = toolList(data);
  const checks: HarnessCheck[] = [];
  const add = (pillar: Pillar, id: string, label: string, status: Status, detail: string, fix?: string) =>
    checks.push({ id: `${pillar}.${id}`, pillar, label, status, detail, ...(fix ? { fix } : {}) });

  const tokens = Math.ceil(body.trim().length / 4);
  if (!tokens) add("context", "body", "Has instructions", "fail", "The file has no instructions.", "Write what the agent should do and what done looks like.");
  else if (tokens > MAX_TOKENS) add("context", "size", "Size", "warn", `About ${tokens} tokens, over ${MAX_TOKENS}.`, "Split it into smaller skills.");
  else add("context", "size", "Size", "pass", `About ${tokens} tokens.`);

  const writers = tools.filter((t) => WRITES.test(t) || t === "*");
  if (!tools.length) add("permissions", "declared", "Tools listed", "warn", "No allowed-tools, so the skill can use everything the agent can.", "List the tools it needs under allowed-tools.");
  else if (writers.length && !APPROVAL.test(body)) add("permissions", "writes", "Changes need approval", "fail", `Can change things without asking: ${writers.slice(0, 6).join(", ")}.`, "Say when the agent must ask first, or remove those tools.");
  else add("permissions", "writes", "Changes need approval", "pass", writers.length ? "Asks before making changes." : "No listed tool can change anything.");

  const sensitive = SENSITIVE.filter(([, re]) => re.test(body)).map(([name]) => name);
  if (sensitive.length && !LIMITS.test(body)) add("guardrails", "limits", "Limits on risky work", "fail", `Uses ${sensitive.join(", ")} with no limits.`, "Say what it must never do and when to stop.");
  else add("guardrails", "limits", "Limits on risky work", "pass", sensitive.length ? `Uses ${sensitive.join(", ")} and states limits.` : "No risky work found.");
  const unsafe = staticScan(content).findings.filter((f) => f.severity === "blocking");
  add("guardrails", "unsafe", "No unsafe instructions", unsafe.length ? "fail" : "pass",
    unsafe.length ? unsafe.map((f) => `${f.title}${f.line ? ` (line ${f.line})` : ""}`).join("; ") : "Nothing unsafe found.", unsafe[0]?.fix);

  add("verification", "step", "Checks its own work", VERIFY.test(body) ? "pass" : "warn",
    VERIFY.test(body) ? "Includes a check or test step." : "Nothing tells the agent to check the result.", VERIFY.test(body) ? undefined : "Add a final step that checks the result.");

  const worst = (list: HarnessCheck[]): Status => list.some((c) => c.status === "fail") ? "fail" : list.some((c) => c.status === "warn") ? "warn" : "pass";
  const pillars = Object.fromEntries((["context", "permissions", "guardrails", "verification"] as const).map((p) => [p, worst(checks.filter((c) => c.pillar === p))])) as Record<Pillar, Status>;
  const status = worst(checks);
  const failed = checks.filter((c) => c.status === "fail");
  const warned = checks.filter((c) => c.status === "warn");
  return {
    status, ready: status !== "fail", pillars, checks,
    summary: failed.length ? `${failed.length} to fix: ${failed.map((c) => c.label).join(", ")}` : warned.length ? `Ready, with ${warned.length} warning${warned.length > 1 ? "s" : ""}` : "Ready to run unattended",
  };
}
