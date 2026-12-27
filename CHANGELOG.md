# Changelog

## 0.7.0

### Added
- `harness <file>` works offline on a local skill, with no account.
- Tests of the platform commands with a plan, without one, with a rejected key, and with no connection.
- The same sample files are tested in every ModelBound tool, on macOS, Windows and Linux.

### Changed
- `lint` includes the safety checks, so it can no longer pass a file that `check` blocks.
- Commands that need the platform say so, and list the ones that don't.
- Help starts with the commands that need no account.

### Fixed
- `check` and `validate` read files with Windows line endings correctly.
- A missing file is reported by name.
- `harness <skill>` works for skills in your platform library. It called an address that no longer exists.
- `push` works again. It called an address that no longer exists, and now does the same as `sync`.
- A refused or failed platform command says why in one sentence.
- `--version` always matches the release.

## 0.5.0 — 2026-10-13

### Added
- `mb check [paths]`: Flight Check offline safety scan (prompt injection, exfiltration, secrets, destructive commands, wildcard tools, loop hazards, clarity, token budget). No account or AI cost; exits 1 on blocking findings; `--strict` and `--json` supported.
- Help text now leads with `mb check` and `mb auth login`.


## 0.4.0 — 2026-10-11

### Breaking
- Removed the numeric 0–100 trust score. `mb trust` is now `mb checks` and prints pass / warn / fail with blocking and warning counts.
- `mb findings list` lists findings only (no scores).
- `mb pipeline config` drops `--min-trust` / `--enforce-trust`. Publishing is blocked by failing tests, blocking findings, or latency only.
- Review approval stores `approved_checks` instead of `approved_trust`; local confidence history tracks open-issue counts.

## 0.3.6 — 2026-09-26

### Fixed
- Register `trace` and `harness` on the published `modelbound` / `mb` entrypoint (`dist/index.js`)

### Added
- `scripts/integration/run-cli-e2e.mjs` — full offline + optional cloud E2E harness (`npm run test:e2e:full`)

## 0.3.3 — 2026-07-03

### Added
- `modelbound skills list` — list cloud-synced skills via MCP (`list_skills`)
- `modelbound skill` command group wired into the main CLI entrypoint (`test`, `benchmark`, `versions`, `restore`, `diff`)

## 0.3.2 — 2026-07-02

### Fixed
- `modelbound pull` uses hosted MCP `get_skill` instead of removed `sync-cloud-pull` edge function (404)
- `modelbound optimize` on local skill files no longer sends filesystem `path` to `cli-optimize` (fixes `target_not_found`)

### Added
- Unit tests for skill/MCP parsing helpers (`npm test`)
- Integration harness under `scripts/integration/` (`npm run test:integration`)

## 0.2.0 — 2026-06-19

### Added (extension v1.9.16 / Test & Optimize parity)
- `modelbound context set` — workspace scoping via `set_workspace_context`
- `modelbound sync --file <path>` (positional path alias supported)
- `modelbound findings list|ignore|unignore` — Trust & Safety panel equivalents
- `modelbound benchmark --skill` — `benchmark_skill` MCP tool
- `modelbound compare --skill` — `compare_skill_versions` (sends both snake_case arg sets)
- `modelbound suggest --skill` — `suggest_skill_improvements`
- `modelbound pipeline run|status` — pre-flight sync + workspace context
- `modelbound test --skill`, `modelbound versions --skill`
- `modelbound health` — MCP reachability + auth status
- Top-level aliases: `login`, `logout`, `whoami`

### Changed
- MCP client parses SSE (`text/event-stream`) responses from hosted server
- `prepareSyncAuth` proceeds on transient auth-check failures (extension parity)
- Skill resolution from file paths under `.modelbound/`, `.cursor/rules/`, `.kiro/skills/`, `.claude/`, `.agents/skills/`
- Documented hosted-backend blockers in `docs/BACKEND-BLOCKERS.md`

## 0.1.0 — initial scaffold

- `modelbound auth login|logout|status` (device-code, reuses hosted `extension-device-auth`)
- `modelbound optimize <path|skill-id>` with `--dry-run`, `--intensity`, `--json`
- `modelbound pipeline run|status|last`
- `modelbound test <skill-id>` and `modelbound benchmark <skill-id>`
- `modelbound version list|diff|restore`
- `modelbound backup list|restore|prune` (local `.modelbound/backups/`)
- `modelbound push|pull|sync` for cloud↔local skill sync
- `modelbound detect|ls|lint|validate` repo helpers
- `modelbound mcp print-config` for IDE setup
- `modelbound config get|set` for profiles / defaults
- Global flags: `--json`, `--quiet`, `--no-color`, `--profile`
- All writes backed up to `.modelbound/backups/` (0600) with one-command restore
