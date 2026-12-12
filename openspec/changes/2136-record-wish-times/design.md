# Design

## Context

See proposal.md "Why". All paths are in `nodejs/wishem/` unless the path says otherwise.

- `agent/src/adapters/claude-stream.ts` (`createClaudeStream`) reads the stream of `claude -p --output-format stream-json`. `line()` gives `StreamStep[]`: only `{ type: 'tool' }` and `{ type: 'stop' }`. It keeps the `result` line only for `finish()`, and drops `duration_api_ms`, `num_turns`, and `usage`.
- `agent/src/adapters/claude.ts` maps each `tool` step to `onEvent({ type: 'tool', name })`. `adapters/scripted.ts` calls `onEvent` after each tool call. `AdapterEvent` (`adapters/types.ts`) has only the type `tool`. `workbench-app/tests/wish-box-agent.ts` is one more adapter that sends `tool` events.
- `agent/src/runner/attach.ts` (`attachAgent`, `handleWish`) pushes `event.name` of each event to `used` (the tools of the wish), and sends a `WishReport` (`wishes/wish-list.ts`) for each event and at the end. `reportOf`, `wishKey`, `parseWishReport`, `setEntry`, and the undo `kept` entries copy the fields of a report one by one.
- `agent/src/mcp.ts` `register` wraps each `tool.run(context, args)`. The context is one object for each MCP request (`createMcpHandler` in `tool-server.ts` makes a new `McpServer` for each request), and holds `checker` and `session` (the `SessionState` of `sessions.ts`).
- `context.checker.checkCode` is called by `tools/check-code.ts`, `tools/write-code.ts`, and `tools/input-map.ts`. The checker has a queue (`check/queue.ts`); the time of a call includes the wait.
- `workbench-app/scripts/start.ts` `startWorkbench` calls `attachAgent` with `options.agent ?? createClaudeAdapter(...)`. The model folder `model` always has a value (default `modelFolder`). `construct-manager/src/task-storage.ts` writes `.wishem/tasks.json` of the same folder with a temporary file and a rename.
- `workbench-app/scripts/call-tools.ts` and `src/start.tools.play.test.ts` show how a script starts the real workbench with a product, starts `play` (`constructInputs.start('play')`), and reads `play` through its link.

## Goals / Non-Goals

**Goals:**

- One time record for each wish, made from the stream, the tool server, and the checker, with no new process and no new package.
- Numbers for the two ways of work on the same fixture game: a wish (tool calls and checks) and a hand save.

**Non-Goals:**

- A view of the times in the page. The totals are in the part `agent`, so a later change can show them.
- A change that makes a wish faster. #2137 does the first one.
- The time of the model of a real run in the bench case. The bench case has no real model. The note takes the model time of a real wish from its record when the owner runs one.

## Decisions

### D1: The stream gives `turn` and `usage` steps

`StreamStep` gets two types:

- `{ type: 'turn', id, outputTokens? }` for each `assistant` line with a string `message.id`. `outputTokens` is `message.usage.output_tokens` when it is a whole number of 0 or more. The step comes before the `tool` steps of the same line.
- `{ type: 'usage', apiMs?, turns?, outputTokens? }` for a `result` line after `init`, from `duration_api_ms`, `num_turns`, and `usage.output_tokens`. A value that is not a whole number of 0 or more is left out. A `result` line before `init` gives no step (it is an error line).

`line()` gives no step after a `stop`, as now. `finish()` does not change. The Claude adapter passes each `turn` and `usage` step to `onEvent` with the same fields. `AdapterEvent` becomes a union of the three types.

Lines with the same message ID are one turn: the Claude command writes one line for each content block of a message. The agent subsystem keeps the first time of receipt and the last `outputTokens` of each ID (D3). Alternative: one turn for each line. Rejected: one message with text and two tool calls would count as three turns.

### D2: The tool server times each call

`register` of `mcp.ts` measures each call with `performance.now()`:

```ts
;async (args) => {
  const start = performance.now()
  let checkMs = 0
  const timed = {
    ...context,
    checker: timedChecker(context.checker, (ms) => {
      checkMs += ms
    }),
  }
  let result: ToolResult | undefined
  try {
    result = await tool.run(timed, args)
    return toCallToolResult(result)
  } finally {
    context.onCall?.({ tool: tool.name, start, ms: performance.now() - start, checkMs, ok: result?.ok === true })
  }
}
```

