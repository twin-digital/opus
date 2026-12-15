# Design

## Context

See proposal.md "Why". The live `<state>/lead-settings.json` has nine command entries in seven events. Five scripts are in the state folder (`resume-hook.mjs`, `no-subagent-compact.mjs`, `clock-hook.mjs`, `subagent-reap-hook.mjs`, `tools/container-kill-hook.mjs`). Five scripts are in the repository and run from `<state>/flow-main/nodejs/wishem/docs/flow-scripts/` (`flow-hook.mjs`, `subagent-stop-hook.mjs`, `lead-slot-hook.mjs`, and `send-message-hook.mjs` and `bash-hook.mjs`, which only the docs name). The hooks use these output forms:

- JSON on standard output: `flow-hook.mjs` (`permissionDecision`, `additionalContext`), `send-message-hook.mjs` (`deny`), `bash-hook.mjs` (`deny`), `lead-slot-hook.mjs` (`decision: block`), `resume-hook.mjs` (`SessionStart` `additionalContext`).
- Exit code 2 with a reason on standard error: `no-subagent-compact.mjs`, `tools/container-kill-hook.mjs`.
- Plain text on standard output: `clock-hook.mjs` (context of `UserPromptSubmit`).
- No output: `subagent-stop-hook.mjs`, `subagent-reap-hook.mjs`.

`resume-hook.mjs` reads the working folder of the session, so a rule must run in the working folder of the dispatcher. `resume-hook.mjs` and `lead-slot-hook.mjs` start detached children with `stdio: 'ignore'`.

## Goals / Non-Goals

Goals:

- A row of the table, merged and copied to `flow-main`, has an effect at the next call of its event.
- Each hook keeps its decision. A hook script does not change.

Non-Goals:

- The settings of the concierge (`concierge-settings.json`) and of the owner (`~/.claude/settings.json`, the drain guard of `lead-handover.md`).
- A rule for an event that has no settings entry. Such an event needs one settings entry and one new start, one time.
- A switch that turns off the dispatcher. `control/hook-off` stays a switch of `flow-hook.mjs` and `bash-hook.mjs`.

## Decisions

### D1: The rule table

`hook-rules.json` is a JSON array in `nodejs/wishem/docs/flow-scripts/`. Each row:

- `id`: a unique kebab-case name.
- `event`: the hook event name, for example `PreToolUse`.
- `match` (optional): a regular expression. It must match the full value of the key field (`^(?:<match>)$`). The key field is `tool_name` for `PreToolUse` and `PostToolUse`, `source` for `SessionStart`, and `trigger` for `PreCompact`. Other events have no key field: a row of such an event has no `match`.
- `script`: `flow:<file>` (relative to the folder of the table file) or `state:<path>` (relative to the state folder, `WISHEM_STATE_DIR` or `/workspace/.agent/wishem`).
- `timeout`: seconds, an integer from 1 to 25.

The rows, in this order:

| id                    | event              | match                                  | script                                | timeout |
| --------------------- | ------------------ | -------------------------------------- | ------------------------------------- | ------- |
| `resume`              | `SessionStart`     | `startup\|clear\|compact\|resume`      | `state:resume-hook.mjs`               | 10      |
| `no-subagent-compact` | `PreCompact`       | `auto`                                 | `state:no-subagent-compact.mjs`       | 10      |
| `dispatch`            | `PreToolUse`       | `Agent`                                | `flow:flow-hook.mjs`                  | 10      |
| `control-write`       | `PreToolUse`       | `Edit\|Write\|MultiEdit\|NotebookEdit` | `flow:flow-hook.mjs`                  | 10      |
| `send-message`        | `PreToolUse`       | `SendMessage`                          | `flow:send-message-hook.mjs`          | 10      |
| `bash-rules`          | `PreToolUse`       | `Bash`                                 | `flow:bash-hook.mjs`                  | 10      |
| `container-kill`      | `PreToolUse`       | `Bash`                                 | `state:tools/container-kill-hook.mjs` | 10      |
| `dispatched`          | `PostToolUse`      | `Agent`                                | `flow:flow-hook.mjs`                  | 10      |
| `returned`            | `SubagentStop`     | (none)                                 | `flow:subagent-stop-hook.mjs`         | 10      |
| `reap`                | `SubagentStop`     | (none)                                 | `state:subagent-reap-hook.mjs`        | 10      |
| `slots`               | `Stop`             | (none)                                 | `flow:lead-slot-hook.mjs`             | 10      |
| `clock`               | `UserPromptSubmit` | (none)                                 | `state:clock-hook.mjs`                | 5       |

