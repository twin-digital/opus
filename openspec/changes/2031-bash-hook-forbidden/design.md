# Design

## Context

- The lead session has `PreToolUse` hooks on `Agent` and on the write tools (`flow-hook.mjs`), and a `Bash` hook outside the repository (`<state>/tools/container-kill-hook.mjs`) that blocks a kill by name of the main process of the container. A hook of the lead settings also runs for each tool call of a subagent. The input of a subagent call has `agent_id`. The input of a lead call has no `agent_id`.
- `container-kill-hook.mjs` holds a small shell splitter (`split`, `strip`, `base`). This change gives the splitter a home in the repository (`shell-words.mjs`). `container-kill-hook.mjs` does not change (it is in the state folder).
- `heavy.mjs` already refuses a full UI run (`test:ui`, `playwright test` with no narrow argument) unless `WISHEM_UI_GATE=1`. A narrow UI run through `heavy.mjs` is permitted work (`flow/briefs-and-reviews.md`, "Full `test:ui`").
- `hook-faults.mjs` (`appendFault`) writes the fault rows of the hooks. `control-fixture.mjs` (`fresh`, `run`) gives a test state folder.
- The rule texts: R-001, R-004, R-009 (`control/rules/`), and item 2 of #2078 (moved to this issue in a comment of #2031).

## Goals / Non-Goals

**Goals:**

- Refuse each command that the spec `wishem/flow/bash-hook` names, for a subagent only.
- Give a reason that names the rule and the correct form, so that the agent corrects the command in one turn.

**Non-Goals:**

- No check of the brief. R-004 says "unless your brief gives you a UI test run". The hook cannot read the brief of a subagent from its input. `heavy.mjs` keeps its own rule for a full UI run.
- No check of a command that a script starts (for example `execSync('pnpm test')` in `node -e`). The hook sees only the command line.
- No check of the lead agent. The lead calls pass.
- No change of `lead-settings.json` or of `container-kill-hook.mjs` (both are outside the repository).

## Decisions

### D1: One shell-word module

`shell-words.mjs` exports `base`, `split`, and `strip`, with the behavior of the splitter of `container-kill-hook.mjs`:

