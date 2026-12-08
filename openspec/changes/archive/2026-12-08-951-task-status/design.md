# Design

## Context

See proposal.md for the reason. The items of #948 marked **Agreed** bind this design. The rulings of the lead are in `/workspace/.agent/wishem/reports/951/`. The goals, the non-goals, the alternatives, the state of `main`, and the other work are in `design-record.md`.

This change builds on the plan of #949 (branch `949-task-runner`) and **merges after #949**. It uses the interfaces of #949 (its design, section Interfaces): `TaskEntry`, `TasksPart`, `createTasks({ inputs })`, `UpdatePart.taskResult`, the result conversion (`update/src/task-result.ts`), `attachScriptHost`, `HostState.tasks`, the update proxy (`script-host/proxy.ts`), `scripts/start.ts`, the fixture `tests/fixtures/tasks/`, and the helpers of `src/start.tasks.guide.test.ts`. Its rules stay: `tasks/stop` for a component that is not working is refused, and a `working` entry of a record becomes `interrupted` at the attach of the runner.

#1264 is on `main` (archived 2026-12-07): `TaskEntry` has `path`, `pending`, `cycle`, and an `event` that can be `null`, and `UpdatePart.taskResult` has `cycle`. #951 depends on #949 for the refusal of `tasks/result`, `tasks/progress`, and `tasks/interrupt` from a client of the link (ruling O6); this change plans no such refusal.

#951 also depends on #1275 ("The workbench page draws the views of the project"; it blocks #951 and #1268). #1275 makes the package `@thrashplay/wishem-ui` (`nodejs/wishem/ui`, the toolkit of the owner decision of #1278), makes the page draw the views of the `--views` folder, and gives a project view the import of the package (its D7 to D9). This change applies after #1275 and does not do that work. Tasks 1 to 4 do not need it; Task 5 starts after it merges.

## Decisions

### D1. The view of a task and the shared read