The rows `control-write`, `send-message`, and `bash-rules` are in `starting-the-lead.md` step 2 and not in the live file. The table follows the docs. `container-kill` is in the live file and not in the docs. The table keeps it, and the docs get it.

Why JSON and not a module: the table is data. A JSON parse error is a fault that the test of the table finds before a merge. Why one table in the repository and not a second table in the state folder: one source, and a test reads each row.

`loadRules(file)` reads and checks the table. It throws an `Error` with the row number for each fault: not an array, a missing or duplicate `id`, a missing `event`, a `script` with no `flow:` or `state:` prefix, a `match` that does not compile, a `match` on an event with no key field, a `timeout` out of range.

### D2: The selection and the run

`hook-dispatch.mjs` is the script of each settings entry. Its steps:

1. Read all of standard input as text, and parse it as JSON. The event is `hook_event_name`.
2. Read the table with `loadRules`. The table file is `WISHEM_HOOK_RULES` when it is set (for tests), else `hook-rules.json` in the folder of the script.
3. `selectRules(rules, input)` gives the rows of the event whose `match` applies, in table order.
4. Run each selected rule at the same time: `spawn(process.execPath, [<script path>], { cwd: process.cwd(), env: process.env, detached: true })`. Write the raw input to its standard input and close it. Collect its standard output and standard error.
5. A rule ends at its `exit` event. The dispatcher then waits for the `close` event at most 200 ms, so that a child that keeps a pipe open does not hold the dispatcher.
6. At `timeout` seconds, the dispatcher kills the process group of the rule (`process.kill(-pid, 'SIGKILL')`), and the rule is a fault with the message `timeout <n> s`.
7. Classify each result (D3), record each fault (D4), merge the other results (D3), print, and exit.

`detached: true` makes the rule the leader of its own process group, so that the kill at a timeout also stops its children. A child that a rule starts with `detached: true` has its own group and stays.

On SIGTERM, SIGINT, or SIGHUP, the dispatcher kills the group of each running rule (`process.kill(-pid, 'SIGKILL')` in a try) and exits with code 0.

The settings entry has `timeout` 30. The longest rule timeout is 25 or less, so the dispatcher always ends before Claude Code stops it.

### D3: The classification and the merge

`classify(result)`:

- A spawn error, a signal, a timeout, or an exit code other than 0 and 2: a fault.
- Exit code 2: `block`, with the standard error.
- Exit code 0 and standard output that is empty after trim: `none`.
- Exit code 0 and standard output that starts with `{` after trim: `json`, with the parsed object. A parse error is a fault.
- Exit code 0 and other standard output: `text`.

`mergeResults(event, results)` gives `{ stdout, stderr, code }` from the results that are not faults, in table order:

- Each result is `none`: no output, code 0.
- One result is `block`, `json`, or `text`, and the others are `none`: the raw standard output, the raw standard error, and the exit code of that rule, with no change.
- A result is `block`: standard error is the standard error of each `block` result, then each `permissionDecisionReason` of a `deny` result and each `reason` of a `decision: block` result, in table order, joined with a new line. Code 2. No standard output.
- Two or more `json` results: one object. `hookSpecificOutput.permissionDecision` is the strongest one present (`deny`, then `ask`, then `allow`). `permissionDecisionReason` is the reasons of the rules with that decision, joined. `hookSpecificOutput.additionalContext` is each context, joined. `hookSpecificOutput.hookEventName` is the event. `decision` is `block` when a result has it, and `reason` is the reasons of the `block` results, joined. `continue` is `false` when a result has it, and `stopReason` is the first one. `systemMessage` is each message, joined. `suppressOutput` is `true` when each result that has it has `true`. Other keys: the first value wins. Code 0.
- `text` and `json` results: as above. When the event is `SessionStart` or `UserPromptSubmit`, each text goes at the end of `additionalContext`. For another event, the text is dropped.
- Two or more `text` results and no `json`: the texts, joined with a new line. Code 0.

