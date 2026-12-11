# agy-first

omp plugin that makes `agy` (Antigravity CLI, headless Gemini coding agent) the
default worker for any task that edits files, runs commands, or reads code.
The session orchestrates and calls
`agy -p` from `bash`; the artifact on disk is the proof, not the reply.

The `agy-subagent` skill ships in `skills/` and its body is injected at
session start as a marked `<agy_first_default_route>` user message. It is injected
once per session (re-armed after compaction), so the rule holds without loading
anything by hand.

## Install

```bash
omp plugin install https://github.com/hoaphm/agy-first
omp plugin doctor          # expect: plugin:agy-first
```

Local development:

```bash
omp plugin install /path/to/agy-first   # links the directory
```

Or drop the same line into `~/.omp/plugins/package.json` dependencies and run
`bun install` there.

## What it changes

| Surface | Effect |
|---|---|
| session start | `<agy_first_default_route>` user message: route table, brief, red flags; re-injected after compaction |
| skills | `agy-subagent` (`/skill:agy-subagent`), full reference: flags, prompt rules, verification |
| behavior | file/shell work goes to `agy`; `scripts/run_verified.sh` pre-checks, dispatches once, gates the result on a checker, reports `VERIFIED`/`UNVERIFIED` |

**No subagent layer.** The plugin routes all file/shell work through `agy`
called directly from `bash`; it never depends on or configures subagents.

Requires `agy` on `PATH` and an authenticated Antigravity CLI.

## Files

```
package.json     pi.skills + pi.extensions manifest
index.ts         session_start/context hook, injects the skill as a user message
skills/agy-subagent/SKILL.md
scripts/run_verified.sh one verified dispatch: pre-check, single agy call, checker gate
tests/run_verified_test.sh runner fixtures (fake agy)
tests/bootstrap.test.ts injected runner path check
```