`core` gets `taskView(tasks, component)`, next to `assetComponent`. It reads the part `tasks` as `unknown` and gives a frozen `TaskView` (Interfaces): `status` (`idle` for no entry or a value that is not one of the four), `event` (the `type` of the event of the entry, or `null`), `error` and `progress` (strings or `null`), `outOfDate` (`true` only when the entry has `outOfDate: true`), and `cycle` (the list of IDs of #1264, or `null`).

A component with no entry gives the frozen constant `IDLE_TASK`. `taskView` keeps a `WeakMap` from the entry object to its view, so one entry gives one view object. `core` also exports the names `TASKS_ID`, `TASKS_STOP`, and `TASKS_RESTORE`; `update` re-exports them.

### D2. The React tools

`ViewTools` gets three members: `task` (`taskView` of the component of the view), `stopTask()`, and `taskOf(component)`. `stopTask()` sends `{ type: 'tasks/stop', payload: { component } }` through `sendInput`, and its promise never rejects. A component that does not work gives the refusal of #949. `taskOf` gives the `TaskView` for a string, and no value for each other argument (as `assetComponent`).

`Renderer` reads the part `tasks` with a second `useSyncExternalStore`. `ViewHost` gets the part and adds it to the inputs of the `useMemo`, so the `wishem` object is new only when the part `tasks` is a different object. The subsystem `tasks` gives the same object when no entry changes (D5). A construct with no part `tasks` gives `undefined`, so each view is `IDLE_TASK`.

The default `task` of the stub is `IDLE_TASK`, and the default `taskOf` gives no value. A call of `stopTask` is recorded as `{ kind: 'stopTask' }` and gives the selected outcome.

### D3. The PixiJS tools

`PixiViewTools` gets the same three members. `RendererOptions` gets `input?: Pick<Port, 'submit'>`. With no input, `stopTask()` gives `{ ok: false, reason: 'not-permitted', problems: [] }`. `stopTask` and `taskOf` stay valid after the `update` that got the tools, so a pointer handler can call them; only `texture` throws after the update. `taskOf` reads the part `tasks` at the call.

The renderer calls `update` of each view again when the part `tasks` is a different object, also when the part `store` is the same object. The stub keeps the first argument of `main`. The default `outcome` of `stopTask` is `{ ok: true, seq: 1 }`, and a test reads the calls in `stub.calls`. `pixi-page` gives no input port.

### D4. The Godot names (for #1273)

#1273 uses these names: `update(node, props, viewport, tools)` when the view declares four parameters, else `update(node, props, viewport)`; `tools.task` (a Dictionary with the keys of `TaskView`); `tools.stop_task()` (gives a `Submission`); and `tools.task_of(id)` (a Dictionary, or `null` for a value that is not a string). This change writes no GDScript.

### D5. Out of date

When the update subsystem applies a successful `tasks/result` (no `error`, no write problem, no refusal), it puts `made` in `taskResult` of the part `update`:

- `fields`: the field IDs of the props of the mark (`entry.props`), with the prop map of the version that applies the result, without the props that the result writes on its own component (the keys of `result` other than `through`), sorted. A prop that the prop map does not have is left out.
- `hash`: `propsHash(fields, values)`, with the values of these props in the mark.

The successful outcomes are a result with no `changed`, a result whose `changed` handlers ran, and a result whose writes stay under a fault that a handler of a target made (#1264 D2). Each other outcome (a fault held when the result came, an error of the task, a write problem, a cycle, a refusal under `invalidReference: 'refuse'`) gives `made` `null`.

`propsHash` (no Node.js API) is FNV-1a with 64 bits over the UTF-16 code units of `JSON.stringify` of `[[fieldId, value ?? null], ...]`, as `fnv1a64-` and 16 lowercase hexadecimal digits.

The model subsystem `tasks` gets two fields in each entry: `made: TaskMade | null` (initial `null`) and `outOfDate: boolean` (initial `false`). A component has one `made`: a successful result of each event replaces it. In each input, the subsystem works in this order:

1. It ends the entries of the input (result, stop, interrupt; #949 and #1264 D4 step 1). A successful result sets `made` of the entry that it ends, from `taskResult.made`, matched by the `seq` of the entry before any promotion. A result whose writes stay under a held fault of a target (#1264 D2) is a successful result and sets `made`. An error, a stop, an interrupt, a write problem, and a cycle keep `made`. The entry that a refused write makes for a target (#1264 D3) has `made` `null` and `outOfDate` `false`; an existing target entry keeps them.
2. A promotion of a pending mark (#1264 D4 step 2) comes after step 1. The promoted entry keeps the `made` that step 1 set and the `outOfDate` of the ended entry; step 3 then sets `outOfDate` for that `made`.
3. For each entry with `made`, it reads the component in the part of `options.store` (default `store`). `outOfDate` is `true` when the component exists and `propsHash` of its current values differs from `made.hash`; a component that is gone gives `false`. It skips this step when that part is the same object as at the last input and no entry got a new `made` in this input (a tick scans nothing).
4. It gives the same part object when no entry changes.

The subsystem keeps a `WeakMap<TaskMade, { fields: object; hash: string }>`. A hash is reused only when the `made` object and the `fields` object of the component both match the memo. The part holds no cache. A replay and a rewind give the same `made` and `outOfDate`, because each is a function of the record.

A failed run keeps `made` of the last successful result (Agreed: "the hash of the props of its last successful result"). A new mark keeps `made` and `outOfDate`.

### D6. The input tasks/restore

`tasks/restore` with `{ facts: Record<Id, TaskMade> }` is applied only by the subsystem `tasks`. It is refused (`invalid`) when its source is not `task-storage`, with `The input tasks/restore comes only from the task storage.`, and when a fact is not `{ fields: string[], hash: string }`. A client of the link selects its own subsystem IDs in `hello`, so each link also refuses `tasks/restore` with `not-permitted` (`refusedInputs`): `startConstruct` of `host-nodejs` (the workbench), and `startProductConstruct` and the product construct process of `construct-manager` (the product build runs this process). `TASKS_RESTORE` is a name of `core`, so `host-nodejs` needs no new dependency. For each fact whose component is in the store:

- an entry exists: its `made` is set;
- no entry: a new entry `status: 'idle'`, `entity` of the component, `script` `''` (a later mark sets it from the script of its event), `event: null`, `props: {}`, `version` and `digest` of the part `update` (from `context.read()`), `timeLimit: 0`, `seq` of the input, `path: [component]`, `pending: []`, `cycle: null`, `error: null`, `progress: null`, `made`, `outOfDate: false`. An existing entry keeps each field but `made`.

A fact for a component that the store does not hold is ignored. Then step 3 of D5 sets `outOfDate`. `TaskEntry.event` is `ScriptEvent | CustomEvent | null` on `main` (#1264). The runner and `runTask` take `TaskEntry` and give `The entry has no event.` for `event` `null`; this change adds no type for an entry with an event.

### D7. The task storage

`attachTaskStorage(hub, options)` of `construct-manager` (entry `node`) attaches the input subsystem `task-storage` and the output subsystem `task-storage-reader`. It touches only `.wishem/tasks.json` and `.wishem/tasks.json.tmp` of the workbench model folder. The file holds component IDs, field IDs, and hashes, and no value of a field. A workbench with no file starts as before, and the entries of a record of #949 keep `made: null`.

- **Start.** It reads `<folder>/.wishem/tasks.json`. A file that does not exist gives no input. A file that is not valid, or above 4 MiB (4194304 bytes, not read), gives the line `wishem: .wishem/tasks.json is not valid, so it is ignored` and no input. A read that fails for a reason other than `ENOENT` (of `stat` or of the read) gives the line `wishem: .wishem/tasks.json cannot be read, so it is not kept: <message>`, no input, and no write until the process stops, so the file keeps the facts that it holds. Else it submits `tasks/restore` with the facts and resolves after the hub applies it. A refusal gives one line with the problems.
- **Write.** After each `applied` event (also `hub/rewind`), it makes the facts of the part `tasks`: each entry with `made`, by component ID, in the order of the IDs. When the text differs from the text that it last read or wrote, it writes `.wishem/tasks.json.tmp` (each write replaces it) and renames it. It makes `.wishem/` when it does not exist. One write runs at a time; a change during a write gives one more write with the newest facts. A failed write gives `wishem: .wishem/tasks.json cannot be written: <message>`, and the next change writes again.
- **Close.** `close()` removes the listener and resolves after the write in flight and the one write that waits. The input subsystem stays attached until the hub stops, so no client of the link can take the ID `task-storage`. `onWrite(text)` is for tests.

The file:

```json
{ "version": 1, "facts": { "c_5b1e…": { "fields": ["fld_0c9e…", "fld_7d1f…"], "hash": "fnv1a64-9c3e5a0b7f2d4e16" } } }
```

`start.ts` calls `attachTaskStorage(hub, { folder: model, onLine: log })` in `onStart`, before `attachScriptHost`, when a script host runs. So `tasks/restore` is an input before `update/start`, and no entry is `working` at the start. The close of the workbench closes the storage before the hub stops. The product model folder and a product construct get no task storage: in a product construct the part `tasks` starts empty (Agreed).

### D8. The stage

`createStageInput` accepts `update/send` and `tasks/stop`, and passes both to `play` with `constructs/send`. Each other input is refused with `not-permitted`. The message of a refusal is `The stage takes only custom events and the stop of a task. Ask the agent to use a custom event for this input.` The link of the stage keeps no input subsystem. The stage cannot change `made`: it passes no `tasks/restore`.

### D9. TaskStatus in the toolkit package

`TaskStatus` is a top-level component of `@thrashplay/wishem-ui` (#1278): `nodejs/wishem/ui/src/components/TaskStatus.tsx`, its test beside it, and `src/index.ts` exports `TaskStatus` and `type TaskStatusProps` (no helper). `ui` gets the dependency `@thrashplay/wishem-core` (`workspace:*`) for `TaskView`, so the package view shows the arrow from `ui` to `core` and `render.mjs --check` runs. `onStop` has a local result type, so `ui` does not depend on `renderer-react`: an object that is `InputOutcome` or `PixiInputOutcome` fits it. `TaskStatus` makes the refusal text with its own private function of the reasons of `InputOutcome`. The test uses `useRender` of `ui/src/test/render.ts`; `ui` gets no Testing Library. The specimens of the group `tasks` stay in the style guide of `workbench-app` and import `TaskStatus` from the package. The fixture view `Generator` imports it from `@thrashplay/wishem-ui`, and passes the check through the map of #1275 D8.

## Interfaces

`@thrashplay/wishem-core` (root entry, no Node.js API):

```ts
export const TASKS_ID = 'tasks'
export const TASKS_STOP = 'tasks/stop'
export const TASKS_RESTORE = 'tasks/restore'
export type TaskViewStatus = 'idle' | 'working' | 'failed' | 'interrupted'
export interface TaskView {
  readonly status: TaskViewStatus
  readonly event: string | null
  readonly error: string | null
  readonly progress: string | null
  readonly outOfDate: boolean
  readonly cycle: readonly Id[] | null
}
export const IDLE_TASK: TaskView
export const taskView: (tasks: unknown, component: Id) => TaskView
```

`@thrashplay/wishem-update` (changes of the types of #949):

```ts
export { TASKS_ID, TASKS_STOP, TASKS_RESTORE } from '@thrashplay/wishem-core'
export const TASK_STORAGE_ID = 'task-storage'
export interface TaskMade {
  readonly fields: readonly string[]
  readonly hash: string
}
export interface TaskRestorePayload {
  facts: Record<Id, TaskMade>
}
export const propsHash: (fields: readonly string[], values: readonly (FieldValue | undefined)[]) => string
// TaskEntry gets: made: TaskMade | null, outOfDate: boolean (path, pending, cycle, and the event that can be null are of #1264)
// TaskOutcomeRecord (UpdatePart.taskResult) gets: made: TaskMade | null, beside cycle of #1264
// createTasks(options: { inputs: readonly string[]; store?: string }): store defaults to 'store'; inputs gain tasks/restore
```

`@thrashplay/wishem-construct-manager` (entry `node`):

```ts
export interface TaskStorageOptions {
  folder: string // the model folder of the workbench
  onLine?: (line: string) => void
  onWrite?: (text: string) => void | Promise<void> // for tests; the storage awaits it
}
export interface TaskStorage {
  close(): Promise<void>
}
export const attachTaskStorage: (hub: Pick<Hub, 'attach'>, options: TaskStorageOptions) => Promise<TaskStorage>
```

`@thrashplay/wishem-renderer-react`:

```ts
export interface ViewTools<Values extends object = Readonly<Record<string, FieldValue>>> {
  // ...the five members of main
  readonly task: TaskView
  stopTask(): Promise<InputOutcome>
  taskOf(component: FieldValue | undefined): TaskView | undefined
}
export type ViewToolsCall = /* the three kinds of main */ { readonly kind: 'stopTask' }
export interface StubTasks {
  task?: TaskView
  taskOf?: ViewTools['taskOf']
}
export const stubViewTools: <Values extends object>(
  outcome?: InputOutcome | ((call: ViewToolsCall) => InputOutcome | Promise<InputOutcome>),
  images?: StubImages,
  tasks?: StubTasks,
) => ViewToolsStub<Values>
export type { TaskView } from '@thrashplay/wishem-core' // and IDLE_TASK
```

`@thrashplay/wishem-renderer-pixi`:

```ts
export type PixiInputOutcome =
  | { readonly ok: true; readonly seq: number }
  | {
      readonly ok: false
      readonly reason: RejectionReason | 'unknown' | 'failed'
      readonly problems: readonly InputProblem[]
    }
export interface PixiViewTools {
  // assetComponent and texture of main
  readonly task: TaskView
  stopTask(): Promise<PixiInputOutcome>
  taskOf(component: FieldValue | undefined): TaskView | undefined
}
export interface RendererOptions {
  /* ... */ input?: Pick<Port, 'submit'>
}
export interface StubPixiTasks {
  task?: TaskView
  taskOf?: PixiViewTools['taskOf']
  outcome?: PixiInputOutcome
}
export type PixiViewToolsStub = PixiViewTools & { readonly calls: readonly { readonly kind: 'stopTask' }[] }
export const stubPixiViewTools: (images?: Partial<PixiViewTools>, tasks?: StubPixiTasks) => PixiViewToolsStub
```

`@thrashplay/wishem-ui` (made by #1275; `src/index.ts` adds `export { TaskStatus }` and `export type { TaskStatusProps }`):

```ts
export interface TaskStatusProps {
  task: TaskView // from @thrashplay/wishem-core
  /** With no value, no Stop button. */
  onStop?: () => Promise<
    | { readonly ok: true }
    | { readonly ok: false; readonly reason: string; readonly problems: readonly { readonly message: string }[] }
  >
}
export const TaskStatus: (props: TaskStatusProps) => JSX.Element
```

## Data Model

New: `TaskView`, `TaskMade`, `TaskFact` (a record of `.wishem/tasks.json`). Modified: `TaskEntry` (`made`, `outOfDate`), `UpdatePart.taskResult` (`made`).

```mermaid
classDiagram
  class TaskEntry { status; event; error; progress; made; outOfDate; path; pending; cycle }
  class TaskMade { fields: string[]; hash }
  class TaskView { status; event; error; progress; outOfDate; cycle }
  TaskEntry "1" o-- "0..1" TaskMade : made of the last successful result
  TaskView ..> TaskEntry : taskView reads
```

The file `.wishem/tasks.json` is its own store of persisted data, with its own entity diagram (`entities-task-facts-{light,dark}.svg`):

```mermaid
erDiagram
  Component ||--o| TaskFact : "has the result facts of"
  TaskFact {
    string component PK "Component.id"
    string_list fields
    string hash
  }
```

`outOfDate` is a flag beside the status, which keeps the lifecycle of #949 and #1264:

```mermaid
stateDiagram-v2
  [*] --> current: successful result (made set)
  current --> outOfDate: a prop of made.fields changes
  outOfDate --> current: the old value again, or the next successful result
  outOfDate --> outOfDate: failed, stopped, or interrupted run
```

## Sequence

```mermaid
sequenceDiagram
  participant V as View (page)
  participant H as Hub (workbench process)
  participant S as Task storage
  participant F as .wishem/tasks.json
  S->>F: read (onStart, before attachScriptHost)
  S->>H: tasks/restore { facts }
  V->>H: update/send generate
  H-->>V: wishem.task.status working
  V->>H: tasks/stop { component C } (wishem.stopTask)
  H-->>V: failed, The task was stopped.
  Note over V,H: later run: tasks/result with taskResult.made
  H-->>S: applied
  S->>F: write (temp file + rename)
  V->>H: store/set-field prompt
  H-->>V: outOfDate true
```

## Examples

The record of a restart: the first input is the restore, before `update/start`.

```json
{ "seq": 1, "source": "task-storage", "type": "tasks/restore", "payload": { "facts": { "c_5b1e…": { "fields": ["fld_0c9e…", "fld_7d1f…"], "hash": "fnv1a64-9c3e5a0b7f2d4e16" } } } }
{ "seq": 2, "source": "scripts", "type": "update/start", "payload": null }
```

A stop of a component that does not work: `wishem.stopTask()` gives `{ "ok": false, "reason": <reason of #949>, "problems": [...] }`, and `TaskStatus` shows `The task is not stopped.` and the text of the outcome.

## UI

**Option.** `TaskStatus` (`ui/src/components/TaskStatus.tsx`) shows one `TaskView`; a view of the workbench imports it from `@thrashplay/wishem-ui`. Accepted by the lead (ruling O3): one line of badges, with the text of the status beside it, and `Stop` at the end. It reuses `Badge`, `Spinner`, and `Button`. The other options are in `design-record.md`.

**Look.**

```text
Idle            [IDLE]
Working         [◌ WORKING]  generate · Asking the service          [ Stop ]
Stop refused    [◌ WORKING]  generate                                [ Stop ]
                The task is not stopped. <outcome text>
Failed          [FAILED]  generate
                The service answered 500.
Stopped         [FAILED]  generate
                The task was stopped.
Interrupted     [INTERRUPTED]  generate
                The task was interrupted.
Out of date     [IDLE] [OUT OF DATE]
Failed, old     [FAILED] [OUT OF DATE]  generate
                The service answered 404.
```

A view of a task (specimen and fixture): the prompt, a 64×64 thumbnail, `Generate`, and `TaskStatus`.

**Roles.** Idle: `neutral` badge. Working: `info` badge with the `Spinner` (it stops for `prefers-reduced-motion`, as on `main`). Failed: `danger`. Interrupted and Out of date: `warning`. `Stop`: the `neutral` variant of `Button`, with `loading` while the stop is sent. The text of the event is `text-fg-muted`; the error is `text-fg`. No new token and no raw colour.

**States.** Each line of the Look, no `onStop` (no button), and narrow, in light mode and in dark mode. There is no empty state (idle is the state with no entry) and no disabled state (with no `onStop` there is no button).

**ARIA.** The badges, the error, and the outcome text of a refused stop are in one element with `role="status"` (a polite live region), so a screen reader says a new status, a new error, and a refusal. A new status of the task, or a new press of `Stop`, removes the outcome text of a refused stop. The progress text is outside the live region, so a progress each second is not said. `Stop` is outside the live region and has the accessible name `Stop the task generate` (`Stop the task` when `event` is `null`). The spinner is `aria-hidden`. The element with `role="status"` has `display: contents`, so the error and the refusal text go on their own line below `Stop`.

**Keyboard and focus.** `Stop` is in the tab order and works with Enter and Space. When the status stops being `working` while `Stop` has the focus, the focus moves to the root element of `TaskStatus` (`tabIndex={-1}`).

**Narrow viewport.** The line wraps: the badges stay together, the text wraps with `wrap-anywhere`, and `Stop` goes to the next line. No horizontal scroll at 320 pixels.

**Style guide.** In `workbench-app`, a new group `tasks` (test id `components-tasks-<theme>`) with the specimens of the spec `wishem/design-system/component-catalog`. The task views use `stubViewTools` with a `TaskView` and an image of a `data:` URL, and import `TaskStatus` from the package. The screenshots `components-tasks-{light,dark}.png` are new baselines.

## Failure Modes

| Failure                                | Behavior                                                                              | Recovery                |
| -------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------- |
| No file                                | no restore; no `made`                                                                 | the next result writes  |
| File not JSON, not valid, or > 4 MiB   | one line; no restore                                                                  | the next change writes  |
| The file cannot be read (not `ENOENT`) | one line; no restore; no write in this process                                        | the next start reads it |
| A write fails                          | one line; the part keeps its state                                                    | the next change writes  |
| The process stops during a write       | `.wishem/tasks.json.tmp` stays; the old file is whole                                 | the next write replaces |
| A rewind to before a result            | `made` of that state; the file gets that state                                        | none needed             |
| A rewind to before `tasks/restore`     | the file gets no fact; a restart there loses all                                      | none (accepted)         |
| `tasks/restore` from a link client     | `not-permitted`; the ID `task-storage` is in use while the storage runs (`id-in-use`) | none needed             |
| `stopTask()`, component not working    | refused by #949; the view shows the text                                              | none needed             |
| The link ends during `stopTask()`      | `unknown`; no new send                                                                | press `Stop` again      |
| A hash collision of `propsHash`        | no out of date mark (one in 2^64)                                                     | run the task again      |

The storage sends the restore one time for each start. A write of the file is idempotent.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                |
| -------------------------------------- | -------------------- | ----- | -------------------------------------------------- |
| `@thrashplay/wishem-core`              | private              | minor | `taskView`, `TaskView`, `IDLE_TASK`, `TASKS_*`     |
| `@thrashplay/wishem-update`            | private              | minor | `made`, `outOfDate`, `propsHash`, `tasks/restore`  |
| `@thrashplay/wishem-host-nodejs`       | private              | patch | the workbench link refuses `tasks/restore`         |
| `@thrashplay/wishem-construct-manager` | private              | minor | task storage; proxy passes `made`; product links   |
| `@thrashplay/wishem-renderer-react`    | private              | minor | `task`, `stopTask`, `taskOf`, the stub             |
| `@thrashplay/wishem-renderer-pixi`     | private              | minor | the same members, the optional input port          |
| `@thrashplay/wishem-ui`                | private              | minor | `TaskStatus` and its props; dependency on `core`   |
| `@thrashplay/wishem-workbench-app`     | private              | minor | style guide group `tasks`, stage input, `--tasks`  |
| `@thrashplay/wishem`                   | private              | patch | the installed workbench keeps `.wishem/tasks.json` |
| `@thrashplay/wishem-agent`             | private              | patch | the topics `view-api` and `renderers`              |
| `@thrashplay/wishem-docs-check`        | private              | patch | the architecture document, the arrow from `ui`     |

No published package changes. `pixi-page`, `three-renderers`, and `product-build` do not change; the final review runs their checks.

## The test guide

The expected results are the results after the change. Steps 2 to 8 need #1275. The fixture is `workbench-app/tests/fixtures/tasks-status/`: a copy of `tasks/` of #949 in which `Generator` has the string field `prompt` (value `a slime`), the task `generate` sends `prompt` as `description`, and there is no task `start` (a task `start` would replace `made` at each start). Task 5 gives the React views: `Generator` imports `TaskStatus` from `@thrashplay/wishem-ui` and shows it with `wishem.task` and `onStop={wishem.stopTask}`, and its task calls `progress('Asking the service')` before the request; `Shot` shows `wishem.task.status`, `error`, and `outOfDate` as text, and has a button `Stop` that calls `wishem.stopTask()`. `<C>` is the component of `Generator`.

1. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-fake-image-service`. Run `WISHEM_FAKE_IMAGE_KEY=test-key node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log /tmp/fake.log`. It prints `fake-image-service: listening at http://127.0.0.1:<port>`. The URL of the service is `http://127.0.0.1:<port>/v2/create-image-pixen`. Run `node -e "const s=require('net').createServer(()=>{}).listen(0,'127.0.0.1',()=>console.log(s.address().port))"`. It prints the port of a service that never answers.
2. Copy the fixture to `/tmp/t951/`. Run `node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/t951/workbench/model --scripts /tmp/t951/workbench/scripts --views /tmp/t951/workbench/views --product /tmp/t951/product/model --product-scripts /tmp/t951/product/scripts --product-views /tmp/t951/product/views`. Open the page. The view of `Generator` shows the badge `IDLE` and no `Stop`.
3. Set `service` of `Generator` to `http://127.0.0.1:<port>` of the service that never answers. Click `Generate`. The view shows `WORKING` with the spinner, `generate · Asking the service`, and `Stop`. Press Tab to `Stop` and press Enter. The view shows `FAILED` and `The task was stopped.`, and the focus is on the status. The image keeps its hash.
4. Set `service` to the URL of step 1. Click `Generate`. The view shows `WORKING`, then `IDLE` and the PNG. `/tmp/t951/workbench/model/.wishem/tasks.json` holds one fact for `<C>`.
5. Change `prompt` of `Generator` in the inspector. The view shows `IDLE` and `OUT OF DATE`. Change `prompt` back to its old value. `OUT OF DATE` goes. Change it again. `OUT OF DATE` shows.
6. Stop the workbench with Ctrl+C, and run the command of step 2 again. The terminal shows no line about `tasks.json`. The view shows `IDLE` and `OUT OF DATE`.
7. Set `service` to `http://127.0.0.1:<port>/missing`, with the port of the fake service of step 1. Click `Generate`. The view shows `FAILED`, `The service answered 404.`, and `OUT OF DATE`. The run bar does not show `Paused`.
8. Write `{` into `.wishem/tasks.json`, and run step 6 again. The terminal shows `wishem: .wishem/tasks.json is not valid, so it is ignored`, and the view shows `IDLE` with no `OUT OF DATE`. After the next successful `Generate`, the file is valid JSON again.
9. Press `Run` in the stage. Set `service` of `Shot` to `http://127.0.0.1:<port>` of the service that never answers, and click its `Generate` in the stage. The stage shows `working`. Click its `Stop`. The stage shows `failed` and `The task was stopped.`, and no refusal message shows below the stage.
10. Run `node -e "const h=require('http');h.createServer((q,s)=>{const b=[];q.on('data',c=>b.push(c)).on('end',()=>setTimeout(()=>{h.request({host:'127.0.0.1',port:process.argv[1],path:q.url,method:q.method,headers:q.headers},a=>{s.writeHead(a.statusCode,a.headers);a.pipe(s)}).end(Buffer.concat(b))},10000))}).listen(0,'127.0.0.1',function(){console.log(this.address().port)})" <port>` with the port of the fake service. It prints the port of a proxy that sends each request to the fake service after 10 seconds. Press `Pause` in the run bar. Set `service` of `Shot` to `http://127.0.0.1:<proxy port>/v2/create-image-pixen`, and click `Generate` in the stage. The stage shows `working`. Press `Step` before 10 seconds pass. After the answer, the stage shows `idle`. Press `Step back`. The stage shows `interrupted` and `The task was interrupted.`, and `/tmp/fake.log` has no line after the line of this request.

Automated tests (the limits and the sums are in `tasks.md`, Tasks 2 and 5):

- Five Playwright specs with the e2e mode `--tasks` (port 4208) in `workbench-app/tests/`: `tasks.status.guide.spec.ts` (steps 2 to 5), `tasks.restart.guide.spec.ts` (steps 4 to 6), `tasks.failed.guide.spec.ts` (step 7), `tasks.invalid.guide.spec.ts` (step 8), and `tasks.stage.guide.spec.ts` (steps 9 and 10). The mode has no route for a test. A spec starts the server itself in its own process group, reads the lines of its output, restarts it with the same `--tasks-root` folder, runs the fake service in its own process, and reads and writes `.wishem/tasks.json` with `node:fs`.
- `workbench-app/src/start.tasks-status.guide.test.ts` (real processes, through the link) does steps 4 to 8 at the data level: the part `tasks`, the file, the record of the restart, and the line of the file that is not valid. Through the link, a client that selects the ID `task-storage` gets `id-in-use`, and another client that sends `tasks/restore` gets `not-permitted`. It runs on Node.js 24 and 26.
- The tests of `update`, `host-nodejs`, `construct-manager`, `renderer-react`, and `renderer-pixi` cover each scenario of the specs, also the rewind and the replay.