`timedChecker` (new file `agent/src/check/timed.ts`) gives a `CodeChecker` whose `checkCode` adds the time from its call to its result or its error. `resolvePackage` and `close` pass through. The per-call checker gives the check time of each call with no shared state, also when two calls run at one time.

`ToolContext` gets `onCall?: (row: CallRow) => void`. `tool-server.ts` gives `onCall: session.addCall`. `sessions.ts` keeps the rows of each open session in an array, at most `MAX_CALL_ROWS` (2000), and counts the dropped rows. `WishSession` gets `calls(): { rows: readonly CallRow[]; dropped: number }`. A row after the close of the session is dropped with no count.

The MCP layer checks the arguments against the schema before it calls the handler. A call that fails this check never reaches `register`, so it gets no row. This is the one exception to "one row for each tool call", and the spec names it.

Alternative: `CodeCheck.ms` from the checker. Rejected: a refused check (`CodeCheckError`) gives no `CodeCheck`, and each tool would have to add the time itself.

### D3: The agent subsystem makes the record

In `handleWish`, just before `adapter.run`, the subsystem keeps `startedAt` (ISO time) and `t0 = performance.now()`. The `onEvent` callback:

- `tool`: as now (the tools and the report). Only this type changes `used`.
- `turn`: adds a turn row `{ id, atMs }` the first time it gets the ID, with `atMs = performance.now() - t0`, and sets `outputTokens` of that row when the event gives it. At most 2000 turn rows.
- `usage`: keeps the last `usage` event.

After the adapter returns (also for a stop and a failure), before `session.close()`, it reads `session.calls()` and makes `WishTimes` with `wishTimes()` (new file `agent/src/runner/times.ts`, a pure function):

- `totalMs`: `performance.now() - t0`.
- `toolMs`: the sum of the `ms` of the rows. `checkMs`: the sum of `checkMs`.
- `modelMs`: `max(0, totalMs - toolMs)`. It is the time outside tool calls: the model, the Claude command, and the transport. The README says this.
- `calls`: the number of rows plus `dropped`. `turns`: `usage.turns` when it has a value, else the number of turn rows.
- `apiMs` and `outputTokens`: from `usage` when it has them. `outputTokens` else is the sum of the `outputTokens` of the turn rows, when one row has them.
- Each ms value is rounded to a whole number. The `startMs` of a call row is `row.start - t0`, rounded, and not less than 0.

The end report gets `times` (the totals, D4). The subsystem writes the end line as now, and then the line of the spec "The terminal gets the time totals of each wish". Then it calls `options.onTimes?.(record)` and awaits it. A throw or a rejection gives `wishem: agent: the time record of wish <wish> was not kept: <message>`. A wish that fails before the adapter (`fail()`) or ends before the adapter starts (a stop during the store of the wish) gets no record. `close()` during a wish gives no report and no record, as now.

### D4: The totals in the part `agent`

`WishEntry` and `WishReport` get `times?: WishTimeTotals`. `parseWishReport` refuses a `times` that is not an object with the six whole numbers of 0 or more, or with an optional key that is not such a number. `setEntry`, `reportOf`, `wishKey` (add `report.times ?? null`), and the `kept` entries carry `times` like `reply`. A report with no `times` removes it. The running reports carry no `times`.

### D5: The workbench writes the file

`startWorkbench` gives `attachAgent` the option `onTimes: wishTimesWriter({ folder: model, log })`. `wishTimesWriter` (new file `workbench-app/scripts/wish-times.ts`) writes `JSON.stringify(record, null, 2)` to `<model>/.wishem/wish-times/<wish>.json.tmp`, renames it, then lists the `.json` files of the folder and removes the oldest by `mtimeMs` above `MAX_WISH_TIME_FILES` (200). It makes the folder with `mkdir({ recursive: true })`. A failure gives the line of the spec and resolves. It does not throw, so the D3 line does not show for a failed write. Writes run one at a time (a promise chain), because two wishes can end close together only through a close, and the order of the files does not matter.

The wish ID is checked by the wish list (`wish-<uuid>`), so it is a safe file name.

### D6: The bench case

`workbench-app/scripts/bench-wish.ts` (script `bench:wish` in `package.json`, run with `node`). It uses `startWorkbench` from `start.ts` with ports 0, `viewTypes: false`, a secrets file in the temporary folder, and `agent: createScriptedAdapter(script)`.

