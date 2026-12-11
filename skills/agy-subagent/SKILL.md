---
name: agy-subagent
description: Use when starting any coding, editing, or shell task in this session, and whenever an agy call hangs, waits on a permission prompt, or exits 0 without doing the work.
---

# Delegating to agy (headless subagent)

## Overview

`agy -p "<prompt>"` runs a full coding agent (Gemini) on one job, no TTY. Disk is the handoff medium: agy writes files, you verify them. One command per job — agy never sees the conversation.

Default seat: this session **orchestrates**, agy **does the work**. There is no
subagent layer — `agy` runs from `bash` in this session.

## Default route — agy first

Decide the route BEFORE reading files, writing code, or running commands.
agy is the DEFAULT, not the fallback. Inline is the exception.

| Predicate on the request | Route |
|---|---|
| Needs omp-only tools: `lsp`, `codegraph_*`, `browser`, `computer`, `mcp__*`, `recall`/`retain`, `skill://`, `agent://` | Native path, this session |
| Answer already fully in context, or a one-line edit needing no lookup | Do it inline |
| Everything else — file edits, shell commands, code reading, investigation, design, multi-step work | One `bash` call running `agy` — the runner (below) when a fast definitive checker exists, else the direct call. Nothing else touches the files. |

Named roles — `scout`, `reviewer`, `security-reviewer`, `researcher`,
`implementer*`, `fixer-*`, `final-reviewer` — stay spawnable when a skill
requires one. They still write files through `agy`, not by hand.

Brief — agy gets no context you don't type:

```
TASK: <what to build, absolute paths, exact artifact>
RULES: Work under <dir>. Do not touch files outside it.
ACCEPTANCE: <command that must exit 0>; final line RESULT: <sentinel>
```

| Red flag (you are about to skip agy) | Reality |
|---|---|
| "It's faster if I just do it" | Every inline file edit is a token-costly tool turn you have to verify anyway. One agy call covers the whole task. |
| "I need to look at the files first" | That reading belongs in the brief; agy reads them. Only a route-predicate tool forces inline. |
| "The task is small" | Small + file/shell = cheapest agy call there is. Small + omp-tool = inline. |
| "agy might get it wrong" | Verification is the gate, not the route. Dispatch, then check. |

No confirmation prompt to the user. Run agy, then report the verified result.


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

## The runner — one verified dispatch

`scripts/run_verified.sh` wraps the call in a machine gate, from the target
workspace:

```bash
bash {{AGY_FIRST_RUNNER}} standard|mechanical PROMPT -- CHECK [ARG ...]
```

CHECK is supplied by the orchestrator: trusted, read-only, repeatable, and it
must prove the requested final state, not just a green build. The runner runs
CHECK first — already passing, it prints `VERIFIED already-satisfied` with
zero worker calls. Otherwise it dispatches one `agy` call, re-runs CHECK, and
prints `VERIFIED after-dispatch` or exactly one `UNVERIFIED <reason>` line. It
never re-dispatches, overrides permissions, or trusts anything from the
worker's reply.

- The injected bootstrap spells the path out in the example above; reading this
  file directly, the runner is `../../scripts/run_verified.sh` relative to this
  SKILL.md's directory.
- `mechanical` adds `--effort low` — only when the exact target and
  transformation are specified, no diagnosis or design, and CHECK is cheap and
  definitive. `standard` otherwise.
- Batch related edits into one dispatch with one acceptance command.
- No fast definitive checker? Use the direct call under its `timeout` and
  verify the evidence yourself; read-only investigations may return evidence
  instead of writing files.
- Ambiguous failure: inspect actual state first. A second dispatch is only for
  verified missing work with a corrected brief — never an automatic replay.
- Work needing user confirmation never goes through an unattended retry, and
  blanket permission grants are never recommended.

## Prompt rules

- **Self-contained:** file paths, expected artifact, constraints. agy has no context from you.
- **Named artifact:** "Write the result to <path>" beats parsing prose — files on disk are verifiable.
- **Sentinel:** the final `RESULT: <sentinel>` proves the turn completed; encode the result in it (e.g. `RESULT: 21 test files`) so a wrong answer can't hide behind `DONE`.
- **Batch work:** each call costs ~14k input tokens. One call per task; resume a follow-up with `--conversation <id>` (from the JSON), never `--continue` (most-recent race).

## Verify before reporting

Exit 0 and `status: "SUCCESS"` mean agy finished its turn — not that the task was done. agy will happily answer "cannot be read" (exit 0) when the premise of your prompt is wrong. The runner runs this gate for you; on the direct call you own it.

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
| Checker green before dispatch | Work already done | Runner exits 0 at zero launches — don't dispatch |
| CHECK taken from the worker's reply | Worker output is not trusted | Orchestrator supplies CHECK; never eval worker-provided commands |
