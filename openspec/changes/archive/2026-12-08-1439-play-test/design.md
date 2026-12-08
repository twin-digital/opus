# Design

## Context

See proposal.md "Why". The current state:

- The tool server (`agent/src/tool-server.ts`, `startToolServer`) runs in the workbench process. `createMcpServer` (`agent/src/mcp.ts`) registers each tool of `TOOLS` with a `ToolContext` (`agent/src/tools/types.ts`) for one wish session. The context has the port of the wish (ID = wish ID), the stores (`product` is the part of the authored product model), the byte indexes (`product-bytes`), the code parts (`product-code`), and the folders (`folders.product.scripts`).
- The construct manager (`construct-manager/src/construct-manager.ts`) starts each product construct of the construct list through a `ProductConstructLauncher` (`construct-manager/src/launchers.ts`). `childProcessLauncher` forks `product-construct-process.ts` under the permission model, opens a link over IPC with the input port `construct-manager` and the output port `construct-manager-reader`, sends `serve`, and the process then starts a clock (`startProductClock`). The process loads the scripts at the start and watches the folder (`watchProductScripts`). `inProcessLauncher` (tests) does the same in the test process through `startProductConstruct` (`construct-manager/src/product-construct.ts`).
- In a product construct, `update/start` is the first input. A tick is the input `time/advance` with `ms` (`clock/src/time.ts`). The part `time` holds `stepMs`. `update/send` runs a custom handler (`update/src/send.ts`). `store/set-field` sets a field and gives the event `changed`. A fault of a handler is in `fault` of the part `update` (with `seq`); while it is held, the update subsystem refuses a tick and `update/send`, and `update/resume` clears it.
- `random()` of a handler depends only on the `seq` of the input and the component ID (`scripts/src/random.ts`).
- The code tools write the code part `product-code`. The code storage of `host-nodejs` writes the files after the input. A product construct process loads the files.
- The `start` script of `workbench-app` (`scripts/start.ts`) makes the `childProcessLauncher` inside the call of `attachConstructManager`, and then starts the tool server. `call-tools.ts` starts the same workbench and sends a JSON list of tool calls.

## Goals / Non-Goals

**Goals:**

- One tool call runs one deterministic play-test in a new product construct, with the scripts under the permission model, and gives the values and the faults.
- The play-test uses the same launcher as `play`, so it runs the product as `play` does, with no clock, no watch, and no task (D2).

**Non-Goals:**