- Fixture (`workbench-app/src/bench/wish-fixture.ts`, a pure module): `wishFixture()` gives the files of the model folder, the product folder (6 component types `Room`, `Guard`, `Hero`, `Door`, `Light`, `Score`, each with 4 to 6 fields, one entity each), 6 product scripts with sidecars (handlers for `time/advance` and custom handlers, about 180 lines each), and 6 product views with sidecars. The layout of the files follows `sample-product/`. `writeFixture(folder)` writes them. `fixtureCalls()` gives the 34 calls: 12 reads, then 22 writes in the order `S1 S2 S1 V1 S3 S2 S4 V2 S1 S5 V1 S3 V3 S2 S4 V2 S5 S1 V3 S3 V1 S4` (S = script, V = view; 14 script writes on 5 scripts, 8 view writes on 3 views). Write n of a file adds the line `const step<n> = <n>` before the default export, so each write changes the code and passes the check. #1432 gives only "5 scripts and 3 views (22 changes)". The split of 14 script writes and 8 view writes, the 12 reads, and the order of the calls are assumptions of this plan, and the measurement note says so.
- The hand save script is `Score`. Its `time/advance` handler sets the field `mark` to a constant. Save k writes the file with the constant `1000 + k`. The case reads `product-code` of the workbench hub every 10 ms until the text of the file is the new text (time A), and reads `play` through its link every 10 ms until `mark` is `1000 + k` (time B). The resolution of each time is 10 ms plus the time of one read, which is small beside the expected time of about 300 ms. The case prints the interval in the hand save line. The limit of each save is 30 s.
- The case starts `play` after the replay, so that a write of the replay restarts no construct.
- Options: `--runs <n>` (default 3), `--out <folder>` (default `.results` of the package; a relative path starts at the folder of the package), `--keep` (keep the fixture folder of the last run and print `bench-wish: fixture at <folder>`), and `--small` (2 scripts, 2 views, 2 reads and 3 writes, 2 hand saves; for the test of the case only).
- Output: one line for each tool name, one line of totals, and one line of hand saves (see "Examples"); one result file `wish-tools-<UTC time>.json` in `--out`.
- Exit codes: 0, 1 (a run failed: a refused call, a wish that is not `done`, no record file, or all saves timed out), 2 (a wrong option).

Alternative: the case in `bench`. Rejected: a hand save goes through the code storage and the construct manager of `startWorkbench`, which is in `workbench-app`, and `bench` does not depend on it.

### D7: Docs

- `agent/README.md`: the events of an adapter (`turn`, `usage`), the record, `WishSession.calls()`, `onTimes`, the meaning of the model time.
- `workbench-app/README.md`: a section "The time record of a wish" under "The agent subsystem", and a section "Measure the time of a wish" with `pnpm bench:wish`.
- `docs/architecture/`: D8.
- `docs/README.md`: add the entry `measurements/` to "Files" and a row to "What to read" that links `measurements/wish-time.md`.
- `docs/measurements/wish-time.md` (new): the date, the commit, the machine (`nproc`, memory), the command, the table of the bench output, and the split of the 446 s wish that the numbers give. It states that the model time of a real wish comes from its record.

### D8: The diagrams

In `docs/architecture/render.mjs`, add the entity diagram `entities-wish-times` after `entities-session-log` (the same form as `entities-task-facts`), and a relationship from the agent subsystem to the model folder in the component diagram of the workbench process, with the label of the spec. In `docs/architecture/README.md`, add the section "Entity diagram: the wish times" after "Entity diagram: the session log" (picture, text of the spec scenario, table of the entities with the schema link `runner/times.ts`), and add the write to the row "Agent subsystem" of the component table. Add one sentence to the description of `components-workbench-process` in `render.mjs` (line 2954), and the same sentence to the alt text of the picture in the README (line 246), after the sentence about the task storage and before the sentence about the session log: "The agent subsystem gives the time record of each wish to the start script, which writes .wishem/wish-times/<wish>.json of the model folder." In the row "Model folder" of the container table (README line 119), add that `.wishem/` also holds `.wishem/wish-times/`, one file of the time record for each wish, at most 200 files, which only the workbench process writes. Run `node nodejs/wishem/docs/architecture/render.mjs`, then `--check`. The diagram adds no container: the file is in the model folder.

## Interfaces

Package `@thrashplay/wishem-agent`:

