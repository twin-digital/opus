# wishem/flow/bash-hook Specification

## Purpose

A `PreToolUse` hook on the tool `Bash` refuses each command of a subagent that an owner rule forbids, so that the rule does not depend on the text of a brief.

## Requirements

### Requirement: The hook refuses the forbidden GitHub commands

The hook SHALL refuse a command of a subagent that runs `gh pr view`, `gh pr checks`, or `gh issue view`, also after the global options `-R <repo>` and `--repo <repo>`. The reason SHALL name R-009 and the REST form `gh api repos/twin-digital/opus/...`.

#### Scenario: gh pr view is refused

- **WHEN** a subagent runs `GH_ORG=twin-digital gh pr view 12 --json state`
- **THEN** the hook answers `permissionDecision` `deny` with a reason that holds `R-009`

#### Scenario: gh api is permitted

- **WHEN** a subagent runs `GH_ORG=twin-digital gh api repos/twin-digital/opus/pulls/12`
- **THEN** the hook prints nothing

### Requirement: The hook refuses a heavy command that does not run through heavy.mjs

The hook SHALL refuse a lint, type check, test, or build command of a subagent, and each `test:ui` or Playwright run, when no enclosing command is a run of `heavy.mjs` (`node <path>/heavy.mjs <command>`). design.md D2 lists the heavy scripts, tasks, and programs. A run with only `--version` or `--help` is not heavy. The reason SHALL name R-004 and `heavy.mjs`. Inside a run of `heavy.mjs`, this requirement does not apply: `heavy.mjs` applies its own rule for a full UI run.

#### Scenario: pnpm test with no slot is refused

- **WHEN** a subagent runs `pnpm --filter @thrashplay/wishem-hub test`
- **THEN** the hook answers `deny` with a reason that holds `R-004` and `heavy.mjs`

#### Scenario: The same command through heavy.mjs is permitted

- **WHEN** a subagent runs `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-hub test`
- **THEN** the hook prints nothing

#### Scenario: A UI run with no slot is refused

- **WHEN** a subagent runs `pnpm exec playwright test style-guide.spec.ts`
- **THEN** the hook answers `deny` with a reason that holds `R-004`

### Requirement: The hook refuses a download of Node.js and another Node.js

The hook SHALL refuse a command of a subagent that downloads or selects a Node.js (the forms of design.md D2, rule R-001: `nvm`, `n`, `fnm`, `volta`, `asdf`, `pnpm env`, a package run or a global install of `node`, and `curl` or `wget` of a Node.js archive). It SHALL also refuse a program path that holds `/node/v<major>.` with a major version other than 26. The reason SHALL name R-001.

#### Scenario: A download of Node.js 24 is refused

- **WHEN** a subagent runs `curl -fsSLO https://nodejs.org/dist/v24.11.0/node-v24.11.0-linux-x64.tar.xz`
- **THEN** the hook answers `deny` with a reason that holds `R-001`

#### Scenario: The Node.js of the machine is permitted

- **WHEN** a subagent runs `/usr/local/share/nvm/versions/node/v26.13.1/bin/node --version`
- **THEN** the hook prints nothing

### Requirement: The hook refuses pkill and killall

The hook SHALL refuse each command of a subagent whose program is `pkill` or `killall`, with each option and each pattern. The reason SHALL tell the agent to stop a process by its PID (`kill <pid>`).

#### Scenario: pkill -f is refused

- **WHEN** a subagent runs `pkill -f "vitest run"`
- **THEN** the hook answers `deny` with a reason that holds `kill <pid>`

### Requirement: The hook finds a command in each part of a command line

The hook SHALL check each simple command of the line: each part of a list and of a pipe, each `$(...)` and backquote substitution, the command after the assignments and the wrappers of design.md D1, and the string of `sh -c`, `bash -c`, and `eval`. A word in quotes SHALL count as one argument, so the text of a quoted argument is not a command.

#### Scenario: A command after a wrapper in a list is refused

- **WHEN** a subagent runs `cd /tmp && timeout 60 bash -c "pnpm lint"`
- **THEN** the hook answers `deny` with a reason that holds `R-004`

#### Scenario: Quoted text is not a command

- **WHEN** a subagent runs `git commit --no-verify -m "refuse gh pr view and pkill"`
- **THEN** the hook prints nothing

### Requirement: The hook applies only to a subagent

The hook SHALL check only a `PreToolUse` input with `tool_name` `Bash` and a non-empty `agent_id`. For each other input, and while the file `control/hook-off` of the state folder exists, it SHALL print nothing. It SHALL always exit with code 0.

#### Scenario: The lead agent is not checked

- **WHEN** the input has no `agent_id` and the command is `pnpm test`
- **THEN** the hook prints nothing

#### Scenario: The switch turns the hook off

- **WHEN** `control/hook-off` exists and a subagent runs `pkill node`
- **THEN** the hook prints nothing

### Requirement: Each refusal adds one fault row and a crash permits the command

Each refusal SHALL add one row to `<state>/hook-faults.csv` with `appendFault` of `hook-faults.mjs`: hook `bash-hook`, class `usage`, and the reason with no prefix. When the hook cannot read its input or fails, it SHALL write one line to `control/hook-errors.log` and permit the command.

#### Scenario: A refusal adds one row

- **WHEN** the hook refuses `gh issue view 5`
- **THEN** `hook-faults.csv` gets exactly one new row with `bash-hook,usage,`

#### Scenario: Input that is not JSON permits the command

- **WHEN** the input is `not json`
- **THEN** the hook prints nothing, exits with code 0, and `control/hook-errors.log` gets one line with `bash-hook:`