- `split(text)` gives the simple commands (word lists). It ends a command at `;`, `|`, `&`, `(`, `)`, and a new line, outside quotes. It removes the quotes of a word: a word in quotes is one word. A `\` escapes the next character. A `$(...)` or backquote substitution gives its own commands (split again), and the outer word holds `$` in its place.
- `strip(words)` removes the assignments (`NAME=value`) and the wrappers in front of the program: `if`, `then`, `else`, `elif`, `do`, `while`, `until`, `!`, `{`, `command`, `exec`, `env`, `sudo`, `nohup`, `time`, `timeout`, `xargs`, `setsid`. After a wrapper, it also removes the options and a number of seconds (`60`, `5m`).
- `base(word)` is the last part of a path.

Alternative: a full shell parser package. Rejected: a new dependency for a small grammar, and the hook must start fast (timeout 10 s).

### D2: The walk and the rules

`bash-hook.mjs` exports `verdict(text)`. It walks the commands of `split(text)`:

- Each command goes through `strip`. An empty command is skipped.
- `sh`, `bash`, `zsh` with `-c <string>`: walk the string. `eval <words>`: walk the words joined with spaces.
- A run of `heavy.mjs`: the program is `node` and the first word that does not start with `-` has the base `heavy.mjs`. The words after it are one command, which goes through `strip` and the walk again, with the flag `heavy`. Under `heavy`, the rule R-004 does not apply. The other rules apply.
- The first rule that matches gives the result `{ rule, reason }`. No match in each command gives `null`.

The rules, in this order:

1. **kill**: the program is `pkill` or `killall`.
2. **R-009**: the program is `gh`. Skip `-R <v>` and `--repo <v>`. The next two words are `pr view`, `pr checks`, or `issue view`.
3. **R-001**:
   - `nvm install`; `nvm use|exec|run <v>` when the major of `<v>` (digits after an optional `v`) is not 26, or `<v>` is not a number (`lts/*`, `node`).
   - `n` with one or more arguments. `fnm install|use`. `volta install|fetch|pin` with a word `node` or `node@...`. `asdf install nodejs`. `pnpm env use|add`.
   - `npx`, `pnpx`, `pnpm dlx`, `npm exec` with a package word `node` or `node@...`. `npm install|i|add` with `-g` or `--global` and a word `node` or `node@...`.
   - `curl` or `wget` with a word that matches `/nodejs\.org\/(dist|download)|\/node-v\d/`.
   - A program word that matches `/\/node\/v(\d+)\./` with a major other than 26.
4. **R-004** (not under `heavy`): the program, after these forms:
   - `pnpm` (skip `--filter <v>`, `-F <v>`, `-C <v>`, `--dir <v>`, and the other options), `npm`, `yarn`: the next word is a heavy script, or `run` and then a heavy script, or `exec`/`dlx` and then a heavy program.
   - `npx`, `pnpx`: the first word that is not an option is a heavy program.
   - `turbo`: a word after `run`, or the first word, is a heavy task (`<package>#` removed).
   - `node` with the option `--test`.
   - A heavy program, also by path (`./node_modules/.bin/vitest`).
     A heavy script or task is `test`, `lint`, `typecheck`, `build`, or starts with `test:`, `lint:`, `typecheck:`, `build:`. A heavy program is `vitest`, `tsc`, `eslint`, `tsdown`, `playwright`, or `turbo` with a heavy task. A program with only the arguments `--version`, `-v`, `--help`, `-h` is not heavy.

The reasons (`<cmd>` is the simple command as words joined with one space, cut to 80 characters):

- kill: `pkill and killall are forbidden: stop a process by its PID with kill <pid> (<cmd>)`
- R-009: `R-009: use the REST API (gh api repos/twin-digital/opus/...), not gh pr view, gh pr checks, or gh issue view (<cmd>)`
- R-001: `R-001: use the default node (Node.js 26); do not download or select another Node.js (<cmd>)`
- R-004: `R-004: run it from the root of the worktree as node nodejs/wishem/docs/flow-scripts/heavy.mjs <cmd>`

Alternative: refuse only `pkill -f` (#2078 text). Rejected: the brief of this issue and the comment of #2031 forbid each `pkill` and `killall`.

### D3: The hook process

`hook(input, { state })` gives the answer object or `null`:

- `null` when `input.tool_name` is not `Bash`, `input.agent_id` is not a non-empty string, or `<state>/control/hook-off` exists.
- Else `verdict(input.tool_input?.command ?? '')`. `null` gives `null`. A result gives `{ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'bash-hook: command refused: <reason>' } }`.

The main block (under `isMain` of `main-guard.mjs`) reads stdin, parses JSON, calls `hook`, prints the answer as one line, and then calls `appendFault(state, { hook: 'bash-hook', kind: 'usage', reason })`. A throw at any step writes one line `<ISO time> bash-hook: <message>` to `<state>/control/hook-errors.log` (the folder is made when it is missing), prints nothing, and permits the command. The exit code is always 0. `state` is `WISHEM_STATE_DIR`, else `/workspace/.agent/wishem`.

Alternative: refuse on a crash (as the gates of `flow-hook`). Rejected: a fault of the hook would then stop each command of each subagent.

## Interfaces

All in `nodejs/wishem/docs/flow-scripts/`.

```js
// shell-words.mjs
export const base: (word: string) => string
export const split: (text: string) => string[][]
export const strip: (words: string[]) => string[]

// bash-hook.mjs
export const verdict: (text: string) => { rule: 'kill' | 'R-001' | 'R-004' | 'R-009', reason: string } | null
export const hook: (input: unknown, opts: { state: string }) => object | null
```

`hook-faults.mjs`: the JSDoc type of `hook` gets `'bash-hook'`. No code change.

## Examples

```console
$ echo '{"tool_name":"Bash","agent_id":"a1","tool_input":{"command":"cd /x && pnpm --filter @thrashplay/wishem-hub test"}}' | node nodejs/wishem/docs/flow-scripts/bash-hook.mjs
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"bash-hook: command refused: R-004: run it from the root of the worktree as node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-hub test"}}
$ echo '{"tool_name":"Bash","agent_id":"a1","tool_input":{"command":"node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-hub test"}}' | node nodejs/wishem/docs/flow-scripts/bash-hook.mjs
$ echo '{"tool_name":"Bash","agent_id":"a1","tool_input":{"command":"sudo pkill -f \"sleep 55\""}}' | node nodejs/wishem/docs/flow-scripts/bash-hook.mjs
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"bash-hook: command refused: pkill and killall are forbidden: stop a process by its PID with kill <pid> (pkill -f sleep 55)"}}
```

## Failure Modes

| Failure                                | Behavior                                                                               | Recovery                |
| -------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------- |
| Input is not JSON, or stdin read fails | One line in `control/hook-errors.log`; no output; exit 0; the command runs             | The owner reads the log |
| `hook-faults.csv` cannot be written    | `appendFault` writes to `hook-errors.log`; the deny stays                              | None needed             |
| A quote is not closed                  | `split` takes the rest of the text as one word; the walk goes on                       | None needed             |
| A false refusal                        | The agent reads the reason; the lead reports it; `control/hook-off` turns the hook off | A fix change            |

The hook writes only append lines. Two runs at one time add two rows.

## Risks / Trade-offs

- [A command in a script file or `node -e` is not seen] → The rule text in the brief stays.
- [A false refusal of a permitted command, for example `n` as a program name of a project tool] → The reason shows the command. The table tests hold the permitted forms of the flow (`git`, Prettier, `pnpm install`, `pnpm sync`, `gh api`, `heavy.mjs`, `check-change.mjs`, `ship.mjs`).
- [A subagent puts `heavy.mjs` as a word only to pass] → The rule needs `node` as the program and `heavy.mjs` as its script, so `echo heavy.mjs; pnpm test` is refused.

## Migration Plan

After the merge, the owner or the concierge adds the `Bash` entry (Task 3 writes it in `starting-the-lead.md`) to `lead-settings.json`, next to the entry of `container-kill-hook.mjs`. Rollback: remove the entry, or create `control/hook-off` (this also turns off `flow-hook`).

## Package Impact

No package. `nodejs/wishem/docs/flow-scripts/` is in no package. The changeset is empty.

## The test guide

Run the steps from the root of the worktree, in one shell.

1. `mkdir -p .superpowers && S=$PWD/$(mktemp -d .superpowers/tg-XXXX) && mkdir -p $S/control`. Result: no output.
2. `H=nodejs/wishem/docs/flow-scripts/bash-hook.mjs; j() { node -e 'console.log(JSON.stringify({tool_name:"Bash",agent_id:"a1",tool_input:{command:process.argv[1]}}))' "$1"; }`. Result: no output.
3. `j 'GH_ORG=twin-digital gh pr checks 5' | WISHEM_STATE_DIR=$S node $H`. Result: a deny with `R-009`.
4. `j 'cd x && timeout 60 bash -c "pnpm lint"' | WISHEM_STATE_DIR=$S node $H`. Result: a deny with `R-004`.
5. `j 'node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm lint' | WISHEM_STATE_DIR=$S node $H`. Result: no output.
6. `j 'nvm install 24' | WISHEM_STATE_DIR=$S node $H`. Result: a deny with `R-001`.
7. `j 'killall node' | WISHEM_STATE_DIR=$S node $H`. Result: a deny with `kill <pid>`. Then `cat $S/hook-faults.csv`. Result: the header and 4 rows `bash-hook,usage,`.
8. `j 'git commit -m "gh pr view and pkill"' | WISHEM_STATE_DIR=$S node $H; echo '{"tool_name":"Bash","tool_input":{"command":"pkill x"}}' | WISHEM_STATE_DIR=$S node $H`. Result: no output (quoted text; a lead call).
9. `echo 'not json' | WISHEM_STATE_DIR=$S node $H; echo $?; cat $S/control/hook-errors.log`. Result: `0` and one line with `bash-hook:`.

## Tests and fixtures

All tests use `node --test`. The process tests use `control-fixture.mjs` (`fresh`, `run`) with a state folder in `.superpowers/`. No test reads the real state folder or calls GitHub. No test starts a server or leaves a process.

- `shell-words.test.mjs`: `split` of a list (`;`, `&&`, `||`, `&`, a new line), a pipe, `$(...)`, backquotes, double and single quotes (one word), a `\` escape, a quote that is not closed; `strip` of assignments, each wrapper, `timeout 60`, `env -i`, `sudo -u x`; `base` of a path.
- `bash-hook.test.mjs`, `verdict` tables:
  - Refused (with the rule): each example of the spec; `gh -R twin-digital/opus issue view 3`; `pnpm test`, `pnpm run lint`, `pnpm -C nodejs/wishem/hub typecheck`, `pnpm build:docs`, `pnpm test:ui`, `npm test`, `npx vitest run x.test.ts`, `pnpm exec tsc --noEmit`, `turbo run build --filter x`, `turbo lint`, `./node_modules/.bin/eslint .`, `node --test a.test.mjs`, `echo heavy.mjs; pnpm test`, `x=$(pnpm test)`, `eval "pnpm test"`, `nvm use 24`, `n 24`, `fnm install 24`, `volta install node@24`, `pnpm env use --global 24`, `npx node@24 -v`, `npm i -g node@24`, `wget https://nodejs.org/download/release/v24.0.0/`, `/usr/local/share/nvm/versions/node/v24.1.0/bin/node x.mjs`, `pkill -P 12`, `xargs killall`.
  - Permitted (`null`): `gh api ...`, `gh pr create`, `gh issue list`, `git status`, `pnpm install`, `pnpm sync`, `pnpm exec prettier --write a.ts`, `pnpm exec openspec validate x --strict`, `tsc --version`, `nvm use 26`, `kill 1234`, `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm test`, `node nodejs/wishem/docs/flow-scripts/heavy.mjs sh -c "pnpm exec playwright test a.spec.ts --grep x"`, `node nodejs/wishem/docs/flow-scripts/check-change.mjs run`, `node nodejs/wishem/docs/flow-scripts/ship.mjs "m" --all`, `turbo prune x`, `echo "pnpm test"`, the commit of the spec.
  - The exact text of each of the four reasons, once.
- `bash-hook.test.mjs`, process (`run`): a deny prints the JSON of D3 and adds one row; the lead input, a `Read` input, and `hook-off` print nothing and add no row; `not json` gives exit 0, no output, and one `hook-errors.log` line; a folder in the place of `hook-faults.csv` gives the same deny and exit 0.

**Margins and repeat runs.** The test command sets `--test-timeout=30000`, more than 10 times the time of one run. No test has a hold point, a signal, or a wait. Run each new test file 5 times (one `heavy.mjs` call with a loop of 5 runs of `node --test --test-timeout=30000 <files>`), and the 5 runs pass.
