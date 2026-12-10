# agy-first

omp plugin that makes `agy` (Antigravity CLI, headless Gemini coding agent) the
default worker. The session acts as orchestrator: any task that edits files or
runs commands becomes one `agy -p` call issued from `bash`. No subagent layer,
no `task` agent. The artifact on disk is the proof, not the reply.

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
| system prompt | `<agy_first_default_route>` block: route table, brief, red flags |
| skills | `agy-subagent` (`/skill:agy-subagent`), full reference: flags, prompt rules, verification |
| behavior | main session calls `agy` directly; two failed attempts fall back to native tools and say so |

**Disables `task`.** Machines installing this plugin should also disable omp's
default task agent so a stale subagent path cannot reopen:

```yaml
task:
  disabledAgents:
    - task
```

Requires `agy` on `PATH` and an authenticated Antigravity CLI.

## Files

```
package.json     pi.skills + pi.extensions manifest
index.ts         before_agent_start hook, appends the skill to the system prompt
skills/agy-subagent/SKILL.md
```