"Joined" is with one new line, in table order, and each value is trimmed at the end.

### D4: The record of a fault

For each fault: `appendFault(state, { hook: 'hook-dispatch', kind: 'crash', reason: '<id>: <message>' })` and one line `<ISO time> hook-dispatch: <id>: <message>` in `<state>/control/hook-errors.log` (the folder is made when it does not exist). The message is `exit <code>`, `signal <name>`, `timeout <n> s`, `spawn <error message>`, or `bad JSON`, then `: ` and one line of standard error when there is one, at most 200 characters. The line is the first line that matches `^\w*Error\b` (the error line of a thrown error, for example `TypeError: x is not a function`), else the first line. An empty line adds nothing.

A fault of the dispatcher itself (standard input is not JSON, `hook_event_name` is missing, `loadRules` throws, an exception) writes one line `<ISO time> hook-dispatch: <message>` to `control/hook-errors.log`. The dispatcher then prints nothing and exits with code 0. A write fault of the log is ignored. The dispatcher always ends with code 0 or 2.

## Interfaces

All in `nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs` (not a package; JSDoc types):

```ts
type Rule = { id: string; event: string; match?: string; script: string; timeout: number }
type RuleResult = {
  rule: Rule
  code: number | null
  signal: string | null
  stdout: string
  stderr: string
  timedOut: boolean
  error?: Error
}
type Classified =
  | { kind: 'none' | 'text' | 'block'; result: RuleResult }
  | { kind: 'json'; result: RuleResult; value: Record<string, unknown> }
  | { kind: 'fault'; result: RuleResult; message: string }
type Output = { stdout: string; stderr: string; code: 0 | 2 }

export const loadRules: (file: string) => Rule[] // throws Error on a bad table
export const selectRules: (rules: Rule[], input: Record<string, unknown>) => Rule[]
export const scriptPath: (rule: Rule, dirs: { table: string; state: string }) => string
export const classify: (result: RuleResult) => Classified
export const mergeResults: (event: string, items: Classified[]) => Output // items with no fault
export const runRule: (rule: Rule, path: string, raw: string) => Promise<RuleResult>
export const dispatch: (raw: string, opts: { table: string; state: string }) => Promise<Output>
```

`hook-faults.mjs`: the JSDoc type of `hook` and the header comment add `'hook-dispatch'`.

## Examples

The settings entry of each of the seven events (`SessionStart`, `PreCompact`, `PreToolUse`, `PostToolUse`, `SubagentStop`, `Stop`, `UserPromptSubmit`):

```json
"PreToolUse": [
  {
    "hooks": [
      {
        "type": "command",
        "command": "node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs",
        "timeout": 30
      }
    ]
  }
]
```

A subagent call of `Bash` with `pkill node`: the rules `bash-rules` and `container-kill` run. `bash-rules` prints a `deny` with the reason of `kill <pid>`. `container-kill` exits 0 with no output. The dispatcher prints the `deny` of `bash-rules` with no change.

A fault: `container-kill` throws `TypeError: x is not a function`. `hook-faults.csv` gets `2026-12-12T10:00:00.000Z,hook-dispatch,crash,"container-kill: exit 1: TypeError: x is not a function"`, and `control/hook-errors.log` gets `2026-12-12T10:00:00.000Z hook-dispatch: container-kill: exit 1: TypeError: x is not a function`. The `deny` of `bash-rules` stays.

## Failure Modes

| Failure                                                                   | Behavior                                                               | Recovery                                                                                           |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| A rule crashes, or its JSON is bad                                        | Fault row and log line; other rules apply                              | Correct the script; the next call uses it                                                          |
| A rule runs too long                                                      | Its group is killed at its timeout; fault                              | Correct the script or raise its `timeout` (at most 25)                                             |
| The dispatcher gets SIGTERM, SIGINT, or SIGHUP                            | The group of each running rule is killed; exit 0                       | None needed                                                                                        |
| A script is missing (a `state:` file that the state folder does not hold) | Node exits 1: fault                                                    | Restore the file, or remove the row                                                                |
| The table is not valid                                                    | Log line; no rule runs; each call permits (no output)                  | The test of the table stops a bad table before the merge; revert the table and refresh `flow-main` |
| A refresh of `flow-main` runs during a call                               | The call reads the old copy or the new copy (atomic symlink switch)    | None needed                                                                                        |
| Two calls at the same time                                                | Each call is a separate process; rules write their own files as before | None needed                                                                                        |

