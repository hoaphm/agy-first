# agy-first

omp plugin that makes `agy` (Antigravity CLI, headless Gemini coding agent) the
default worker. The main session acts as orchestrator: any task that edits files
or runs commands is dispatched to a `task` subagent, whose first action is one
`agy -p` call. The artifact on disk is the proof, not the reply.

The `agy-subagent` skill ships in `skills/` and its body is appended to the
system prompt on every `before_agent_start`, so the rule holds without loading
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
| system prompt | `<agy_first_default_route>` block: route table, dispatch brief, red flags, subagent first-action rule |
| skills | `agy-subagent` (`/skill:agy-subagent`), full reference: flags, prompt rules, verification |
| agent behavior | `task` subagent calls `agy` first; two failed attempts fall back to native tools and say so |

Requires `agy` on `PATH` and an authenticated Antigravity CLI.

## Files

```
package.json     pi.skills + pi.extensions manifest
index.ts         before_agent_start hook, appends the skill to the system prompt
skills/agy-subagent/SKILL.md
```
