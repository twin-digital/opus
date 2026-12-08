# Design

## Context

See proposal.md "Why". Facts of `main` that the design uses:

- The construct manager (`attachConstructManager` of `construct-manager`) gives `running: ReadonlyMap<string, LaunchedConstruct>`. It removes an entry from the map before it closes the construct.
- `LaunchedConstruct.reader` is the output port `construct-manager-reader` on the hub of the product construct. For `childProcessLauncher` it is a port of the one link to the product construct process. `reader.read()` gives one `JoinedState` with no copy. The link sends the `applied` message of an input before its `result` (`hub/LINK.md`, "The rules of order").
- The state of a product construct has the parts `store` (the live `Model`), `time` (`TimePart`: `ticks`, `now`, `running`, `stepMs`), and `update` (`UpdatePart`, with `fault: ScriptFault | null`). #1581 adds `waiting: readonly WaitingScript[]` to `UpdatePart` (see "Dependencies").
- `playTest` (`agent/src/tools/play-test.ts`) has `valuesOf(model, read)`, which makes the value items.
- The `start` script (`workbench-app/scripts/start.ts`) has `manager` (or `undefined` with no product) before it starts the tool server.
- `call-tools.ts` sends only tool calls. No tool starts, advances, or pauses `play`.
- The run control that starts `play` has the label `Run` (`workbench-app/src/tools/RunTool.tsx`).

## Goals / Non-Goals

**Goals:** a read of `play` that is one state, sends no input, and needs no new process or link.

**Non-Goals:** a read of the record of `play` or of earlier values; a read of a product build outside the workbench; a control of `play` by the agent (start, pause, step, rewind, change); a screenshot. The construct manager does not change.

## Dependencies

#1581 must merge before the apply starts. It adds `waiting` to the part `update`.

## Decisions

### D1: The tool server reads play through the reader port of the construct manager

`ToolServerOptions.game` is a `GameReader`: `read()` gives the `JoinedState` of `play`, or `undefined` when `play` is not live. The `start` script gives `{ read: () => manager?.running.get('play')?.reader.read() }`. The port is in the workbench process, so a read is a synchronous call with no message: the result is one state (D3), and no input is sent (D4).

Rejected: a new link client to `play` from the tool server. It needs a connect, a welcome, and a close for each call, and an extra connection to the product construct process. Rejected: a new method of the construct manager. The map and the port exist, and `agent` keeps no runtime dependency on `construct-manager`.

### D2: The messages read the construct list

When `GameReader.read()` gives `undefined`, the tool reads the entry `play` of the part `constructs` of its own port (no import of `construct-manager`; it reads `status` and `message`). The status `failed` with a message gives, with no end period in `<message>`, `The game stopped with the error: <message>. Ask the designer to press Run, and then call readGame again.` Each other case gives `The game does not run. Ask the designer to press Run, and then call readGame again.` No option `game` gives `This workbench cannot read the game.`

### D3: One read for one result

The tool calls `game.read()` once and makes `time`, `values`, `fault`, and `waiting` from that one object. It has no `await` between the read and the result.

### D4: No input

The tool uses no input port and no `submit`. It is registered with `readOnly: true`. It does not check the wish session state, as `query` does not.

### D5: The result

`{ construct: 'play', time: { ticks, now, running }, values: PlayTestValue[], fault: ReadGameFault | null, waiting: ReadGameWaiting[] }`. `values` uses `valuesOf` of `play-test.ts` (move it to a shared module `tools/values.ts`, with no change of behavior). `fault` holds `script`, `event`, `entity`, `component`, and `message` of `update.fault`, and no `seq` and no `reference`. `waiting` holds `script`, `componentType`, and `missing` (`prop`, `field`) of each item of `update.waiting`. Errors: the `read` schema (`.max(20)`, as `playTestSchema`); an ID that the store of `play` does not have gives `The game has no component of an entity with the ID <id>.`

### D6: call-tools gets the item input

`Workbench` gets `hub: Hub` (the workbench construct). `call-tools.ts` attaches one input port `call-tools` at the first item `input`, and closes it before `wishem: the calls are done`. For an item `input` it submits the input and waits for the result. Then it waits (a subscription to `applied`, with its own limit of 30 s):

- `constructs/start`: until the entry has `startSeq` equal to the `seq` and the status `running` or `failed`. `failed` gives an error line with the message. When the applied entry has a different `startSeq`, the line is at once `error: The construct play already runs.`
- `constructs/stop`: until the status is `stopped` or `failed`.
- `constructs/send`: until the entry has `lastSend.seq` equal to the `seq`. A `lastSend.result` that is not `ok` gives an error line with its problems or its message.

When the manager reports `lastSend`, the `applied` message of the passed input is in the reader (the link order). So a `readGame` after the item sees the input. The line of an item is `wishem: call <n> input: ok {"seq":<seq>}`. A reference `$<n>.seq` resolves as for a tool call.