```ts
// adapters/types.ts
export type AdapterEvent =
  | { type: 'tool'; name: string }
  | { type: 'turn'; id: string; outputTokens?: number }
  | { type: 'usage'; apiMs?: number; turns?: number; outputTokens?: number }

// adapters/claude-stream.ts
export type StreamStep =
  | { type: 'tool'; name: string }
  | { type: 'turn'; id: string; outputTokens?: number }
  | { type: 'usage'; apiMs?: number; turns?: number; outputTokens?: number }
  | { type: 'stop'; problem: AgentProblem }

// tools/types.ts
export interface CallRow {
  tool: string
  start: number
  ms: number
  checkMs: number
  ok: boolean
}
export interface ToolContext {
  /* ... */ readonly onCall?: (row: CallRow) => void
}

// check/timed.ts
export const timedChecker: (checker: CodeChecker, add: (ms: number) => void) => CodeChecker

// sessions.ts
export const MAX_CALL_ROWS = 2000
export interface WishSession {
  /* ... */ calls(): { rows: readonly CallRow[]; dropped: number }
}

// wishes/wish-list.ts
export interface WishTimeTotals {
  totalMs: number
  modelMs: number
  toolMs: number
  checkMs: number
  calls: number
  turns: number
  apiMs?: number
  outputTokens?: number
}
export interface WishEntry {
  /* ... */ times?: WishTimeTotals
}
export interface WishReport {
  /* ... */ times?: WishTimeTotals
}

// runner/times.ts
export interface TurnTime {
  id: string
  atMs: number
  outputTokens?: number
}
export interface CallTime {
  tool: string
  startMs: number
  ms: number
  checkMs: number
  ok: boolean
}
export interface WishTimes {
  version: 1
  wish: string
  startedAt: string
  totals: WishTimeTotals
  turns: readonly TurnTime[]
  calls: readonly CallTime[]
  droppedCalls: number
}
export const wishTimes: (input: {
  wish: string
  startedAt: string
  t0: number
  end: number
  turns: readonly TurnTime[]
  usage?: Extract<AdapterEvent, { type: 'usage' }>
  calls: { rows: readonly CallRow[]; dropped: number }
}) => WishTimes

// runner/attach.ts
export interface AgentOptions {
  /* ... */ onTimes?: (times: WishTimes) => void | Promise<void>
}
```

The barrel `src/index.ts` exports `WishTimes`, `WishTimeTotals`, `TurnTime`, `CallTime`, `CallRow`, and `MAX_CALL_ROWS`.

Package `@thrashplay/wishem-workbench-app` (private):

```ts
// scripts/wish-times.ts
export const MAX_WISH_TIME_FILES = 200
export const wishTimesWriter: (options: {
  folder: string
  log: (line: string) => void
}) => (times: WishTimes) => Promise<void>

// src/bench/wish-fixture.ts
export interface FixtureFiles {
  [relativePath: string]: string
}
export const wishFixture: () => FixtureFiles
export const writeFixture: (folder: string) => Promise<void>
export const fixtureCalls: () => { tool: string; arguments: Record<string, unknown> }[]
export const handSaveText: (k: number) => string
```

## Data Model

New types: `WishTimeTotals`, `WishTimes`, `TurnTime`, `CallTime`, `CallRow`. Changed: `WishEntry`, `WishReport`, `AdapterEvent`, `StreamStep`, `ToolContext`, `WishSession`.

```mermaid
classDiagram
  class WishEntry { wish; status; tools; changes; times? }
  class WishTimeTotals { totalMs; modelMs; toolMs; checkMs; calls; turns; apiMs?; outputTokens? }
  class WishTimes { version 1; wish; startedAt; droppedCalls }
  class TurnTime { id; atMs; outputTokens? }
  class CallTime { tool; startMs; ms; checkMs; ok }
  WishEntry "1" --> "0..1" WishTimeTotals : times
  WishTimes "1" --> "1" WishTimeTotals : totals
  WishTimes "1" --> "0..*" TurnTime : turns
  WishTimes "1" --> "0..*" CallTime : calls
```

The file `.wishem/wish-times/<wish>.json` (store: the workbench model folder):

```mermaid
erDiagram
  WishTimes ||--o{ TurnTime : Holds
  WishTimes ||--o{ CallTime : Holds
  WishTimes { string wish PK; string startedAt; object totals }
  TurnTime { string wish FK; number index; string id; number atMs }
  CallTime { string wish FK; number index; string tool; number ms; number checkMs }
```

