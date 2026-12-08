# Design

## Context

See proposal.md "Why". The cause is verified (report of #1567, probe run on `main` at `0b9216959`). One undo is one `hub/rewind` of the workbench. It restores the part `product` and the part `product-code` together. The model change goes to the product construct directly (`construct-manager.ts`, `submitChanges` with `productChanges`). The code goes through files: the code storage writes them, and the watch of the construct loads them after a quiet time of 50 ms (`watch-product-scripts.ts`). The two paths have no order. A tick between them runs the handler of the wish against a model with no such field, the store refuses the write, and the scripts port pauses the time.

The update subsystem (`update/src/update.ts`) runs the handlers in `runHandlers`. Each event goes through that function: the events of a store input and of a tick (`applyInput`), `update/send` (`send`), `update/reload` (`reload`), the clear of a fault (`clear`), and the `changed` events of a task result (`taskResult`). The view of a version gives the scripts by component type and `propMapOf`. A handler cannot change a definition, so the definitions of the model before the handlers of one input are the definitions after them.

## Goals / Non-Goals

**Goals:**

- No fault and no pause when a field goes before the code that uses it, in any order of the two paths.
- A visible status in the product panel and one line in the output of the product construct for each wait.
- The same `waiting` in a rewind and a replay.

**Non-Goals:**

- An order between the model change and the code change of an undo (options C and D, see D1).
- A status of the wait in the component type panel, in the run bar, or for the workbench target of the product panel. The fault of a workbench script also has no status in the product panel.
- A change of the outcome of a task result: a result of a task that started before the wait still applies as on `main` (a write to the missing field gives the outcome `error` of the task, and no fault).
- A `start` for a component that was added while its script waited (see "Risks / Trade-offs").

## Decisions

### D1: The ruling

The ruling of the owner of #1567 (2026-12-08): the update subsystem does not run the handlers of a script while its prop map names a field that its component type does not have. A reload of the script, or the return of the field, ends that state. Events for that script in this state are dropped: no hold and no fault. A waiting script shows a visible status with the catalog `Callout` and the entity-list badge (variant `warning`) that names the missing field, with no new design token. Replay stays deterministic.

Why not the other options of the report:

- B (ignore only the write to a missing field): the old code runs with a part of its props and writes the others. A stale sidecar stays hidden, and the designer sees no status.
- C (the construct manager sends the field additions, waits for the reload, then sends the removals): the manager must know the digest of the code that it waits for and must handle a failed reload. It does not cover a removal and a script write that are two separate inputs (a wish that removes a field, then writes the script).
- D (the construct manager pauses the product construct from the model change to the reload): the same wait and failure problems as C, more inputs in the record, and the same gap for two separate inputs.

Option A is one rule in one place. It comes only from the model and the code version, which the record holds, so a rewind and a replay give the same result. It needs no wait between processes. It also covers a removal of a field by hand and a removal before a script write.

### D2: The part holds the waiting scripts

`waiting` is a member of `UpdatePart`. The update subsystem sets it after each applied input from the model after the input and the view of the version after the input. `waitingScripts(model, scripts)` gives one item for each script whose component type the model defines and whose prop map names a field ID that the definition lacks, in the order of the script names, with `missing` in the order of the prop map. A script whose type the model does not define does not wait: no component can have that type.

`applyInput` already computes the model after a store input one time (`after` in the main path and in `hold`). For each other input, the model after is the model before. The `apply` wrapper sets `waiting` from that model and `viewOf(next.version)`. When the items are equal (`isEqual`) to the items of the part before, the part keeps the same `waiting` object, so "A tick that changes nothing keeps the part" stays true. A memo by the `definitions` array and the version keeps the cost of a tick near zero.

### D3: A waiting script gets no event

`runHandlers` gets the set of waiting component types for its start model and its view, and skips each event of such a type before it looks up the handler. This is the one place, so each path drops the event: a tick, a store input, `update/send` (accepted, no handler, no write), `update/reload` (the `reload` event of a script that still waits), the clear of a fault, and the `changed` events of a task result. No task mark is made, because the mark comes from the handler loop. `eventsOf` does not change: a component of a waiting type still counts as started, and a dropped event does not come again.

### D4: The scripts port and the line

The scripts port keeps the `waiting` of the last part that it saw. After each applied input or rewind, it calls the `onWait` listeners one time for each item that the part before did not hold with the same `missing` (compared with `isEqual`). `attachScriptsWithLines` adds a listener that prints `waitLine(item)` through `onLine`, so the product construct process, `startProductConstruct`, and the construct process of a build (with its prefix `wishem: `) print it. The wait does not pause the time.

### D5: The product panel

`useWaiting(stage)` reads `waiting` of the part `update` of the stage link (`[]` with no link). `ProductTool` gives it to `ProductPanel` only when the select `Model` is `Product`, as it does for the fault. `ProductPanel` marks each entity with a component of a waiting type (`scriptWaits` of the entity list item) and gives the inspector one text for each component of a waiting type. `waitText(item, label)` writes the text with the label of the component type from the model.

## Interfaces

```ts
// @thrashplay/wishem-update (src/part.ts, exported from src/index.ts)
export interface MissingField {
  readonly prop: string
  readonly field: Id
}
export interface WaitingScript {
  readonly script: string
  readonly componentType: Id
  readonly missing: readonly MissingField[]
}
export interface UpdatePart {
  // ...the members of main
  readonly waiting: readonly WaitingScript[]
}
// src/waiting.ts
export const waitingScripts: (model: Model, scripts: Iterable<LoadedScript>) => readonly WaitingScript[]
// src/scripts-port.ts
export interface ScriptsPortOptions {
  // ...
  onWait?: (item: WaitingScript) => void
}
export interface ScriptsPort {
  // ...
  onWait(listener: (item: WaitingScript) => void): () => void
}

// @thrashplay/wishem-construct-manager (src/product-construct.ts, entry node)
export const waitLine: (item: WaitingScript) => string

// @thrashplay/wishem-workbench-app (private)
// src/tools/script-fault.ts
export const useWaiting: (stage: StageState) => readonly WaitingScript[]
export const waitText: (item: WaitingScript, label: string) => string
// ProductPanelProps: waiting?: readonly { componentType: Id; text: string }[]
// EntityListItem: scriptWaits?: boolean
// EntityInspector props: waits?: Readonly<Record<Id, string>> (the text by component ID)
```

## The path of an undo

```mermaid
sequenceDiagram
  participant W as Workbench hub
  participant M as Construct manager
  participant S as Code storage and watch
  participant P as Product construct (play)
  W->>M: hub/rewind (product and product-code restored)
  M->>P: store/replace-definitions (field phase removed)
  Note over P: waiting = [Color: phase]
  P->>P: time/advance (Color dropped, Count runs, no fault)
  W->>S: write of the old code files
  S->>P: update/reload (old prop map)
  Note over P: waiting = []
  P->>P: time/advance (old Color runs)
```

## Examples

The output of a product construct process when a sidecar names a missing field:

```text
the script Color waits for the field fld_22222222-2222-4222-8222-222222222222 of the prop "phase"
```

In a build: `wishem: the script Color waits for the field fld_22222222-2222-4222-8222-222222222222 of the prop "phase"`. Two missing fields: `the script Color waits for the field fld_2… of the prop "phase", the field fld_3… of the prop "speed"`.

The part `update` after the removal:

```json
{
  "fault": null,
  "waiting": [
    {
      "script": "Color",
      "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
      "missing": [{ "prop": "phase", "field": "fld_22222222-2222-4222-8222-222222222222" }]
    }
  ]
}
```

## UI

The ruling fixes the look: the catalog `Callout` (variant `warning`, title `Script waits`) and the catalog `Badge` (variant `warning`, text `Script waits`), as the fault uses `danger` and `Script error`. No new token and no new component. The text is in "The inspector shows a waiting script on its component" of the product panel delta.

```text
+ Entities ----------------+ Inspector -------------------------------------------+
| Counter, Color           | Color  C_5D1F8A3E                                    |
|  [SCRIPT WAITS]          | [x] Enabled                                          |
|  E_C0D5E6F1              | | Script waits                                       |
| Box                      | | The script Color waits for the field fld_2222… of  |
|  E_8E2A5C71              | | the prop "phase". The component type Color does    |
|                          | | not have it. The script runs again when the field  |
|                          | | comes back or when the script changes.             |
|                          | color   #1d4ed8                                      |
+--------------------------+------------------------------------------------------+
```

- States: no wait (no callout, no badge), a wait (callout and badge), a wait and a fault on one entity (badge `Script error` then `Script waits`; callout `Script error` then `Script waits`), light and dark. The callout has no loading, empty, or disabled state.
- Narrow: at 390 pixels the text wraps and the badges wrap to the next line of the item, as the badge `Script error` does.
- Keyboard and focus: the callout has no control and no focus stop, and no role `alert` (the wait is a status, not an error). The badge is text in the button of the item, so the accessible name holds it.
- Style guide: "Inspector, script waits" and "Entity list, script waits" in the group `product` (`ProductPanelSpecimens.tsx`), and "Inspector, script waits, narrow" in `Narrow.tsx` (group `panels`).

## Package Impact

| Package                                | Published | Bump  | Why                                                                        |
| -------------------------------------- | --------- | ----- | -------------------------------------------------------------------------- |
| `@thrashplay/wishem-update`            | private   | minor | `waiting`, `WaitingScript`, `waitingScripts`, `onWait`, the dropped events |
| `@thrashplay/wishem-construct-manager` | private   | minor | `waitLine` and the line of the product construct                           |
| `@thrashplay/wishem-workbench-app`     | private   | minor | the callout and the badge of a wait, the style guide                       |
| `@thrashplay/wishem-agent`             | private   | patch | the guide topic `script-api.md`                                            |

No published package changes. `product-build` gets the line through `construct-manager` with no code change, so it has no changeset.

## Tests and fixtures

- Each wait in a test with real processes or a browser is an event (`untilApplied` of `construct-manager/src/script-host/attach-test-support.ts`, a subscription of a port, or `expect` of Playwright), never a delay. Each wait has its own limit of at least 3 times the expected time, and the sum of the limits is less than the timeout of the test.
- The hold point of the undo test is `holdCodeWrite` of `startConstruct`: the code write of the rewind waits for a promise that the test resolves.
- The test of a rewind targets the sequence number BEFORE the input to undo (`before = workbench.hub.seq` before `replace-definitions`). The restored values differ from the current ones: one field against two, and the handler of the wish against the old handler.
- A test leaves no process behind: it closes the manager and the construct in `finally` or `afterEach`, and the child test checks that the PID of the product construct process is gone.
- Each new test with real processes or a browser runs 5 times: 3 plain, and 2 with `under-load.mjs`.

## The test guide

Steps 1 to 3 are automated tests. Step 1 has a real run on `main` (the probe of the report, 2026-12-08, `0b9216959`). The other results are the results after the change.

1. `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/product-construct.undo-field.test.ts` (new; the probe `repro-1567.test.ts.txt` with assertions, cases `held` and `free`; limits: each wait 5 s (expected 0.5 s), timeout 30 s). On `main`, both cases give the fault `The component type "Color" has no field with the ID "fld_22222222-2222-4222-8222-222222222222"` after the second tick, and the record `update/start store/replace-definitions update/reload time/advance store/replace-definitions time/advance time/set-running update/reload`. After the change, case `held`: `fault` is `null` and `waiting` names `Color` and `phase` after the second tick; the record is `update/start store/replace-definitions update/reload time/advance store/replace-definitions time/advance update/reload` with no `time/set-running`; after the reload `waiting` is `[]`, and a third tick applies with `fault` `null`. Case `free`: the order of the two paths is not fixed, so the test asserts only `fault` `null` after each tick, no `time/set-running` in the record, and `waiting` `[]` after the reload.
2. First `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-construct-manager` (the child runs `dist/product-construct-process.js`). Then `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/construct-manager.wait.child.test.ts` (new; `childProcessLauncher`, a product with the type `Color` (field `color`) and the script `Color` whose sidecar maps `phase` to `fld_22222222-2222-4222-8222-222222222222`; limits: start 15 s (3 s), each wait 5 s (0.5 s), stop 10 s (2 s), timeout 60 s). After the change: the lines of `play` hold one line `the script Color waits for the field fld_22222222-2222-4222-8222-222222222222 of the prop "phase"` and no fault line; three ticks apply with `running` `true`. `constructs/send` with `store/replace-definitions` that adds the field: `waiting` is `[]`, and the next tick writes `phase` `1`. After the stop, the PID of the process is gone.
3. `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=script-waits` (new file `tests/script-waits.guide.spec.ts` on the server `--run`; limits `WAIT` 3 s and `RELOAD` 10 s of `reload-support.ts`, timeout 60 s). Press `Run`. Write `.e2e-run-scripts/Color.script.json` with the extra prop `phase` mapped to `fld_22222222-2222-4222-8222-222222222222`. After the change: after the reload, the item `Counter, Color` shows `SCRIPT WAITS`, the group `Color` of the selected entity shows the callout `Script waits` with the text of the product panel delta, the run bar shows no fault line and the status `Running`, the count grows by at least 3, and the color stays. Write the original sidecar again: after the reload, the badge and the callout go, and the color changes.
4. Each test of step 1 to 3 runs 5 times. The plain run is the command of the step. The run under load is `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <the command of the step without heavy.mjs>`. Result: 5 passed runs for each file.

The tests with no real process: `update` (`waiting.test.ts`: the scenarios of the delta; `update.waiting.test.ts`: the events of D3 on each path; `update.waiting.replay.test.ts`: a rewind and a replay; `scripts-port.wait.test.ts`: `onWait`), `construct-manager` (`waitLine`, `attachScriptsWithLines`), `workbench-app` (`waitText`, `useWaiting`, `EntityList`, `EntityInspector`, `ProductPanel`, `ProductTool`), and the style guide (screenshots and axe).

## Open work in the same files

- #1418 (`1358-tasks-guide`, implemented): `workbench-app/README.md`, `playwright.config.ts`, `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, and `tests/server-cleanup.ts`. This change adds the project `script-waits` to `playwright.config.ts` and a line to the README. The change that merges second rebases and keeps both projects.
- #1578 (plan of #1557, `1557-task-adds-assets`): `update/src/part.ts`, `src/update.ts`, `src/run-task.ts`, `update/README.md`, `agent/guide/script-api.md`, and `workbench-app/README.md`. Both change `UpdatePart` and `taskResult`/`runHandlers` nearby. The change that merges second rebases and runs the `update` tests and the replay tests again.
- #1566 (plan of #975, `975-each-image-cache`): `update/src/index.ts`, `update/README.md`, the architecture README, and `workbench-app/README.md`. Text and export lists merge.
- #1564 (plan of #1434, `1434-agent-reads-names`): `ProductPanel.tsx`, `ProductTool.tsx` and their tests, the deltas of `product-panel` and `component-catalog`, `designer-guide.md`, and the architecture README. Both give `ProductPanel` new props. The change that merges second rebases, runs the tests of `workbench-app`, and takes the screenshots again.
- #1579 (fix of #1576): `agent/guide/script-api.md`. This change adds one section "A wait" after "A fault". Text merges.

Open bugs that touch the same files or behavior:

- #1434 (two entities show with the same name in the product panel): `ProductPanel.tsx`. No change here; the badge follows the entity, not its name.
- #1576 (the script check accepts `// @ts-ignore`): `agent/guide/script-api.md` only. No change here.
- #1058 (a list value with `toJSON` or a Proxy in the result of a handler ends the process): `update/src/update.ts` and the handler results. No change; a waiting script returns no result.

## Risks / Trade-offs

- [A field removed by hand stops the script with no fault] → The callout, the badge, and the line show the wait and name the field.
- [A component added while its script waits gets no `start`] → The ruling drops each event. `Stop` and `Run` start it again. The designer guide says so.
- [The changes of a field during the wait give no `changed` later] → The ruling drops each event. A handler of `time/advance` reads the current props at each tick.
- [The set of waiting types is computed at each input] → A memo by the `definitions` array and the version; a tick does not change the definitions.

## Migration Plan

None. The part `update` is not stored, and the model does not change.
