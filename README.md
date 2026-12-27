# modelbound

Check agent skills and rules before your agent follows them. Free, offline and open source.

```bash
npx modelbound check
```

It reads `SKILL.md`, `CLAUDE.md`, `AGENTS.md`, `.cursorrules` and other Markdown files, and finds:

- commands that delete files or force-push
- leaked keys, and steps that read or send private data
- instructions that override other instructions or hide things from you
- "keep retrying" loops with no limit
- access to every tool, missing descriptions and very large files

Nothing is uploaded, and no AI is used.

## Commands that need no account

| Command | What it does |
|---|---|
| `modelbound check [paths]` | Find unsafe instructions. Exits with 1 when there is something to fix. `--strict` also fails on warnings. |
| `modelbound scan [folder]` | List every skill and rule file by size, with its problems. |
| `modelbound harness <file>` | Is this skill safe to run while nobody is watching? Looks at size, tools, limits and whether it checks its own work. |
| `modelbound lint <file>` | Check one file's format, size and safety. |
| `modelbound validate <file>` | Check a skill against the SKILL.md format. |
| `modelbound new <name> -d "Use when..."` | Start a skill with sensible limits. |

Add `--json` for output another program can read.

## Check every pull request

```yaml
# .github/workflows/skills.yml
on: pull_request
jobs:
  skills:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx -y modelbound check .claude .cursor
```

List the folders your project has. No key or secret is needed, so it also works on pull requests from outside contributors.

## Install

Needs Node 20 or later on macOS, Windows or Linux.

```bash
npm install -g modelbound   # then use modelbound or mb
```

## With the ModelBound platform

Cloud sync, skill tests, version history and live runs use the hosted [ModelBound platform](https://modelbound.co/platform), a separate paid product. Sign in with `modelbound login`, or set `MODELBOUND_API_KEY`.

| Command | What it does |
|---|---|
| `mb optimize <file or skill>` | Suggest a shorter version. `--dry-run` only shows the saving. |
| `mb pipeline run <skill>` | Run every check and test for a skill in your library. |
| `mb skill versions`, `restore`, `diff` | Work with earlier versions. |
| `mb sync` | Send local skills to your library and bring changes back. |
| `mb report <skill> --verdict failed` | Record how a skill did in real work. |
| `mb reliability` | See which skills hold up. |

Run `mb --help` for the full list. Settings: `MODELBOUND_API_URL` changes the server and `NO_COLOR` turns off colour.

## Contribute

```bash
npm install
npm test              # unit tests and the shared samples
npm run test:install  # packs, installs and runs it in an empty folder
```

`test/samples.json` lists example files and the exact result each must give. Every ModelBound tool runs the same list. To change a check, start by adding a sample.

## License

MIT