## Sequence

```mermaid
sequenceDiagram
  participant A as attachAgent
  participant C as Claude adapter
  participant T as tool server (register)
  participant K as checker
  participant W as start.ts writer
  A->>C: run(request), t0
  C-->>A: onEvent turn / tool / usage
  C->>T: tools/call writeScript
  T->>K: checkCode (timed)
  K-->>T: CodeCheck or CodeCheckError (checkMs)
  T->>T: session.addCall(row)
  C-->>A: result
  A->>T: session.calls()
  A->>A: wishTimes(), end report with times, terminal line
  A->>W: onTimes(record)
  W->>W: write tmp, rename, prune to 200
  W-->>A: resolved (failure: one line)
```

## Examples

Terminal lines of a wish:

```
wishem: agent: wish wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73 done, 22 changes
wishem: agent: wish wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73 times: total 446.0 s, model 301.2 s, tools 144.8 s, checks 92.3 s, 22 calls, 31 turns
```

A failed write:

```
wishem: .wishem/wish-times/wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73.json cannot be written: EACCES: permission denied, open '/home/d/game/model/.wishem/wish-times/wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73.json.tmp'
```

The record file (shortened):

```json
{
  "version": 1,
  "wish": "wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73",
  "startedAt": "2026-12-12T09:14:03.120Z",
  "totals": {
    "totalMs": 446000,
    "modelMs": 301200,
    "toolMs": 144800,
    "checkMs": 92300,
    "calls": 22,
    "turns": 31,
    "apiMs": 288400,
    "outputTokens": 48210
  },
  "turns": [{ "id": "msg_01", "atMs": 3120, "outputTokens": 410 }],
  "calls": [{ "tool": "readScript", "startMs": 3400, "ms": 12, "checkMs": 0, "ok": true }],
  "droppedCalls": 0
}
```

The bench case (the numbers are an example):

```
$ pnpm --filter @thrashplay/wishem-workbench-app bench:wish --runs 3
bench-wish: run 1 of 3: done, 22 changes, 34 calls
bench-wish: readScript: 18 calls, median 9 ms, max 31 ms, check median 0 ms
bench-wish: readView: 18 calls, median 8 ms, max 22 ms, check median 0 ms
bench-wish: writeScript: 42 calls, median 2410 ms, max 4180 ms, check median 2290 ms
bench-wish: writeView: 24 calls, median 1980 ms, max 3320 ms, check median 1870 ms
bench-wish: totals: median total 96.4 s, tools 95.1 s, checks 90.2 s
bench-wish: hand save: 5 saves, code median 310 ms, max 520 ms, play median 1240 ms, max 1810 ms, 0 timeouts
bench-wish: result in .results/wish-tools-2026-12-12T09-20-11Z.json
$ pnpm --filter @thrashplay/wishem-workbench-app bench:wish --runs zero
bench-wish: the number of runs zero is not a whole number of 1 or more
(exit code 2)
```

## Failure Modes

| Failure                                                                   | Behavior                                                                                                         | Recovery                                    |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| The stream has no `result` line (a kill)                                  | No `usage` event. `turns` is the number of turn rows, no `apiMs`.                                                | None needed.                                |
| A tool call throws                                                        | `finally` adds the row with `ok: false`; the MCP layer gives the error as now.                                   | None needed.                                |
| A call ends after the session closes                                      | The row is dropped with no count.                                                                                | None needed.                                |
| More than 2000 calls or turns                                             | The first 2000 rows stay; `droppedCalls` counts calls. Totals use only kept turns when no `usage`.               | None needed.                                |
| The write of the file fails (disk, permission, a file at the folder path) | One line; the wish keeps its status; no temporary file is left when the rename fails (remove it, ignore errors). | The next wish writes again.                 |
| Two workbenches on one model folder                                       | Each writes its own wish IDs; the prune can remove a file of the other.                                          | Accepted: the files are local measurements. |
| The prune fails to list or remove                                         | The line of the failed write is not given; the prune error is ignored, and the next write tries again.           | Next write.                                 |
| Bench: a save never reaches `play`                                        | Timeout after 30 s, counted; the case goes on.                                                                   | Exit code 1 only when all 5 time out.       |

The write of a record is idempotent: the same record gives the same file. The prune is idempotent.

