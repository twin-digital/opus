---
issue: https://github.com/twin-digital/opus/issues/2031
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

Subagents run commands that the owner rules forbid: `gh pr view` (R-009), `pnpm test` with no slot (R-004), `test:ui` with no slot (R-004), a download of Node.js (R-001), and `pkill -f` (#2078, item 2). The rules are text in the brief. Text does not stop the command. Section 7 item 4 of the rules review (concierge mail c469) and the retrospective of 2026-12-11 ask for a hook that refuses these commands.

## What Changes

- A new `PreToolUse` hook on the tool `Bash`: `nodejs/wishem/docs/flow-scripts/bash-hook.mjs`. It refuses a forbidden command of a subagent with `permissionDecision: deny` and a reason that names the rule and the correct form.
- The forbidden commands:
  - `gh pr view`, `gh pr checks`, `gh issue view` (R-009).
  - A lint, type check, test, or build command, and each `test:ui` or Playwright run, that does not run through `heavy.mjs` (R-004).
  - A download of Node.js, or a Node.js binary with a major version other than 26 (R-001).
  - `pkill` and `killall` (each form).
- A new module `shell-words.mjs` splits a command line into simple commands, so that the hook finds a command after `;`, `&&`, `|`, in `$(...)`, after a wrapper (`timeout`, `env`, `sudo`, `xargs`), and in the string of `sh -c`, `bash -c`, and `eval`.
- Each refusal adds one row to `hook-faults.csv` (hook `bash-hook`, class `usage`).
- Docs: `flow/scripts.md`, `flow/briefs-and-reviews.md` (new section "The Bash hook"), and the settings entry in `flow/starting-the-lead.md`.

## Capabilities

### New Capabilities

- `wishem/flow/bash-hook`: the hook refuses the forbidden commands of a subagent.

### Modified Capabilities

None.

## Impact

- Code: `nodejs/wishem/docs/flow-scripts/` (new `bash-hook.mjs`, `shell-words.mjs`, and their tests; one comment in `hook-faults.mjs`).
- Docs: `nodejs/wishem/docs/flow/scripts.md`, `flow/briefs-and-reviews.md`, `flow/starting-the-lead.md`.
- No package: `docs/flow-scripts/` is in no package. The changeset is empty.
- After the merge, the owner or the concierge adds the `Bash` entry to `lead-settings.json` (it is outside the repository). Until then the hook does nothing.
