# Design

## Context

See proposal.md "Why". The current state:

- `flow-hook.mjs` (`nodejs/wishem/docs/flow-scripts/`) is the `PreToolUse` hook of the lead session. It refuses with `deny(reason, what)`. The deny sites are: `control/hold`; `roleFault`; no `model`; `modelFault`; gate G1 (`finalReviewFault`); gate G2 (`fixerFault`); the dispatch check (`dispatchCheck`); gate G4 (`guardWrite`); the catch block ("gate <G> cannot decide: <error>"). It writes no fault row.
- `dispatch-check.mjs` `dispatch(argv)` sets one flag `bad` and returns `{ output: USAGE, code: 2 }`. It does not say which option is wrong.
- `role.mjs` gives `roleFault` and `modelFault`. `dispatch-check.mjs` also uses `modelFault`.
- `lead-slot-hook.mjs` is only in the state folder (`<state>/lead-slot-hook.mjs`). It imports `scanAgents`, `slotView`, and `softCaps` from `<state>/tools/agents-lib.mjs`. It has no test in the repository.
- `<state>/hook-faults.csv` exists with 165 backfilled rows. The format: header `time,hook,class,reason`; `time` from `toISOString()` (with milliseconds); `reason` always in double quotes, the refusal text with no `flow-hook: dispatch refused: ` prefix, cut at 160 characters.
- The lead card (`docs/flow/lead-card.md`) has no brief head. `lead-card.test.mjs` checks the index of the card.
- `docs/flow-scripts/` is in no package. Tests run with `node --test`.

## Goals / Non-Goals

**Goals:**

- One fault row for each deny and each Stop block, with the classes of ruling R3.
- Texts that show the exact input to give.
- One source of the brief head for the hooks and the lead card.

**Non-Goals:**

- The back-off of the Stop block. It is the Question issue #1959.
- A change of the state folder: the change does not edit `<state>/lead-slot-hook.mjs`, `<state>/tools/agents-lib.mjs`, or `lead-settings.json` (ruling R2).
- A change of what the hooks permit or refuse. Only the texts and the rows change.

## Decisions

### D1: One module writes the fault rows

`hook-faults.mjs` exports `appendFault`. It makes the row, adds the header when the file does not exist or is empty, and appends with one `appendFileSync` call. It catches each error and writes one line `<ISO time> <hook>: hook-faults: <message>` to `control/hook-errors.log` (in its own `try`, so that it never throws). Both hooks call it. The reason cell: replace each run of white space with one space, trim, cut to the first 160 characters (`slice(0, 160)`), double each `"`, and put the cell in `"`. The other cells have no quotes. This is the format of the backfilled rows.

Alternative: a row writer in each hook. Rejected: two writers of one file drift apart.

### D2: flow-hook gives each deny its class

`flow-hook.mjs` replaces each `deny(...)` call of a refusal with `refuse(kind, reason, what)`. `refuse` records `{ kind, reason }` in a module variable and returns the same answer as `deny`. After the answer is printed, the main block calls `appendFault` one time when a refusal was recorded. The catch block calls `appendFault` with the class `crash` when it prints a deny. The class map (ruling R3):

| Deny site                                                                        | Class     |
| -------------------------------------------------------------------------------- | --------- |
| `control/hold` exists                                                            | `correct` |
| `roleFault`, no `model`, `modelFault`                                            | `usage`   |
| G1 or G2 "cannot decide" with `NO_CHANGE` (the description names no change)      | `usage`   |
| G1, G2 (each other text), G4                                                     | `gate`    |
| dispatch check: no `Check:` line, a `"` with no end, a fault of the options      | `usage`   |
| dispatch check: `dispatch()` gives exit code 1 (`DISPATCH no`, `DISPATCH error`) | `correct` |
| catch block: "gate <G> cannot decide: <error>"                                   | `crash`   |

The `reason` is the text after `flow-hook: <what> refused: `. A `PostToolUse` input and an allowed call add no row. The work event `dispatch-refused` does not change.

### D3: One source of the brief head

