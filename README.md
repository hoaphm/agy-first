# agy-first

omp plugin that makes `agy` (Antigravity CLI, headless Gemini coding agent) the
default worker: work handed to agy draws on the Antigravity plan's token quota
instead of the session's context window. The session orchestrates and calls
`agy -p` from `bash`; the artifact on disk is the proof, not the reply.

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
| token economy | agy tokens draw on the Antigravity plan quota (`agy usage`), not the session context window; agy is the default route, inline is the exception |

**No subagent layer.** The plugin routes all file/shell work through `agy`
called directly from `bash`; it never depends on or configures subagents.
**Why agy-first.** Work handed to agy runs on the Antigravity plan's token
quota (`agy usage`), so the session's own context window stays small. The
route table makes agy the default: inline only for omp-only tools (`lsp`,
`codegraph_*`, `browser`, `computer`, MCP) or answers already fully in
context.

Requires `agy` on `PATH` and an authenticated Antigravity CLI.

## Files

```
package.json     pi.skills + pi.extensions manifest
index.ts         before_agent_start hook, appends the skill to the system prompt
skills/agy-subagent/SKILL.md
```