Rejected: a test-only tool that controls `play`. The tool server is the surface of the agent, and the agent must not control `play` (Non-Goals).

## Interfaces

`agent` (`src/tools/types.ts`, exported from `src/index.ts`):

```ts
export interface GameReader {
  /** The state of the construct `play`, or `undefined` when it is not live. */
  read(): JoinedState | undefined
}
export interface ReadGameFault {
  script: string
  event: string
  entity: string
  component: string
  message: string
}
export interface ReadGameResult {
  construct: 'play'
  time: { ticks: number; now: number; running: boolean }
  values: PlayTestValue[]
  fault: ReadGameFault | null
  waiting: ReadGameWaiting[]
}
export interface ReadGameWaiting {
  script: string
  componentType: string
  missing: { prop: string; field: string }[]
}
// ToolServerOptions: game?: GameReader   ToolContext: readonly game?: GameReader
// src/tools/schemas.ts
export const readGameSchema: z.ZodObject<{ read: z.ZodArray<z.ZodString> }>
export type ReadGameArgs = z.infer<typeof readGameSchema>
// src/tools/read-game.ts
const CONSTRUCTS_PART = 'constructs'
export const readGame: Tool<ReadGameArgs>
```

An entry `play` with the status `pending`, or no entry, gives the "does not run" error.

`workbench-app` (`scripts/start.ts`): `Workbench.hub: Hub`. `scripts/call-tools.ts`: `type CallItem = ToolCall | { input: Input }`; `parseCalls` gives `CallItem[]`.

## Sequence

```mermaid
sequenceDiagram
  participant A as Agent process
  participant T as Tool server
  participant W as Workbench construct
  participant M as Construct manager
  participant P as play (reader port)
  A->>T: tools/call readGame {read}
  T->>M: game.read()
  M->>P: running.get('play')?.reader.read()
  alt play is live
    P-->>T: JoinedState (store, time, update)
    T-->>A: {construct, time, values, fault, waiting}
  else not live
    T->>W: read part constructs (port)
    T-->>A: error: The game does not run...
  end
```

## Failure Modes

| Failure                                                 | Behavior                                                                                 | Recovery                                        |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `play` stops between the list and the read              | `read()` gives `undefined`: the "does not run" error                                     | The agent calls again after Run                 |
| The link of `play` closes, the entry is still `running` | The manager removes the map entry at `ended`; until then the reader gives its last state | The next call gives the error                   |
| An ID was removed from the live store                   | The ID error, no result                                                                  | The agent calls `query` or reads with other IDs |
| `play` ends between the send and the manager            | No `lastSend` comes; the wait ends at its limit of 30 s with an error line               | Run the calls again                             |
| A play-test runs                                        | No effect: the play-test construct is not in `running`                                   | —                                               |

Each call is idempotent: it changes nothing.

## Examples

Request: `{"read":["c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73"]}`. Result after the change, with `play` paused after 35 ticks from the authored `count` `5`:

```json
{
  "construct": "play",
  "time": { "ticks": 35, "now": 1750, "running": false },
  "values": [
    {
      "id": "c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73",
      "entity": "e_99969ed3-f499-4dbb-bf6d-958db4542884",
      "type": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
      "typeLabel": "Counter",
      "enabled": true,
      "fields": [{ "id": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705", "label": "count", "value": 40 }]
    }
  ],
  "fault": null,
  "waiting": []
}
```

Error: `The game does not run. Ask the designer to press Run, and then call readGame again.`

## Package Impact