Each run of the dispatcher is idempotent to the same degree as its rules. It adds no write of its own, except the fault records.

```mermaid
sequenceDiagram
  participant CC as Claude Code
  participant D as hook-dispatch.mjs
  participant T as hook-rules.json
  participant R as rule scripts
  participant F as hook-faults.csv / hook-errors.log
  CC->>D: hook input (stdin)
  D->>T: read and check the table
  D->>R: spawn each selected rule, input on stdin
  R-->>D: exit code, stdout, stderr
  alt fault of a rule
    D->>F: one row and one line
  end
  D-->>CC: merged output, exit 0 or 2
  alt bad input or bad table
    D->>F: one log line
    D-->>CC: no output, exit 0
  end
```

## Risks / Trade-offs

- [Each tool call now starts the dispatcher, also for a tool with no rule] → about 50 ms of Node.js start for each tool call. The dispatcher imports only Node.js modules, `hook-faults.mjs`, `main-guard.mjs`, and `state-dir.mjs`. It starts a rule only when the rule applies.
- [A bad table turns off each gate] → the test of the table reads the real file; the hooks also fail open today on a crash.
- [`bash-rules`, `control-write`, and `send-message` are new in the live lead] → they are the documented design of merged changes (#2031, G4, PR #2382). The rollback below turns them off.
- [A `state:` rule runs a file that the repository does not hold] → the test uses stub scripts at the same paths; a missing file gives a fault, not a stop.

## Migration Plan

1. Merge. Refresh `flow-main` (`starting-the-lead.md` step 1).
2. The owner or the concierge copies `<state>/lead-settings.json` to `<state>/lead-settings.json.bak-2102`, and replaces its object `hooks` with the seven entries of the dispatcher ("Examples"). `model`, `autoCompactWindow`, and `env` stay.
3. Start the lead again one time (with the drain of `lead-handover.md`). After the start, the context has the resume text. After the first subagent `Bash` call and the first `Write`, `hook-faults.csv` has no new `hook-dispatch` row, and `control/hook-errors.log` has no new `hook-dispatch` line.

`refresh-flow-main.mjs` checks the table of the new folder after the `agents.mjs` check and before the symlink switch: `run('node', ['--input-type=module', '-e', <code>], repo)`, where `<code>` imports `loadRules` from the file URL of `<new folder>/nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs`, calls it on `<new folder>/nodejs/wishem/docs/flow-scripts/hook-rules.json`, and on a throw prints only `error.message` to standard error and exits 1. A bad table stops the refresh: the output is `refresh-flow-main: FAILED: hook rules: row <n>: ...; flow-main is not changed`, exit 1, and the new folder is removed. Both paths go into `<code>` with `JSON.stringify`.

Rollback: copy `lead-settings.json.bak-2102` back and start the lead again. To turn off one rule with no new start, remove its row, merge, and refresh `flow-main`.

## Package Impact

No package. The files are in `nodejs/wishem/docs/`, which no `package.json` owns. The plan commit adds the empty changeset `.changeset/2102-00-plan.md`.

## The test guide

Run the steps from the root of the worktree, in one shell. The results are the results after the change.

1. `mkdir -p .superpowers && S=$PWD/$(mktemp -d .superpowers/tg-XXXX) && mkdir -p $S/control $S/tools && D=nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs`. Result: no output.
2. `echo 'import { readFileSync } from "node:fs"; process.exit(JSON.parse(readFileSync(0, "utf8")).agent_id === undefined ? 0 : 2)' > $S/no-subagent-compact.mjs && echo 'console.log("UTC now: test")' > $S/clock-hook.mjs && echo 'throw new TypeError("x is not a function")' > $S/tools/container-kill-hook.mjs`. Result: no output. (The tests use stubs too, and no test reads the real files; see "Tests and fixtures". Here the `container-kill` stub throws, to show the record of a fault.)
3. `echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","agent_id":"a1","tool_input":{"command":"pkill node"}}' | WISHEM_STATE_DIR=$S node $D; echo "exit $?"`. Result: one `deny` line whose reason holds `kill <pid>`, then `exit 0`.
4. `cat $S/hook-faults.csv; cat $S/control/hook-errors.log`. Result: the header, one row `bash-hook,usage,...`, one row `hook-dispatch,crash,"container-kill: exit 1: ...TypeError..."`, and one log line `hook-dispatch: container-kill: exit 1:`.
5. `echo '{"hook_event_name":"PreCompact","trigger":"auto","agent_id":"a1"}' | WISHEM_STATE_DIR=$S node $D; echo "exit $?"`. Result: `exit 2`.
6. `echo '{"hook_event_name":"UserPromptSubmit","prompt":"hi"}' | WISHEM_STATE_DIR=$S node $D`. Result: `UTC now: test`.
7. `echo '{"hook_event_name":"PreToolUse","tool_name":"Grep","tool_input":{}}' | WISHEM_STATE_DIR=$S node $D; echo "exit $?"`. Result: `exit 0` only.
8. `F=$PWD/nodejs/wishem/docs/flow-scripts; node -e 'const r=require(process.argv[1]+"/hook-rules.json").map((x)=>({...x,script:x.script.replace("flow:","flow:"+process.argv[1]+"/")}));r.push({id:"grep-test",event:"PreToolUse",match:"Grep",script:"state:clock-hook.mjs",timeout:5});console.log(JSON.stringify(r))' $F > $S/rules.json`, then the command of step 7 with `WISHEM_HOOK_RULES=$S/rules.json`. Result: `UTC now: test` and `exit 0` (a new row has an effect at the next call).
9. `echo 'not json' | WISHEM_STATE_DIR=$S node $D; echo "exit $?"; tail -1 $S/control/hook-errors.log`. Result: `exit 0` and one line `hook-dispatch:`.

Step 8 needs a `flow:` path that `scriptPath` accepts as absolute: `scriptPath` joins a relative `flow:` path with the table folder and keeps an absolute one.

## Tests and fixtures

All tests are in `hook-dispatch.test.mjs` (`node --test`). No test reads the real state folder. Each test that spawns a process has a timeout of 10 s or more (3 times the expected time) and kills each process that it starts, also on a failure (in `finally`). Each state folder comes from `fresh()` of `control-fixture.mjs`, with `ENV` of that module.

- Table (Task 1): the real `hook-rules.json` loads, and it has the twelve rows of D1 (id, event, match, script, timeout), in order. `loadRules` throws, with the row number, for each fault of D1. `selectRules`: an anchored match (`Bash` does not match `BashOutput`), a row with no match, another event, `SessionStart` by `source`, `PreCompact` by `trigger`. `scriptPath`: `flow:` relative and absolute, `state:` with a state folder.
- Merge (Task 2): `classify` for each case of D3. `mergeResults` for each case of D3: all `none`; one output unchanged (byte for byte, also its exit code); `block` with `json`; `deny` with `allow` (the reason of the deny, the context of the allow); `ask` with `allow`; two `block` decisions; `continue: false`; text with JSON for `SessionStart`, and for `Stop` (dropped); two texts. The line of a fault (D4): for code 1 and the standard error of a thrown error (`file:///x/container-kill-hook.mjs:1\nthrow new TypeError("x is not a function")\n^\n\nTypeError: x is not a function\n    at file:///x/container-kill-hook.mjs:1:7\n\nNode.js v26.13.1\n`) the message is `exit 1: TypeError: x is not a function`; for `boom\nmore` it is `exit 1: boom`; for `\nlater` it stays `exit 1`.
- Process (Task 3): a rule that exits 1 and a rule that denies (a third stub rule throws `new TypeError("x is not a function")`; its fault row reason is `<id>: exit 1: TypeError: x is not a function`) (the deny and one fault row and one log line, with the ID); a timeout (a rule of 1 s: the stub rule writes its PID to `<S>/rule.pid`, then waits 20 s; the test spawns the dispatcher with `timeout` 8000 ms and `killSignal` SIGKILL, has `{ timeout: 20000 }`, and in `finally` reads `rule.pid` and runs `process.kill(-pid, 'SIGKILL')` in a try; the result is a fault with `timeout`, and the dispatch ends in less than 5 s, expected about 1.2 s); a stop (the stub rule writes `<S>/ready`, then waits 20 s: the hold point is the file, not a delay; the test waits for the file with its own limit of 5 s, sends SIGTERM to the dispatcher, checks within 5 s that `process.kill(pid, 0)` of the rule throws ESRCH, and in `finally` kills the group of the rule); a missing script; bad JSON output; bad input; a bad table (`WISHEM_HOOK_RULES`); no rule applies; a new row in a temporary table runs at the next call; the rule gets the input, the working folder, and the environment of the dispatcher.
- Equivalence (Task 3), with the real table: for each case, run the rule script directly with one fresh state folder, and the dispatcher with a second fresh state folder made the same way. Compare the exit code and the standard output (replace ISO times with one token before the compare when a hook prints a time). The cases: `flow-hook.mjs` on an `Agent` input that it refuses (use an input of `flow-hook.test.mjs`); `flow-hook.mjs` on a `Write` into the control folder (G4 deny); `send-message-hook.mjs` on a `SendMessage` input to a returned agent (deny); `bash-hook.mjs` on `pkill node` of a subagent (deny) and of the lead (no output); `flow-hook.mjs` on a `PostToolUse` `Agent` input; `subagent-stop-hook.mjs` (no output, and both state folders get a `returned` event); `lead-slot-hook.mjs` on a `Stop` input of `lead-slot-hook.test.mjs`. For the `state:` rules `no-subagent-compact`, `clock`, and `container-kill`, write stub scripts at their paths in each state folder, with the input, output, and exit code of the real hook ("Context"); no test reads or copies the real files. `no-subagent-compact.mjs`: `import { readFileSync } from 'node:fs'; process.exit(JSON.parse(readFileSync(0, 'utf8')).agent_id === undefined ? 0 : 2)`. `clock-hook.mjs`: `console.log(\`UTC now: ${new Date().toISOString()}. Use this time.\`)`. `tools/container-kill-hook.mjs`: `import { readFileSync } from 'node:fs'; if ((JSON.parse(readFileSync(0, 'utf8')).tool_input?.command ?? '').includes('sleep infinity')) { console.error('Blocked: test'); process.exit(2) }`. Compare a direct run with a run through the dispatcher (exit code, standard output, and standard error): `PreCompact` `auto`with`agent_id`(code 2) and with no`agent_id`(code 0, no output);`UserPromptSubmit`(the text, compared after the time is replaced);`PreToolUse` `Bash`of the lead (no`agent_id`) with the command `pkill -f "sleep infinity"`(code 2, standard error`Blocked: test`, no standard output) and with `ls`(code 0, no output). For`resume`and`reap`, put stub scripts at their paths with the output form of each hook ("Context"), and check that the dispatcher gives the stub output for the event and match of the row.
- Refresh (Task 4), in `refresh-flow-main.test.mjs`: the fixture commit of `beforeEach` adds a stub `hook-dispatch.mjs` (`import { readFileSync } from 'node:fs'; export const loadRules = (f) => { const r = JSON.parse(readFileSync(f, 'utf8')); if (!Array.isArray(r)) throw new Error('hook rules: row 1: bad'); return r }`) and `hook-rules.json` (`[]`) under `nodejs/wishem/docs/flow-scripts/`, so the present tests pass. New test 'a bad hook-rules.json: FAILED, exit 1, flow-main and the folders as before': a second commit sets `hook-rules.json` to `{}`; the result is code 1, the output holds `FAILED: hook rules: row 1: bad`, `flow-main` points to the folder of the first run, and no new `flow-main-*` folder stays. The test 'a failing agents.mjs' stays unchanged (agents.mjs runs first).
- Five repeat runs of the full file after Task 3, with no failure.