- A kept play-test file and a command that runs kept play-tests, a read of the live values of `play`, and a new guide topic. The owner holds these issues (#1438).
- A play-test with a renderer, a screenshot, or a custom event with values (#1446).
- A play-test of the workbench (`target` `workbench`).
- A play-test that runs tasks (a real or a fake task runner).

## Decisions

### D1: A play-test construct is a launch of the launcher of `play`, outside the construct list

The tool calls the `ProductConstructLauncher` of the construct manager directly, with the ID `play-test-<n>`. The construct list does not hold it, and the page does not show it. Reason: the list holds the constructs of the designer, and an entry in the list is an input of the workbench, which the read tool `playTest` must not send. The launcher gives the permission model, the scripts, the byte index, the bytes, and the reaper with no new code.

Rejected: an `inProcessLauncher` in the workbench process. It runs code of the designer outside the permission model (`docs/rules.md`). Rejected: a new process type. It repeats the product construct process.

### D2: The launch option `playTest`

`ProductConstructStart` gets `playTest?: { input: string }`. With it:

- The launcher attaches the input port with the ID `input` in place of `construct-manager`. The output port stays `construct-manager-reader`. The tool gives the wish ID, so the record of the play-test construct names the wish as the source of each step, as the record of the workbench does for the changes of a wish.
- No clock starts. `startProductConstruct` gets `clock?: boolean` (default `true`). The process does not call `startProductClock` in `onServe`.
- No watch of the scripts folder. A play-test runs the code of its start, so a hand edit during a run cannot change the result (D6). `inProcessLauncher` gives no `startWatch`.
- `running` is `false`.
- No task runner and no task process.
- `inProcessLauncher` with `playTest` also attaches no task runner.

The start message of the process gets `playTest: true`. No task runs: `childProcessLauncher` makes no task relay and sends no `tasks: true`, the process attaches no task runner, and no task process starts. A task handler that a step or `update/start` triggers gets its mark in the part `tasks` with the status `working`, and nothing runs it. Reason: a task calls the network and writes the hidden byte store, so a play-test with tasks is not deterministic, changes a file of the product, can cost money at a paid generator, and gets secrets after #1272.

### D3: The steps and the inputs

| Step                                   | Inputs from the wish ID                                                           |
| -------------------------------------- | --------------------------------------------------------------------------------- |
| `{ set: { component, field, value } }` | `storeInputs('store').setField({ component, field, value })` of `core`            |
| `{ send: { component, name } }`        | `{ type: 'update/send', payload: { component, name } }`                           |
| `{ advance: { ticks } }`               | `ticks` × `{ type: 'time/advance', payload: { ms } }`, `ms` = `time.stepMs` ?? 50 |

`value` uses the schema `valueSchema` of `setField`. The tool writes the input types as literals, so `agent` gets no dependency on `clock` or `update`. Each input waits for its result before the next one. After an `ok` result with `seq`, the tool reads the state of the input port when it holds that input: it waits for the `applied` event of that `seq` on the port (or finds it already applied), with the own limit `stepWaitMs` (default 5000, less than `limitMs`). A wait past it stops the run with `ended` and the text `The play-test construct did not apply step <n>.`

### D4: The result

`start`: the values after `update/start` (the tool waits until the part `update` has `begun` `true` or a fault). For each step: `step` (from 1), `kind`, `ok`. An `advance` also has `time` (`ticks`, `now`) and `values`. A value item has the form of a component of `query`: `id`, `entity`, `type`, `typeLabel`, `enabled`, `fields` (`id`, `label`, `value`; only the fields that have a value). The tool reads the definitions from the part `store` of the construct. `faults` and, when the run stopped early, `stopped` (`step`, `reason`: `refused` | `faults` | `limit` | `ended`, `text`, and `problems` for `refused`). `construct`: the ID. `tasks`: each mark that the run made (`step`, `component`, `script`, `event`; step `0` for `update/start`), read from `marks` of the part `update` after each input, so the agent sees that a task did not run. `tasks` is empty when no step triggers a task. The text of the result is the JSON of the value.

### D5: Faults and stops

After each input, the tool reads `fault` of the part `update`. A fault with a `seq` that the tool has not seen goes to `faults` with the step number (`0` for `update/start`). The tool then sends `update/resume` from the wish ID and continues: the rest of the ticks of the `advance`, then the next step. Reason: the issue asks for each fault, and the designer presses Resume in `play` in the same case. After 20 faults the run stops with `faults`. A result `invalid` or `not-permitted` stops the run with `refused` and the problems. A rejected submit, or `ended` of the launched construct, stops the run with `ended`. The limit of the run (60 s, `limitMs` for tests) stops it with `limit`. A stopped run is a result with `ok` `true`: the run worked, and the agent reads `stopped`.

### D6: The code of a play-test is the code of the state

Before the launch, the tool compares each entry `scripts/<file>` of the code part `product-code` with the file `<file>` of `folders.product.scripts`, and the folder has no other script file (`isCodeFileName('scripts', name)` of `core`). It polls each 50 ms, at most `filesLimitMs` (5000). With no scripts folder or no code part it does not wait. Reason: the code storage writes the files after the input of `writeScript`, and the process loads the files. The poll needs no new contract with `host-nodejs`.

Rejected: a load from the code part in the process. It is a second load path for the product process.

### D7: One play-test at a time for each tool server

A second call while one runs gives an error. A counter of the tool server gives `n`. The tool server closes a running play-test at `close()`, and a session closes its own play-test at `whenClosed`. Reason: each play-test is a process. One at a time keeps the memory of the workbench bounded, and the agent runs one wish at a time.

### D8: The limits of the arguments

At most 200 steps, 20 components in `read`, `ticks` an integer from 1 to 1000, and 10000 ticks in all. Each component of `read` is a component of an entity of the authored product. The schema checks the forms. The tool checks the IDs and the sum before the launch.

### D9: The workbench wiring

`start.ts` keeps the launcher in a constant, gives it to `attachConstructManager`, and gives `playTest: { launch, onLine }` to `startToolServer` when a product is mounted. `onLine(construct, line)` logs `wishem: construct <id>: <line>`.

## Interfaces

`@thrashplay/wishem-construct-manager` (`src/launchers.ts`, `src/product-construct.ts`):

```ts
export interface ProductConstructStart {
  id: string
  model: Model
  running: boolean
  bytes?: ByteIndexPart
  /** A play-test launch: no clock, no watch, and the input port has the ID `input`. */
  playTest?: { input: string }
}

export interface ProductConstructOptions {
  // ...each current option
  /** Default `true`. With `false`, no clock starts. */
  clock?: boolean
}
```

`@thrashplay/wishem-agent` (`src/tools/types.ts`, `src/tool-server.ts`, `src/tools/schemas.ts`):

```ts
/** The part of a launched construct that a play-test uses. `LaunchedConstruct` meets it. */
export interface PlayTestConstruct {
  readonly input: Port
  readonly ended: Promise<string>
  close(): Promise<void>
}

/** `ProductConstructLauncher` of `construct-manager` meets it. */
export type PlayTestLauncher = (
  start: { id: string; model: Model; running: false; bytes?: ByteIndexPart; playTest: { input: string } },
  hooks?: { onLine?: (line: string) => void },
) => Promise<PlayTestConstruct>

export interface PlayTestOptions {
  launch: PlayTestLauncher
  /** Each output line of a play-test construct. Default: none. */
  onLine?: (construct: string, line: string) => void
  /** For tests. Default 60000. */
  limitMs?: number
  /** For tests. Default 5000. */
  filesLimitMs?: number
  /** For tests. Default 5000. */
  stepWaitMs?: number
}

export interface ToolServerOptions {
  // ...each current option
  /** Default: no launcher, and `playTest` gives an error. */
  playTest?: PlayTestOptions
}

// ToolContext gets: readonly playTest?: PlayTestRunner (the options, the counter, the running play-test)

export const playTestSchema = z.object({
  steps: z.array(stepSchema).max(200),
  read: z.array(idSchema('a component')).max(20),
})
// stepSchema: a union of { set: { component, field, value } }, { send: { component, name } }, { advance: { ticks } }

export interface PlayTestValue {
  id: string
  entity: string
  type: string
  typeLabel: string
  enabled: boolean
  fields: { id: string; label: string; value: FieldValue }[]
}

export interface PlayTestResult {
  construct: string
  start: PlayTestValue[]
  steps: (
    | { step: number; kind: 'set' | 'send'; ok: true }
    | {
        step: number
        kind: 'advance'
        ok: true
        time: { ticks: number; now: number }
        values: PlayTestValue[]
      }
  )[]
  faults: { step: number; script: string; event: string; entity: string; component: string; message: string }[]
  tasks: { step: number; component: string; script: string; event: string }[]
  stopped?: { step: number; reason: 'refused' | 'faults' | 'limit' | 'ended'; text: string; problems?: InputProblem[] }
}
```

```mermaid
classDiagram
  class PlayTestOptions { launch; onLine; limitMs; filesLimitMs; stepWaitMs }
  class PlayTestLauncher
  class PlayTestConstruct { input: Port; ended; close() }
  class PlayTestResult { construct; start; steps; faults; tasks; stopped }
  PlayTestOptions --> PlayTestLauncher
  PlayTestLauncher --> PlayTestConstruct : starts
  PlayTestResult --> PlayTestValue : start, values
```

All types are new. `ProductConstructStart` and `ProductConstructOptions` are modified.

## Sequence

```mermaid
sequenceDiagram
  participant A as Agent process
  participant T as Tool server (workbench process)
  participant L as Launcher
  participant P as Product construct process play-test-n
  A->>T: tools/call playTest {steps, read}
  T->>T: check arguments, one play-test at a time
  T->>T: wait for script files = product-code (max 5 s)
  alt files do not agree
    T-->>A: error "The script files of the product are not written yet."
  end
  T->>L: launch({id, model, bytes, running false, playTest {input: wish}})
  L->>P: fork (permission model), start, link over IPC, serve
  P->>P: load scripts, update/start, no clock, no watch
  loop each step and each tick
    T->>P: input from the wish ID
    P-->>T: result, applied
    opt new fault
      T->>P: update/resume
    end
    opt refused, 20 faults, limit, or process ended
      T->>T: stop
    end
  end
  T->>L: close()
  L->>P: stop, end of process
  T-->>A: result {construct, start, steps, faults, tasks, stopped?}
```

## Failure Modes

| Failure                                     | Behavior                                                                                                                                                               | Recovery                                       |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| The launch fails (a script does not load)   | Error with the message of the launcher. No process stays.                                                                                                              | The agent corrects the script and calls again. |
| The script files do not agree within 5 s    | Error. No launch.                                                                                                                                                      | Call again.                                    |
| A step is refused                           | `stopped` `refused` with the problems. No other input.                                                                                                                 | The agent corrects the steps.                  |
| A handler throws                            | The fault goes to `faults`, `update/resume`, the run continues.                                                                                                        | None needed.                                   |
| A step triggers a task                      | The mark goes to `tasks` and stays `working`. A second `send` of that task is refused (`The task of the component <ID> is working.`) and stops the run with `refused`. | The agent reads `tasks`.                       |
| The process ends or does not answer (#1058) | `stopped` `ended` with the message of `ended`.                                                                                                                         | The agent reads the faults and the message.    |
| The run takes more than 60 s                | `stopped` `limit`. The construct closes.                                                                                                                               | Fewer ticks.                                   |
| The session or the tool server closes       | The construct closes. The call ends with an error.                                                                                                                     | None.                                          |
| A second call during a run                  | Error. No launch.                                                                                                                                                      | Call again after the first ends.               |

A play-test sends no input to the workbench and writes no file, so a repeated call has no effect on the project. Each call is a new construct, so two calls never share a state.

## Examples

A call and its result (call-tools line, shortened):

```text
wishem: call 1 playTest: ok {"construct":"play-test-1","start":[{"id":"c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73","entity":"e_99969ed3-f499-4dbb-bf6d-958db4542884","type":"ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d","typeLabel":"Counter","enabled":true,"fields":[{"id":"fld_ef085a2e-22ef-4409-bac4-9cd5648d0705","label":"count","value":0}]}],"steps":[{"step":1,"kind":"advance","ok":true,"time":{"ticks":3,"now":150},"values":[{"id":"c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73",...,"fields":[{...,"label":"count","value":3}]}]}],"faults":[],"tasks":[]}
```

The arguments of that call:

```json
{ "steps": [{ "advance": { "ticks": 3 } }], "read": ["c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73"] }
```

A refused step:

```text
wishem: call 2 playTest: ok {"construct":"play-test-2",...,"stopped":{"step":2,"reason":"refused","text":"The hub refused step 2.","problems":[{"message":"The script Count has no handler \"fly\".","path":["payload","name"]}]}}
```

An error:

```text
wishem: call 3 playTest: error: A play-test runs. Call playTest again after it ends.
```

## Package Impact

| Package                                | Published | Bump  | Why                                                               |
| -------------------------------------- | --------- | ----- | ----------------------------------------------------------------- |
| `@thrashplay/wishem-construct-manager` | private   | minor | The launch option `playTest` and the option `clock`.              |
| `@thrashplay/wishem-agent`             | private   | minor | The tool `playTest` and the option `playTest` of the tool server. |
| `@thrashplay/wishem-workbench-app`     | private   | minor | The `start` script gives the launcher to the tool server.         |
| `@thrashplay/wishem`                   | private   | minor | The workbench archive holds the new tool.                         |
| `@thrashplay/wishem-command`           | private   | patch | A dependency changed.                                             |
| `@thrashplay/wishem-product-build`     | private   | patch | A dependency changed.                                             |
| `@thrashplay/wishem-three-renderers`   | private   | patch | A dependency changed.                                             |
| `@thrashplay/wishem-pixi-page`         | private   | patch | A dependency changed.                                             |
| `@thrashplay/wishem-renderer-godot`    | private   | patch | A dependency changed.                                             |
| `@thrashplay/wishem-docs-check`        | private   | patch | A dependency changed.                                             |
| `@thrashplay/wishem-workbench`         | private   | patch | A dependency changed.                                             |

Four changesets: one for each of the first three rows (`@thrashplay/wishem` in the changeset of `workbench-app`), and one patch changeset `1439-04-dependents.md` for the seven dependents.

## Tests and fixtures

- The fixture `agent/fixtures/play-test/` is new, written for this change: the model folder `model/` (`definitions/`, `state.json`) and `scripts/` (`Beacon.ts`, `Body.ts`, `Sword.ts`, and their sidecars). Component types: `Body` (`x` number, `defeated` boolean, `mood` number) and `Sword` (`target` component field that requires `x` and `defeated`, `swinging` boolean). Entities: the hero (`Body` with `x` `0`, `Sword` with `target` = the `Body` of the creature) and the creature (`Body` with `x` `5`). `Body` sets `mood` to `Math.floor(random() * 1000)` at each tick. `Sword` on `swing` sets `swinging` `true` when the `x` of the `Body` of its entity and `ref('target').x` differ by 1 or less. On `time/advance` with `swinging`, it gives `{ swinging: false, through: { target: { defeated: true } } }`. The component type `Beacon` (on the hero) has the handler `ping: task(...)`, which fetches from the fake image service (`startFakeImageService`). `Beacon.ts` holds the URL as a literal, and a test writes the URL of its service into its copy. Copy nothing from a game of the owner. Each test copies the fixture or the sample product to a `mkdtemp` folder.
- Tests of real processes keep a margin: each limit is at least 3 times the measured time, each wait has its own limit below the test timeout, and the test kills each process that it started, on a pass and on a failure (`afterEach`, the process group). A hold point is an option or an event, never a delay: the test of D6 holds the file write and calls `playTest` while it is held.
- A test that checks a restored or unchanged value uses values that differ from the current ones (for example `play` at the count `7`, the authored count `0`).
- Each new or changed test with real processes runs 5 times before the review of its task: 3 plain runs and 2 runs with `heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`. The report gives the result line of each run.
- A test of real processes that is written after its code is broken on purpose once, and the report shows the failing run.
- Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Node.js 26 is the only Node.js.
- #1374 (workbench-app tests leave Vite cache folders): the new guide test follows `src/call-tools.guide.test.ts`, which uses `--no-view-types` and a `mkdtemp` folder. It adds no new kind of cache folder.
- #1058 (a list value with `toJSON` ends the process): a play-test gives `stopped` `ended` with the message in that case, and the workbench continues. This change does not correct #1058.

## The test guide

The expected results are the results after the change. Each step uses the repository root as the working folder and Node.js 26.

1. Copy the sample product: `F=$(mktemp -d); cp -r nodejs/wishem/sample-product/{model,views,scripts} "$F"/`. Make a list of the files: `(cd "$F" && find . -type f \( -not -path '*/.wishem/*' -o -path '*/.wishem/blobs/*' \) | sort | xargs sha256sum) > "$F.before"`.
2. Write `$F.calls.json`: `[{"tool":"playTest","arguments":{"steps":[{"advance":{"ticks":3}}],"read":["c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73"]}},{"tool":"playTest","arguments":{"steps":[{"advance":{"ticks":3}}],"read":["c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73"]}},{"tool":"playTest","arguments":{"steps":[{"send":{"component":"c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73","name":"fly"}}],"read":[]}}]`. Run `node nodejs/wishem/workbench-app/scripts/call-tools.ts --product "$F/model" --product-views "$F/views/react" --product-scripts "$F/scripts" --port 0 --hub-port 0 --no-view-types --calls "$F.calls.json"`. Result: line 1 is `wishem: call 1 playTest: ok` with `"construct":"play-test-1"`, the `count` `0` in `start`, and `3` after step 1. Line 2 has `play-test-2` and the same `start` and `steps`. Line 3 is `ok` with `stopped` step 1, `refused`, and `The script Count has no handler "fly".` Then `wishem: the calls are done`. Press Ctrl+C.
3. Make the list again, with the `find` command of step 1, into `$F.after` and run `diff "$F.before" "$F.after"`. Result: no difference.
4. Hand edit: change `+ 1` to `+ 10` in `$F/scripts/Count.ts`. Run step 2 again. Result: line 1 has the `count` `30` after step 1.
5. A write and then a play-test: write `$F.write.json` with `readScript` of `Count`, `writeScript` of `Count` with the code that adds 2, `setField` of `count` to `5` (target `product`), and `playTest` with one `advance` of 3 ticks. Run `call-tools.ts` as in step 2 with this file. Result: the line of `playTest` has the `count` `5` in `start` and `11` after step 1.
6. A fault: write `$F.fault.json` with `writeScript` of `Count` whose `time/advance` handler throws `new Error('boom')`, and `playTest` with one `advance` of 2 ticks. Result: the line of `playTest` has two items in `faults` with the step `1`, the script `Count`, the event `time/advance`, and the message `boom`, and the `count` after step 1 is the `count` of `start`. The terminal shows the lines `wishem: construct play-test-1: the script Count failed at the event time/advance: boom`.
7. No product: run `call-tools.ts` with only `--port 0 --hub-port 0 --no-view-types --calls "$F.calls.json"`. Result: `wishem: call 1 playTest: error: This workbench cannot run a play-test.`
   Steps 1 to 7 are also the automated test `workbench-app/src/play-test.guide.test.ts`. The automated test of Task 3 also checks that the process of each play-test construct ends before the result (a launcher wrapper that records `onProcess`).