## Risks / Trade-offs

- [The model time holds the start of the Claude command and the transport] → The README says so, and `apiMs` from the `result` line gives the API time when the command gives it.
- [Two calls at one time make `toolMs` larger than the wall time] → The Claude command calls tools one at a time now. The README says that `toolMs` is a sum.
- [The bench case is slow (about 2 minutes for one run) and needs no Docker] → The full case is a script, not a CI test. `src/bench-wish.test.ts` is in `src/`, so each normal test run and CI run it with `--small`. This adds the expected time of that run (see "Tests and fixtures") to each CI run.
- [The fixture is not the real game of #1382] → It has the same size (6 scripts, about 1,100 lines, 6 views) and the same number of writes. The note says this.

## Migration Plan

No migration. An entry with no `times` stays correct. An old workbench page reads the part with an unknown key and ignores it. The new folder `.wishem/wish-times` is under `.wishem/`, which is in the `.gitignore` of a project.

## Package Impact

| Package                            | Published | Bump  | Why                                                                          |
| ---------------------------------- | --------- | ----- | ---------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | private   | minor | New adapter events, call rows, `WishTimes`, `times` on the entry, `onTimes`. |
| `@thrashplay/wishem-workbench-app` | private   | minor | Writes the wish times files; new script `bench:wish`.                        |

No other package changes behavior. `workbench-app/tests/wish-box-agent.ts` keeps its `tool` events.

## Open Bug issues

No open Bug issue of `app:wishem` touches the files of this change. The plan review checked all 14 open Bug issues of `app:wishem` on 2026-12-12 (REST list), for example #1761, #1660, and #1647.

## The test guide

Each result is the result after the change. `W` is the worktree of the change. Run from `$W`. The steps run no UI test and use no port of `docs/flow/ports.md`.

1. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app bench:wish --runs 1 --out $W/.superpowers/tg-bench`. Result: the lines of "Examples" with `run 1 of 1: done, 22 changes, 34 calls`, a hand-save line with `0 timeouts` or fewer than 5, exit code 0, and one file `wish-tools-*.json` in `.superpowers/tg-bench`.
2. Run the command of step 1 again with `--keep`. The case prints `bench-wish: fixture at <folder>` and keeps that folder. Run, then `ls <folder>/model/.wishem/wish-times/`. Result: one file `wish-<uuid>.json` whose `totals.calls` is 34, whose `calls` has 34 rows, and where each `writeScript` row has `checkMs` more than 0. The test `bench-wish.test.ts` checks the same for the `--small` run (see "Tests and fixtures").
3. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.wish-times.test.ts`. Result: the cases pass: a wish writes the file, a hand edit of a product script after the wish keeps the file (a code storage write must not remove the record), a 201st file removes the oldest, and a file at the folder path gives the line and the wish is `done`.

## Tests and fixtures

- `agent/src/adapters/claude-stream.test.ts`: the cases that assert exact lists of steps for `success.ndjson` (line 50) and `real-success.ndjson` (line 60) keep their lists of `tool` steps and compare them with the `tool` steps only (`steps.filter((step) => step.type === 'tool')`). `success.ndjson` has `num_turns` 2, so it also gives one `usage` step, and `real-success.ndjson` has 7 message IDs, so it also gives `turn` steps. A new case in each of the two tests asserts these `turn` and `usage` steps. New recorded files in `agent/tests/claude-stream/` (`turns.ndjson`: two lines of `msg_1`, one of `msg_2` with a tool call, a `result` with totals; `usage-bad.ndjson`: `duration_api_ms` `"fast"`). Cases of the spec `claude-adapter`. A `result` line before `init` gives no `usage` step.
- `agent/src/adapters/claude.test.ts`: the case at line 371 ("gives the reply and the tool events of a recorded stream") compares only the `tool` events of `run.events` with the list `query`, `writeScript`. The fake command prints `turns.ndjson`; `onEvent` gets the events in order.
- `agent/src/check/timed.test.ts`: a fake checker that resolves after a fake delay and one that rejects; `add` gets the time; `resolvePackage` passes through.
- `agent/src/tool-server.times.test.ts` (new): the scripted adapter or an MCP client on a real tool server with the `MODEL` of `test-support.ts`: rows of `readScript` and `writeScript`; a refused write (`ok: false`, check time); a call with arguments that fail the schema gives no row; one MCP case (two calls) goes through the real server. The cap of 2000 rows is a case of `sessions.test.ts` on `sessions.ts` directly (2003 calls of `addCall` give 2000 rows and `dropped` 3), with no MCP call; a checker option `checker` with a slow fake for the queue case (use the existing checker test options; no wait on a real clock longer than 1 s).
- `agent/src/runner/times.test.ts`: `wishTimes` with fixed numbers (the totals of the spec example, the rounding, `turns` from `usage` and from rows, `outputTokens` from rows, `startMs` not less than 0).
- `agent/src/runner/attach.test.ts`: the scripted adapter: `times` in the end entry, none in the running reports, `onTimes` once, an `onTimes` throw gives the line, a stop gives a record, a failed wish ID gives none, the terminal line. A fake adapter that sends `turn` events: the tools of the entry do not hold them.
- `agent/src/wishes/wish-list.test.ts`: a report with `times`, one with `totalMs` -1 (refused), one with no `times` after one with it (removed), the undo keeps it: the history holds the undone entry with `totalMs` 100 and a kept entry with `totalMs` 200, and the test compares the restored `times` by value, so a mix-up of the two fails.
- `workbench-app/scripts/wish-times.test.ts` (new, next to the module under `src/` if the lint of `scripts/` has no tests: put it at `src/wish-times.test.ts`): the write, the rename, the prune to 200 with fixed `mtime` (`utimes`), a file at the folder path, no `.tmp` left.
- `workbench-app/src/start.wish-times.test.ts` (new): `startWorkbench` with ports 0, a temporary model and product, the scripted adapter, and one wish; the file holds 3 call rows; a hand edit of a product script after the wish (the reason: a code storage writes to the model folder, and this write must not remove the record file; the test waits until `product-code` of the hub holds the new text, and only then checks that the file is still there with the same content); the case of a file at the folder path. Limits as in `start.tools.play.test.ts` (see "Rules of the tests with real processes").
- `workbench-app/src/bench/wish-fixture.test.ts`: the line count (1,000 to 1,200), 6 scripts and 6 views, `fixtureCalls()` (34 calls, 12 reads first, 14 `writeScript` on 5 names, 8 `writeView` on 3 names), each write text differs from the earlier text of its file, and each script and view passes `checkCode` of a real checker (one checker for the file).
- `workbench-app/src/bench-wish.test.ts`: the option errors (exit code 2 and the line), and one run of the case with `--runs 1 --small --keep` and `--out` in a temporary folder: exit code 0, the result file, the lines, and the record file in the kept folder (5 call rows, 2 reads and 3 writes, and `checkMs` more than 0 for each `writeScript` row). The run uses `--small`, so that the test stays below 150 s. See "Rules of the tests with real processes" for the limits.

## Rules of the tests with real processes

These rules apply to `start.wish-times.test.ts`, `bench-wish.test.ts`, and `tool-server.times.test.ts` (the MCP case). `bench-wish.test.ts` and `start.wish-times.test.ts` start a real workbench and `play`.

- Expected time. The implementer measures the time of each of these tests in the first plain run and writes it in the report. The expected time of the `--small` run of `bench-wish.test.ts` is about 20 s (the start of the workbench and `play`, 3 writes with a check of about 2 s each, 2 hand saves). Each limit is at least 3 times the measured time. The limit of 120 s of `bench-wish.test.ts` holds for a measured time of 40 s or less. When the measured time is more, the implementer raises the limit to 3 times the measured time and divides the case in two tests.
- A limit for each wait. Each wait (the start of the workbench, the start of `play`, the end of the wish, the read of the record file, each hand save, the exit of the child process) has its own limit, and that limit is less than the timeout of the test. The wait code names the wait in its error text, as in `start.tools.play.test.ts`.
- No process stays behind. `bench-wish.test.ts` runs the case as a child process, and in a `finally` it kills that child process by its PID, also after a failure or a timeout of a wait, and waits for its exit. `bench-wish.ts` closes the workbench and `play` in a `finally` on each exit path, including a failed run, a refused call, and a signal (`SIGTERM` closes them and exits with 1). `start.wish-times.test.ts` closes the workbench in `afterEach`. Each test also removes its temporary folder.
- Five runs. The implementer runs each of the three files 5 times: 3 plain runs, and 2 runs under load with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <the command for the file>`. A test that fails one time is not done. The report holds the result line of each run.