| Package                                            | Published | Bump  | Why                                                                                 |
| -------------------------------------------------- | --------- | ----- | ----------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`                         | private   | minor | The tool `readGame` and the option `game`.                                          |
| `@thrashplay/wishem-workbench-app`                 | private   | minor | The `start` script gives the reader; `call-tools.ts` sends inputs; `Workbench.hub`. |
| `@thrashplay/wishem`                               | private   | minor | The workbench archive holds the new tool.                                           |
| Each other dependent of `agent` or `workbench-app` | private   | patch | A dependency changed. The gate runner lists them with `check-change.mjs`.           |

Changesets: `1569-01-read-game-tool.md` (agent), `1569-02-workbench-reads-game.md` (workbench-app and `@thrashplay/wishem`), and one patch changeset for the other dependents.

## Tests and fixtures

- Agent tests use `startFixture` with the sample product, and launch `play` with `inProcessLauncher` (a `mkdtemp` copy of `sample-product/scripts`). They give `game: { read: () => construct.reader.read() }`.
- The test of D3 reads while the clock runs: 10 calls, each with `count` = authored `5` + `ticks`.
- The test of a concurrent play-test holds the play-test at a hold point: a launcher wrapper whose launch resolves a test promise after the play-test construct starts and then waits for a second test promise. A delay or a poll is not a hold point.
- A test of an unchanged value uses values that differ: authored `count` `5`, live `count` `40`.
- Tests of real processes keep a margin: each limit is at least 3 times the measured time, each wait has its own limit below the test timeout, and each test kills each process that it started, on a pass and on a failure.
- Each new or changed test with real processes runs 5 times before the review of its task: 3 plain runs and 2 runs with `under-load.mjs`. The report gives the result line of each run.
- A test of real processes written after its code is broken on purpose once, and the report shows the failing run.
- Open `Bug` issues: #1567 (an undo can pause `play` with a script error) is fixed in #1581; `readGame` gives `fault` and `waiting`. #1058 (a `toJSON` value ends the process): `readGame` gives the "does not run" error after `play` ends. This change corrects neither.

## The test guide

The expected results are the results after the change. Run each step from the repository root, in one shell, with Node.js 26. Press Ctrl+C after each `wishem: the calls are done`.

1. Prepare. The section "The live game" of `play-test.md` uses this prepare and its own `$F` (a new `mktemp -d`), not the `$F` of the earlier sections.

   ```bash
   pnpm exec turbo run build --filter './nodejs/wishem/*'
   F=$(mktemp -d); cp -r nodejs/wishem/sample-product/{model,views,scripts} "$F"/
   C=c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73; FLD=fld_ef085a2e-22ef-4409-bac4-9cd5648d0705
   NONE=c_00000000-0000-4000-8000-000000000000
   SET='{"tool":"setField","arguments":{"target":"product","component":"'$C'","field":"'$FLD'","value":5}}'
   START='{"input":{"type":"constructs/start","payload":{"construct":"play","running":false}}}'
   RUN='{"input":{"type":"constructs/start","payload":{"construct":"play","running":true}}}'
   STOP='{"input":{"type":"constructs/stop","payload":{"construct":"play"}}}'
   ADV='{"input":{"type":"constructs/send","payload":{"construct":"play","input":{"type":"time/advance","payload":{"ms":50}}}}}'
   READ='{"tool":"readGame","arguments":{"read":["'$C'"]}}'
   BAD='{"tool":"readGame","arguments":{"read":["'$NONE'"]}}'
   EMPTY='{"tool":"readGame","arguments":{"read":[]}}'
   QUERY='{"tool":"query","arguments":{"target":"product"}}'
   play() { node nodejs/wishem/workbench-app/scripts/call-tools.ts --product "$F/model" --product-views "$F/views/react" --product-scripts "$F/scripts" --port 0 --hub-port 0 --no-view-types --calls "$1"; }
   ```

2. The live values and the authored values:

   ```bash
   { echo '['; echo "$SET,$START,"; for i in $(seq 35); do echo "$ADV,"; done; echo "$READ,$QUERY,$READ,$BAD"; echo ']'; } > "$F/live.json"
   play "$F/live.json"
   ```

   Result: each `input` line is `ok`. The first two `readGame` lines have `"construct":"play"`, `"ticks":35`, `"now":1750`, `"running":false`, `"fault":null`, `"waiting":[]`, and the `count` `40`, and they are equal. The `query` line has the `count` `5`. The last line is `error: The game has no component of an entity with the ID c_00000000-0000-4000-8000-000000000000.`

3. A read while `play` runs:

   ```bash
   echo "[$SET,$RUN,$ADV,$READ,$READ,$READ,$READ,$READ]" > "$F/run.json"
   play "$F/run.json"
   ```

   Result: each `input` line is `ok`. Each `readGame` line has `"running":true`, its `ticks` is greater than `0`, and its `count` equals `5` plus its `ticks`.

4. A held fault:

   ```bash
   cat > "$F/scripts/Count.ts" <<'EOF'
   import type { Handlers } from './Count.script.gen.js'

   export default {
     'time/advance': ({ count }) => {
       if (count === 6) throw new Error('count is 6')
       return typeof count === 'number' ? { count: count + 1 } : undefined
     },
   } satisfies Handlers
   EOF
   echo "[$SET,$START,$ADV,$ADV,$READ]" > "$F/fault.json"
   play "$F/fault.json"
   ```

   Result: the `readGame` line has `"fault":{"script":"Count","event":"time/advance","entity":"e_99969ed3-f499-4dbb-bf6d-958db4542884","component":"c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73","message":"count is 6"}` and the `count` `6`.

5. `play` does not run:

   ```bash
   echo "[$READ,$START,$STOP,$READ]" > "$F/stopped.json"
   play "$F/stopped.json"
   ```

   Result: lines 1 and 4 are `error: The game does not run. Ask the designer to press Run, and then call readGame again.` The terminal prints `wishem: construct play stopped` once and no other construct start.

6. No product:

   ```bash
   echo "[$EMPTY]" > "$F/none.json"
   node nodejs/wishem/workbench-app/scripts/call-tools.ts --port 0 --hub-port 0 --no-view-types --calls "$F/none.json"
   ```

   Result: `wishem: call 1 readGame: error: This workbench cannot read the game.`

Steps 2 to 6 are also the automated test `workbench-app/src/read-game.guide.test.ts`. That test also checks that the record of the workbench construct has no new input during the `readGame` calls of step 2.