`brief-head.mjs` exports `checkLine(role)` and `briefHead(role, issue)`. `role.mjs` exports `DELEGATION_ROLES`, the roles that the flow starts with `--delegation`: `ruling`, `break-test`, `plan-review`, `flow-review`, `ci-fix-review`, `diagnosis`, `audit`, `escalation`, `ab-judge`, `scout-runner`, `scout`, and `tester`. The implementer of the task checks the list against `flow/rulings.md`, `flow/break-tests.md`, `flow/limits.md`, and the briefs of the plan review and the flow review, and reports each role that differs. `checkLine(role)` gives `Check: --delegation --total <n> --row "<row>"` for a role of `DELEGATION_ROLES`. For each other role it gives `Check: --implementers <n> --total <n> --stability-running <n> --stability-ready <n> --row "<row>"`, and for the role `fable-slot` it adds ` --fable-running <n>` before `--row`. `briefHead` (the lead card and the Stop text) uses `checkLine(role)`, so it shows the form of the role; with the default role `<role>` it shows the implementation form. `briefHead` gives three lines: `Role: <role>`, `Issue: #<issue>`, and `checkLine(role)`. The defaults are `<role>` and `<n>`. The line is valid for each role of `ROLE_MODELS` (with the option `--delegation` for a role of `DELEGATION_ROLES`) when each `<n>` is a number and `<row>` is a text: a test proves it with `argvFaults` (D4) and the options that the hook gives.

### D4: dispatch-check names each fault of its options

`dispatch-check.mjs` exports `argvFaults(argv)`. It has no side effect and reads no file. It does each check that now sets `bad`, and returns one text for each fault, in the order of the options of `USAGE`, for example `--total needs a number`, `--implementers is missing`, `--issue and --row go together`, `--role names no role`. `dispatch()` calls it first. When the list is not empty, it returns `{ output: "not valid: <faults joined with '; '>\n" + USAGE, code: 2 }`. Exit code 2 does not change.

### D5: Clearer texts

All new texts put the fault first, so that the 160 characters of the row keep it. Texts can have more lines: the first line is the fault.

- **Check line** (`flow-hook.mjs` `dispatchCheck`). A `"` with no end keeps its text. Else the hook collects, in one list: each option of `HOOK_OPTIONS` in the line (`--<name> is an option that the hook gives or that the line must not have`; `--agent` is in `HOOK_OPTIONS`, but the hook does not give it, so its text is `--agent is an option that the line must not have`), then `argvFaults` of the line with those options and their values removed and the options of the hook added. A non-empty list gives `dispatch check: the line Check is not valid: <faults joined with '; '>.` and the next line `A valid line for the role <role>: <checkLine(role)>`. The hook calls `dispatch()` only when the list is empty.
- **No Check line.** `dispatch check: the brief has no line Check. Start the brief with these lines:` and then `briefHead(role, issue)`. `issue` is the issue of the brief or the description, else `<n>`.
- **Role first line** (`role.mjs` `roleFault`). The name is the first word after `Role:` (letters, digits, and `-`). When it is a role: `write the first line as exactly "Role: <name>", with no other text. Put the other text on the next lines. The first line is "<line>".` Else: `write the first line as exactly "Role: <name>" with one role (roles: <list>). The first line is "<line>".`
- **Model** (`role.mjs` `modelFault(role, model, ownerRule, source)`). With no owner rule: `the role <role> (<source>) uses the model <models joined with ' or '>, not <model>. Give model "<first model>" on the Agent call.` `source` comes from the new `roleSource({ agent, brief })`: `from the agent <agent>`, `from the line "Role: <name>"`, or `the brief has no Role line, so the role is other`. With no `source`, the parenthesis is not there (`dispatch-check.mjs`). The owner-rule text does not change. `dispatch-check.mjs` gives the same new text through `modelFault` with no `source`, so `scripts.md` and `milestones/token-use.md` quote it.

The other texts do not change.

### D6: lead-slot-hook.mjs in the repository

`docs/flow-scripts/lead-slot-hook.mjs` is a copy of `<state>/lead-slot-hook.mjs` with these changes only (ruling R2):

- It exports `hook(input, deps)`, which does the steps of the old main block and returns the output object or `null`. The main block reads stdin, calls `hook` with `defaultDeps()`, and prints the output.
- `deps` holds `state`, `lib`, `now`, and `notify`. `lib()` returns `{ scanAgents, slotView, softCaps }`. The default imports `join(STATE_DIR, 'tools', 'agents-lib.mjs')` (`state-dir.mjs`, with `pathToFileURL`) at run time. The text has no machine path.
- `freeSlots({ agents, caps, soft, slotView })` takes `slotView` as an input.
- Each block calls `appendFault(state, { hook: 'lead-slot-hook', kind: 'stop', reason })`.
- The block reason is the old text, then a new line, `A valid brief head:`, and `briefHead()`.
- It keeps the checks of `control/hook-off`, `control/hold`, the pace, `lead-stops.csv`, and the stop ping.

## Interfaces

