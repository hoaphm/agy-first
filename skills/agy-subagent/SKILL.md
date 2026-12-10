---
name: agy-subagent
description: Use when starting any coding, editing, or shell task in this session, and whenever an agy call hangs, waits on a permission prompt, or exits 0 without doing the work.
---

# Delegating to agy (headless subagent)

## Overview

`agy -p "<task>"` runs a full coding agent (Gemini) on one task, no TTY. Disk is the handoff medium: agy writes files, you verify them. One command per task — agy never sees the conversation.

Default seat: this session is the **orchestrator**; agy is the **default worker**.
## Default route — delegate first

Decide the route BEFORE reading files, writing code, or running commands.

| Predicate on the request | Route |
|---|---|
| Edits ≥ 1 file, or runs ≥ 1 command, or investigates > 2 files — and the brief fits one self-contained prompt | Dispatch `task` subagent (its agy path). Fire it, then keep working with the user. |
| Needs omp-only tools: `lsp`, `codegraph_*`, `browser`, `computer`, `mcp__*`, `recall`/`retain`, `skill://`, subagent spawns | Native path, this session |
| Answer/design/judgment only, no artifact on disk | Answer inline |
| Answer already in context, or a one-line edit | Do it inline |

Brief for every dispatch — agy gets no context you don't type:

```
TASK: <what to build, absolute paths, exact artifact>
RULES: Work under <dir>. Do not touch files outside it.
ACCEPTANCE: <command that must exit 0>; final line RESULT: <sentinel>
```

| Red flag (you are about to skip delegation) | Reality |
|---|---|
| "It's faster if I just do it" | Inline work blocks the user's turn; the subagent runs in parallel. |
| "I need to look at the files first" | That reading belongs in the brief; agy reads them. Only a route-predicate tool forces inline. |
| "The task is small" | Small + file/shell = cheapest agy call there is. Small + omp-tool = inline. |
| "agy might get it wrong" | Verification is the gate, not the route. Dispatch, then check. |

No confirmation prompt to the user. Delegate, then report the verified result.
**Already a subagent** (no `task` tool in reach): the table does not apply. Your
first action is one `bash` call running `agy` with the brief below. Creating or
editing the files yourself is the failure mode this row exists to prevent; only
after two failed agy attempts do you switch to native tools and say you fell back.


## The call

```bash
timeout 300 agy \
  --settings '{"toolPermission":"always-proceed"}' \
  --output-format json \
  -p "TASK: <task text>
RULES: Work under <dir>. Do not edit files outside it. When done, reply with a final line: RESULT: <sentinel>"
```

| Element | Why |
|---|---|
| `timeout 300` | agy waits forever by default (`--print-timeout 0`); a permission prompt with no TTY hangs it. Exit 124 = killed, treat as failure. |
| `--settings '{"toolPermission":"always-proceed"}'` | Guarantees no interactive prompt even without `~/.gemini/antigravity-cli/settings.json` (which normally sets `toolPermission: always-proceed` + trustedWorkspaces). Never pass bare `-p` and hope. |
| Flags BEFORE `-p` | `-p` greedily takes the next token as its prompt — `agy -p --flag ...` silently misparses. |
| `--output-format json` | One JSON object: `.status` (`SUCCESS`), `.response`, `.duration_seconds`, `.usage`. Read `.response` with `jq -r .response`. |
| `--add-dir /path` | Only when agy must touch a second workspace; otherwise `cd` to the project first. |
| No `--model` | An invalid model name prints a model list and exits 0 — a silent no-op. |
| `--dangerously-skip-permissions` | Unneeded with `toolPermission: always-proceed`; don't stack permission grants. |

## Prompt rules

- **Self-contained:** file paths, expected artifact, constraints. agy has no context from you.
- **Named artifact:** "Write the result to <path>" beats parsing prose — files on disk are verifiable.
- **Sentinel:** the final `RESULT: <sentinel>` proves the turn completed; encode the result in it (e.g. `RESULT: 21 test files`) so a wrong answer can't hide behind `DONE`.
- **Batch the work:** each call costs ~14k input tokens. One call per task; `--continue` / `--conversation <id>` resumes when a follow-up is genuinely needed.

## Verify before reporting

Exit 0 and `status: "SUCCESS"` mean agy finished its turn — not that the task was done. agy will happily answer "cannot be read" (exit 0) when the premise of your prompt is wrong.

1. `jq -r .status` = `SUCCESS`
2. Sentinel line present in `.response` (or artifact file exists with expected content)
3. Premise in your prompt still true? If the answer says a file/field doesn't exist, check it yourself before believing the task was impossible.

**No verification = not done.**

## Common mistakes

| Symptom | Cause | Fix |
|---|---|---|
| agy hangs, produces nothing | Permission prompt with no TTY | `--settings '{"toolPermission":"always-proceed"}'` + `timeout` |
| `-p` ate a flag; prompt ignored | Flag order | All flags before `-p "<prompt>"` |
| Exit 0, answer is "X not found" | False premise in prompt | Verify premise; re-dispatch with corrected prompt |
| Reply garbled or truncated in chat | Piped raw stdout | `jq -r .response`, or read the artifact file |