```js
// hook-faults.mjs
export const FAULTS_FILE = 'hook-faults.csv'
export const FAULTS_HEADER = 'time,hook,class,reason'
/** @param {{ hook: 'flow-hook' | 'lead-slot-hook', kind: 'usage' | 'correct' | 'gate' | 'crash' | 'stop', reason: string, now?: Date }} row */
export const faultRow = (row) => string // one line with no '\n'
export const appendFault = (state, row) => void // never throws

// brief-head.mjs
export const checkLine = (role = '<role>') => string
export const briefHead = (role = '<role>', issue = '<n>') => string // three lines joined with '\n'

// dispatch-check.mjs
export const argvFaults = (argv) => string[] // [] when the options are valid

// role.mjs
export const roleSource = ({ agent, brief } = {}) => string
export const modelFault = (role, model, ownerRule, source) => string | null

// lead-slot-hook.mjs
export const freeSlots = ({ agents, caps, soft, slotView }) => ({ free, limit, used }) | null
export const stopLine = (input, slots, now) => string | null
export const throttled = (soft, pace) => boolean
export const decide = (input, slots) => ({ decision: 'block', reason }) | null
export const hook = async (input, deps) => object | null
```

## Examples

Results after the change. A Check line with faults (one deny, two lines of reason):

```text
flow-hook: dispatch refused: dispatch check: the line Check is not valid: --issue-number is an option that the hook gives or that the line must not have; --implementers is missing; --total needs a number; --stability-running is missing; --stability-ready is missing.
A valid line for the role implementer: Check: --implementers <n> --total <n> --stability-running <n> --stability-ready <n> --row "<row>"
```

The row of it:

```text
2026-12-11T09:14:03.120Z,flow-hook,usage,"dispatch check: the line Check is not valid: --issue-number is an option that the hook gives or that the line must not have; --implementers is missing; --total"
```

A model refusal: `flow-hook: dispatch refused: the role other (the brief has no Role line, so the role is other) uses the model sonnet or haiku, not opus. Give model "sonnet" on the Agent call.`

The lead card block and the end of the Stop reason (`briefHead()`):

```text
Role: <role>
Issue: #<n>
Check: --implementers <n> --total <n> --stability-running <n> --stability-ready <n> --row "<row>"
```

## Failure Modes

| Failure                                             | Behavior                                                                      | Recovery                         |
| --------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------- |
| `hook-faults.csv` not writable (a folder, no space) | One line in `control/hook-errors.log`; the answer and exit code do not change | The owner reads the error log    |
| `hook-errors.log` also not writable                 | Nothing is written; the hook does not throw                                   | None needed                      |
| Two hooks append at the same time                   | Each row is one `appendFileSync` of one short line; rows do not mix           | None needed                      |
| `<state>/tools/agents-lib.mjs` missing              | `lead-slot-hook` writes one line to `hook-errors.log` and does not block      | The concierge restores the file  |
| The file exists with no header                      | Rows are appended; no header is added                                         | None (the backfill has a header) |

The append is not idempotent: a hook that runs two times for one call writes two rows. The hooks run one time for each call.

## Risks / Trade-offs

- [A reason has more lines; Claude Code may show it in one line] → The first line holds the fault; the next lines only show the valid input.
- [The repository hook depends on the concierge-side `agents-lib.mjs`, which CI does not test] → The tests inject `lib`; the owner decides on a repository home (reported, ruling R2).
- [A change of the texts breaks the tests that match the old texts] → Task 3 updates `role.test.mjs`, `dispatch-check.test.mjs`, `flow-hook.test.mjs`, and `flow-hook-check.test.mjs`.

## Migration Plan

After the merge and the refresh of `flow-main`, the lead agent sends a `request` mail to the concierge: point the Stop entry of `lead-settings.json` at `<state>/flow-main/nodejs/wishem/docs/flow-scripts/lead-slot-hook.mjs`, and remove the state-folder copy. Until then, the state-folder copy runs with no rows. Rollback: point the entry back at the state-folder copy.

## Package Impact

No package changes. `nodejs/wishem/docs/` is in no package. The change has one empty changeset.

## Open Bug issues

No open `Bug` issue of `app:wishem` touches the hooks or `dispatch-check.mjs`.

## The test guide

Results are the results after the change. Run the steps from the root of the worktree, in one shell.

1. Make a state folder: `mkdir -p .superpowers && S=$PWD/$(mktemp -d .superpowers/tg-XXXX) && mkdir -p $S/control && echo '{"caps":{"total":9,"implementers":2},"gates":{"hookCheck":false}}' > $S/control/limits.json`. Result: no output.
2. Run `echo '{"tool_name":"Agent","tool_input":{"subagent_type":"general-purpose","model":"opus","description":"#1956 x","prompt":"Do it.\n"}}' | WISHEM_STATE_DIR=$S WISHEM_NO_GITHUB=1 node nodejs/wishem/docs/flow-scripts/flow-hook.mjs`. Result: a deny whose reason holds `the role other (the brief has no Role line, so the role is other) uses the model sonnet or haiku, not opus`. Then `cat $S/hook-faults.csv`. Result: the header and one `flow-hook,usage,"the role other ...` row.
3. Turn the check on (`echo '{"caps":{"total":9,"implementers":2}}' > $S/control/limits.json`) and run the hook as in step 2 (with `WISHEM_STATE_DIR=$S WISHEM_NO_GITHUB=1`) with the prompt `"Role: implementer\nIssue: #1956\nCheck: --total x --issue-number 5\n"`, `subagent_type` `implementer`, and no `model`. Result: a deny that names `--issue-number`, `--implementers`, `--total`, `--stability-running`, and `--stability-ready`, and a second line with the valid line of the role implementer. One more `usage` row.
4. Run `touch $S/control/hold` and step 2 again. Result: the hold deny, and one `flow-hook,correct,` row. Then `rm $S/control/hold`.
5. Make a stub: `mkdir -p $S/tools && echo 'export const scanAgents=()=>({agents:[]});export const slotView=()=>({work:[]});export const softCaps=()=>({implementers:2})' > $S/tools/agents-lib.mjs`. Run `echo '{}' | WISHEM_STATE_DIR=$S node nodejs/wishem/docs/flow-scripts/lead-slot-hook.mjs`. Result: `{"decision":"block","reason":"2 implementation slot(s) are free ...` that ends with the three lines of the brief head. One `lead-slot-hook,stop,` row.
6. Run `rm $S/hook-faults.csv && mkdir $S/hook-faults.csv` and step 2 again. Result: the same deny as step 2, exit code 0, and one new line in `$S/control/hook-errors.log` with `flow-hook:`.

## Tests and fixtures

All tests use `node --test`, `control-fixture.mjs` (`fresh`, `run`), and a state folder in `.superpowers/`. No test reads the real state folder or calls GitHub.

- `hook-faults.test.mjs`: `faultRow` with a short reason, a reason with `"`, a reason with new lines, a reason of 300 characters (160 before the quotes are doubled); `appendFault` to a new file, to an empty file, to a file with rows (no second header); a folder in the place of the CSV (one line in `hook-errors.log`, no throw).
- `flow-hook.test.mjs`: one test for each row of the class map of D2, each with exactly one new row of the right class and reason; an allowed dispatch and a `PostToolUse` input add no row; a CSV that is a folder gives the same deny.
- `flow-hook-check.test.mjs`: the texts of D5 for the Check line and for no Check line; each row is `usage` or `correct`.
- `brief-head.test.mjs`: the exact text of `briefHead()`; for each role of `ROLE_MODELS`, `argvFaults` of `checkLine(role)` (with numbers, a row text, and the options that the hook gives for the role) is empty.
- `dispatch-check.test.mjs`: `argvFaults` gives one text for each fault and `[]` for a valid line; `dispatch()` with two faults gives both in the first line and exit code 2.
- `role.test.mjs`: the new first-line texts (a role, and no role) and the model text with each `roleSource`.
- `lead-slot-hook.test.mjs`: `hook` with an injected `lib`: a block with its reason and its row; a second stop (`stop_hook_active`) passes with no row; no free slot gives no block and no row; `hold` and `hook-off` give nothing; a `lib` that throws gives one `hook-errors.log` line and no block. One run of the script with a stub `tools/agents-lib.mjs` in the state folder.
- `lead-card.test.mjs`: the block of "The brief head" equals `briefHead()`; the item "At a dispatch" of `autonomous-flow.md` links it.

**Margins and repeat runs.** Each run of a script by a test (`run()` of `control-fixture.mjs`) has a `timeout` of 10 s: the run takes less than 1 to 2 s, so the limit is at least 3 times the expected time. The command of the tests sets `--test-timeout=30000`, which is more than the limit of one run. Each `lead-slot-hook` test injects `notify`, so no detached process starts, and the run of the main block has no stop-ping file. No test leaves a process behind, on a pass or on a failure. No test has a hold point, a signal, a start event, or a restored value. Run each new or changed test file 5 times (one `heavy.mjs` call with a loop of 5 runs of `node --test --test-timeout=30000 <files>`), and the 5 runs pass.
