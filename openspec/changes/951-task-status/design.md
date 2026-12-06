# Design

## Context

See proposal.md for the reason. The brief of the milestone is issue #948. Its items marked **Agreed** bind this design. The rulings of the lead on the outline (O1 to O7, 2026-12-06) are in `/workspace/.agent/wishem/reports/951/951-outline-rulings.txt`. The alternatives and the reasons are in `design-record.md`.

This change builds on the plan of #949 (branch `949-task-runner`, reviewed, apply in progress) and **merges after #949**. The interfaces of #949 that this change uses (design of #949, section Interfaces):

- `@thrashplay/wishem-update`: `TaskEntry`, `TasksPart`, `TASKS_ID`, `TASKS_STOP`, `TaskStopPayload`, `createTasks({ inputs })`, `UpdatePart.taskResult`, and the result conversion of #949 D4 (`update/src/task-result.ts`).
- `@thrashplay/wishem-construct-manager`: `attachScriptHost` (the runner attaches before `update/start`), `HostState.tasks`, and the update proxy (`script-host/proxy.ts`).
- `workbench-app`: `scripts/start.ts` (`createTasks` in `subsystems`, `onStart`), the fixture `tests/fixtures/tasks/` (workbench script `Generator`, product script `Shot`, their React views), and the helpers of `src/start.tasks.guide.test.ts`.
- The rules of #949: `tasks/stop` for a component that is not working is refused; a `working` entry of a record becomes `interrupted` at the attach of the runner (#949 D6, ruling R12). This change does not change these rules. It shows the status.

The names of #1264 (plan final): `TaskEntry` gets `path`, `pending`, `cycle`, and an `event` that can be `null`; the target of a refused write gets a new entry (`status: 'idle'`, `event: null`, `props: {}`, `timeLimit: 0`). This design uses the same names.

#951 depends on #949 for the refusal of `tasks/result`, `tasks/progress`, and `tasks/interrupt` from a client of the link (ruling O6). This change plans no such refusal.

The current state on `main` that shapes the design:

- `ViewTools` of `renderer-react` (`src/view-tools.ts`) has `setField`, `send`, `submit`, `assetComponent`, and `bytesUrl`. `assetComponent` of `core` is the shared read of the React tools and the PixiJS tools.
- `Renderer` reads only the part `store` with `useSyncExternalStore`. The `wishem` object is a `useMemo` of the component, the definition, the prop map, the input port, the assets, and `bytesUrl`.
- The PixiJS renderer gets no input port (`RendererOptions`). It calls `update` of each view only when the part `store` is a different object.
- The stage (`workbench-app/src/tools/stage-input.ts`) accepts only `update/send` and passes it to `play` with `constructs/send`. `constructs/send` passes each input type.
- The storage subsystems of `host-nodejs` write the model folder. `.wishem/` holds `blobs/` and `replaced/`. The `.gitignore` of a project of `wishem new` has the line `.wishem/`.

## Goals / Non-Goals

**Goals:** each item of #951: `wishem.task`, `wishem.stopTask()`, and `taskOf` in the React and PixiJS renderers; out of date with the hash of the props; the saved fact and its restore at the start; the style guide of the states of a task in a view with the W1 components.

**Non-Goals:** the Godot renderer (#1273, ruling O2; D4 gives its names); the views of a cycle and the end-to-end run of steps 1 to 9 of #948 (#1268); secrets and "needs a key" (#950); the guide topic `tasks` (#952); image generators.

## Decisions

### D1. The view of a task and the shared read

`core` gets `taskView(tasks, component)`, next to `assetComponent`. It reads the part `tasks` as `unknown` and gives a frozen `TaskView`:

- `status`: the `status` of the entry, or `idle` with no entry or a value that is not one of the four.
- `event`: the `type` of the `event` of the entry (a string), or `null`.
- `error`, `progress`: the strings of the entry, or `null`.
- `outOfDate`: `true` only when the entry has `outOfDate: true` (D5).
- `cycle`: the list of IDs of the entry, or `null` (the field of #1264).

A component with no entry gives the frozen constant `IDLE_TASK`. A view thus never needs a test for no value. `taskView` keeps a `WeakMap` from the entry object to its view, so one entry gives one view object. `core` also exports `TASKS_ID` (`tasks`) and `TASKS_STOP` (`tasks/stop`). The names of `update` re-export them, so each name has one source.

### D2. The React tools

`ViewTools` gets three members:

- `task`: `taskView(tasks, component)` of the component of the view.
- `stopTask()`: sends `{ type: 'tasks/stop', payload: { component } }` through `sendInput`. The promise never rejects. A component that does not work gives the refusal of #949 (`invalid`).
- `taskOf(component)`: `taskView(tasks, component)` for a string, and no value for each other argument (as `assetComponent`).

`Renderer` reads the part `tasks` with a second `useSyncExternalStore`. `ViewHost` gets the part and adds it to the inputs of the `useMemo`. So the `wishem` object is a new object when the part `tasks` is a different object, and the same object while it is the same. The model subsystem `tasks` of #949 gives the same object when no entry changes; D5 keeps that rule. A construct with no part `tasks` gives `undefined`, so each view is `IDLE_TASK`.

`stubViewTools(outcome?, images?, tasks?)` gets a third argument `{ task?: TaskView; taskOf?: (component) => TaskView | undefined }`. The default `task` is `IDLE_TASK`, and the default `taskOf` gives no value. A call of `stopTask` is recorded as `{ kind: 'stopTask' }` and gives the selected outcome. `renderer-react` re-exports `TaskView` and `IDLE_TASK` as types and values of its root entry.

### D3. The PixiJS tools

`PixiViewTools` gets `task`, `stopTask()`, and `taskOf(component)` with the meaning of D2. `RendererOptions` gets `input?: Pick<Port, 'submit'>`. With no input, `stopTask()` gives `{ ok: false, reason: 'not-permitted', problems: [] }`. `stopTask` and `taskOf` stay valid after the `update` that got the tools, so a pointer handler can call them; only `texture` throws after the update. `taskOf` reads the part `tasks` at the call.

The renderer calls `update` of each view again when the part `tasks` is a different object, also when the part `store` is the same object. `stubPixiTools` (`src/stub-tools.ts`) gets the same third argument as D2.

`pixi-page` gives no input port, so its views keep the outcome `not-permitted`. The page does not change.

### D4. The Godot names (for #1273)

The Godot part is in #1273. It uses these names, so that the three renderers give the same members: `update(node, props, viewport, tools)` when the view declares four parameters, else `update(node, props, viewport)`; `tools.task` (a Dictionary with the keys `status`, `event`, `error`, `progress`, `outOfDate`, and `cycle`); `tools.stop_task()` (gives a `Submission`); and `tools.task_of(id)` (a Dictionary, or `null` for a value that is not a string). GDScript uses snake case for a function, as `bytes_url` of the remote port does. This change writes no GDScript.

### D5. Out of date

When the update subsystem applies a successful `tasks/result` (no `error`, no write problem, no refusal), it puts `made` in `taskResult` of the part `update`:

- `fields`: the field IDs of the props of the mark (`entry.props`), with the prop map of the version that applies the result, without the props that the result writes on its own component (the keys of `result` other than `through`), sorted. A prop that the prop map does not have is left out.
- `hash`: `propsHash(fields, values)`, with the values of these props in the mark.

`propsHash` of `update` (no Node.js API) is FNV-1a with 64 bits over the UTF-16 code units of `JSON.stringify` of the list `[[fieldId, value ?? null], ...]`, as `fnv1a64-` and 16 lowercase hexadecimal digits. It is not for security; it only compares.

The model subsystem `tasks` gets two fields in each entry: `made: TaskMade | null` (initial `null`) and `outOfDate: boolean` (initial `false`). In each input that it applies:

1. It sets `made` of an entry from `taskResult.made` of a successful result with the `seq` of the entry. An error, a stop, an interrupt, and a write problem keep `made`.
2. For each entry with `made`, it reads the component in the part of `options.store` (default `store`) of the new state. `outOfDate` is `true` when the component exists and `propsHash` of its current field values differs from `made.hash`. A component that is gone gives `false`.
3. It gives the same part object when no entry changes.

The subsystem keeps a `WeakMap` from the `fields` object of a component to its last hash, so an input that leaves a component the same hashes nothing. The part holds no cache. A replay and a rewind give the same `made` and `outOfDate`, because each is a function of the record.

"Until the next run" means until the next successful result: a failed run keeps `made` of the last successful result (Agreed: "the hash of the props of its last successful result"). A new mark keeps `made` and `outOfDate`, so a working entry can show "Out of date".

### D6. The input tasks/restore

`tasks/restore` with `{ facts: Record<Id, TaskMade> }` is applied only by the subsystem `tasks`. It is refused (`invalid`) when its source is not `task-storage`, with `The input tasks/restore comes only from the task storage.`, and when a fact is not `{ fields: string[], hash: string }`. For each fact whose component is in the store:

- an entry exists: its `made` is set;
- no entry: a new entry `status: 'idle'`, `entity` of the component, `script: ''`, `event: null`, `props: {}`, `version` and `digest` of the part `update` (from `context.read()`), `timeLimit: 0`, `seq` of the input, `error: null`, `progress: null`, `made`. When #1264 merged first, also `path: [component]`, `pending: []`, `cycle: null`.

A fact for a component that the store does not hold is ignored. Then step 2 of D5 sets `outOfDate`. `TaskEntry.event` becomes `ScriptEvent | CustomEvent | null`, with the text of #1264; whichever change merges second keeps one copy.

### D7. The task storage

`attachTaskStorage(hub, options)` of `construct-manager` (entry `node`) attaches the input subsystem `task-storage` and the output subsystem `task-storage-reader`.

- **Start.** It reads `<folder>/.wishem/tasks.json`. A file that does not exist gives no input. A file that is not valid gives the line `wishem: .wishem/tasks.json is not valid, so it is ignored` and no input. Else it submits `tasks/restore` with the facts and resolves after the hub applies it. A refusal gives one line with the problems.
- **Write.** After each `applied` event (also `hub/rewind`), it makes the facts of the part `tasks`: each entry with `made`, by component ID, in the order of the IDs. When the text differs from the text that it last read or wrote, it writes the file with a temporary file in `.wishem/` and a rename. It makes `.wishem/` when it does not exist. One write runs at a time; a change during a write gives one more write with the newest facts. A failed write gives `wishem: .wishem/tasks.json cannot be written: <message>`, and the next change writes again.
- **Close.** `close()` removes the listener and resolves after the write in flight and the one write that waits.
- **Tests.** `onWrite(text)` is called after each write.

The file:

```json
{
  "version": 1,
  "facts": {
    "c_5b1e2f40-7a3d-4c11-9e8b-2d6f0a9c3b71": {
      "fields": ["fld_0c9e3a77-41b2-4e5d-8f60-1a2b3c4d5e6f", "fld_7d1f2e3a-9b8c-4d6e-a5f4-3c2b1a0e9d8f"],
      "hash": "fnv1a64-9c3e5a0b7f2d4e16"
    }
  }
}
```

`start.ts` calls `attachTaskStorage(hub, { folder: model, onLine: log })` in `onStart`, before `attachScriptHost`, when a script host runs. So `tasks/restore` is an input before `update/start`, and no entry is `working` at the start. The close of the workbench closes the storage before the hub stops. The product model folder and a product construct get no task storage: in a product construct the part `tasks` starts empty (Agreed).

### D8. The stage

`createStageInput` accepts `update/send` and `tasks/stop`, and passes both to `play` with `constructs/send`. Each other input is refused with `not-permitted`. The message of a refusal is `The stage takes only custom events and the stop of a task. Ask the agent to use a custom event for this input.` The link of the stage keeps no input subsystem.

### D9. The component TaskStatus

`TaskStatus` (`workbench-app/src/components/TaskStatus.tsx`) shows one `TaskView`. A view of the workbench imports it from the source folder of the page. See the section UI.

## Interfaces

`@thrashplay/wishem-core` (root entry, no Node.js API):

```ts
export const TASKS_ID = 'tasks'
export const TASKS_STOP = 'tasks/stop'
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
export { TASKS_ID, TASKS_STOP } from '@thrashplay/wishem-core'
export const TASKS_RESTORE = 'tasks/restore'
export const TASK_STORAGE_ID = 'task-storage'
export interface TaskMade {
  readonly fields: readonly string[]
  readonly hash: string
}
export interface TaskRestorePayload {
  facts: Record<Id, TaskMade>
}
export const propsHash: (fields: readonly string[], values: readonly (FieldValue | undefined)[]) => string
// TaskEntry gets:   readonly made: TaskMade | null; readonly outOfDate: boolean
//                   readonly event: ScriptEvent | CustomEvent | null   (as #1264)
// UpdatePart.taskResult gets: made: TaskMade | null
// createTasks(options: { inputs: readonly string[]; store?: string })   store default 'store'; inputs gain tasks/restore
```

`@thrashplay/wishem-construct-manager` (entry `node`):

```ts
export interface TaskStorageOptions {
  folder: string // the model folder of the workbench
  onLine?: (line: string) => void
  onWrite?: (text: string) => void // for tests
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
export type { TaskView } from '@thrashplay/wishem-core'
export { IDLE_TASK } from '@thrashplay/wishem-core'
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
```

`@thrashplay/wishem-workbench-app` (source folder of the page):

```ts
export interface TaskStatusProps {
  task: TaskView
  /** With no value, no Stop button. */
  onStop?: () => Promise<InputOutcome>
}
export const TaskStatus: (props: TaskStatusProps) => JSX.Element
```

## Data Model

New: `TaskView`, `TaskMade`, `TaskFact` (a record of `.wishem/tasks.json`). Modified: `TaskEntry` (`made`, `outOfDate`, `event` can be `null`), `UpdatePart.taskResult` (`made`).

```mermaid
classDiagram
  class TaskEntry { status; event; error; progress; made; outOfDate; cycle }
  class TaskMade { fields: string[]; hash }
  class TaskView { status; event; error; progress; outOfDate; cycle }
  class Component { id; fields }
  TaskEntry "1" o-- "0..1" TaskMade : made of the last successful result
  TaskEntry ..> Component : by component ID
  TaskView ..> TaskEntry : taskView reads
```

The store `.wishem/tasks.json` of the workbench model folder:

```mermaid
erDiagram
  Component ||--o| TaskFact : "has the result facts of"
  TaskFact {
    string component PK "Component.id"
    string_list fields
    string hash
  }
```

The status does not change its lifecycle (#949 and #1264). `outOfDate` is a flag beside the status:

```mermaid
stateDiagram-v2
  [*] --> current: successful result (made set)
  current --> outOfDate: a prop of made.fields changes
  outOfDate --> current: the prop gets the old value again
  outOfDate --> current: next successful result
  outOfDate --> outOfDate: failed, stopped, or interrupted run
```

## Sequence

```mermaid
sequenceDiagram
  participant V as View (page)
  participant H as Hub (workbench process)
  participant U as Update proxy
  participant T as tasks subsystem
  participant S as Task storage
  participant F as .wishem/tasks.json
  Note over S,F: onStart, before attachScriptHost
  S->>F: read
  S->>H: tasks/restore { facts }
  H->>T: apply: entries idle with made, outOfDate
  V->>H: update/send generate (input 41)
  H-->>V: tasks.C working; wishem.task.status working
  V->>H: tasks/stop { component C } (wishem.stopTask)
  H->>T: entry failed, The task was stopped.
  Note over V,H: later run: tasks/result (input 47)
  H->>U: apply result; taskResult.made
  H->>T: entry idle, made, outOfDate false
  H-->>S: applied 47
  S->>F: write (temp + rename)
  V->>H: store/set-field prompt (input 48)
  H->>T: outOfDate true
  alt the file is not valid
    S-->>S: line; no restore
  end
```

## Examples

The record of a restart: the first input is the restore, before `update/start`.

```json
{ "seq": 1, "source": "task-storage", "type": "tasks/restore", "payload": { "facts": { "c_5b1e…": { "fields": ["fld_0c9e…", "fld_7d1f…"], "hash": "fnv1a64-9c3e5a0b7f2d4e16" } } } }
{ "seq": 2, "source": "scripts", "type": "update/start", "payload": null }
```

`wishem.task` of the view of `Generator` after a change of `prompt`:

```json
{ "status": "idle", "event": "generate", "error": null, "progress": null, "outOfDate": true, "cycle": null }
```

A stop of a component that does not work: `wishem.stopTask()` gives `{ "ok": false, "reason": "invalid", "problems": [...] }` with the message of the refusal of #949. `TaskStatus` shows `The task is not stopped.` and the text of `outcomeText`.

The terminal of a file that is not valid: `wishem: .wishem/tasks.json is not valid, so it is ignored`.

## UI

**Option.** Decided by the planner (the brief: no question to the owner) and accepted by the lead (ruling O3): one line of badges, with the text of the status beside it, and `Stop` at the end. It reuses `Badge`, `Spinner`, and `Button`. The two options that were not taken are in `design-record.md`.

**Look.**

```text
Idle            [IDLE]
Working         [◌ WORKING]  generate · Asking the service          [ Stop ]
Stopping        [◌ WORKING]  generate · Asking the service          [ ◌ Stop ]  (loading)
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

A view of a task (the style guide sample and the fixture view of `Generator`):

```text
┌ Generator ─────────────────────────────────────────┐
│ Prompt   a red ring                                │
│ [thumbnail 64×64]                                  │
│ [ Generate ]                                       │
│ [◌ WORKING]  generate · Asking the service [ Stop ] │
└────────────────────────────────────────────────────┘
```

**Roles.** Idle: `neutral` badge. Working: `info` badge with the `Spinner` (it stops for `prefers-reduced-motion`, as on `main`). Failed: `danger` badge. Interrupted: `warning` badge. Out of date: `warning` badge. `Stop`: the `neutral` variant of `Button`, with `loading` while the stop is sent. The text of the event is `text-fg-muted`; the error is `text-fg`. No new token and no raw colour.

**States of the component.** Idle; working with no progress; working with progress; stopping (loading); stop refused (the outcome text below); failed; stopped; interrupted; out of date with idle; out of date with failed; no `onStop` (no button); narrow. Each in light mode and in dark mode. A `TaskStatus` has no empty state: idle is the state with no entry. A disabled state does not exist: with no `onStop` it shows no button.

**ARIA.** The badges and the error are in one element with `role="status"` (a polite live region), so a screen reader says a new status and a new error. The progress text is outside the live region, so a progress each second is not said. `Stop` is outside the live region and has the accessible name `Stop the task generate` (`Stop the task` when `event` is `null`). The spinner is `aria-hidden`.

**Keyboard and focus.** `Stop` is in the tab order and works with Enter and Space (the `Button` of the catalog). When the status stops being `working` while `Stop` has the focus, the focus moves to the root element of `TaskStatus` (`tabIndex={-1}`), so the focus is not lost to the body.

**Narrow viewport.** The line wraps. The badges stay together, the text wraps with `break-words`, and `Stop` goes to the next line and stays in view. No part needs a horizontal scroll at 320 pixels.

**Style guide.** A new group `tasks` in the components section (test id `components-tasks-<theme>`), with the specimens "Task status, idle", "Task status, working", "Task status, working with progress", "Task status, stopping", "Task status, stop refused", "Task status, failed", "Task status, stopped", "Task status, interrupted", "Task status, out of date", "Task status, out of date and failed", "Task status, no stop", "Task view, working", "Task view, failed", "Task view, out of date", and "Task view, narrow". The task views use `stubViewTools` with a `TaskView` and an image of a `data:` URL. The screenshots `components-tasks-{light,dark}.png` are new baselines.

## Failure Modes

| Failure                                                        | Behavior                                                                 | Recovery                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------- |
| `.wishem/tasks.json` does not exist                            | no restore; each entry starts with no `made`                             | the next result writes the file |
| The file is not JSON or not valid                              | one line; no restore; the next change writes a valid file                | none needed                     |
| A fact names a component that is gone                          | the fact is ignored; the next write leaves it out                        | none needed                     |
| A write fails (disk full, no permission)                       | one line; the part keeps its state; the next change writes again         | correct the folder              |
| The process stops during a write                               | the temporary file stays; the old file is whole (rename)                 | the next write replaces it      |
| Two changes during one write                                   | one more write with the newest facts                                     | none needed                     |
| A rewind to before a result                                    | `made` of the restored state; the storage writes the facts of that state | none needed                     |
| `tasks/restore` from a client of the link                      | refused: the source is not `task-storage`                                | none needed                     |
| `stopTask()` for a component that does not work, or a late one | refused by #949 (`invalid`); the view shows the outcome text             | none needed                     |
| `stopTask()` with no input port (PixiJS page, React test)      | `not-permitted`                                                          | none needed                     |
| The link ends during `stopTask()`                              | `unknown`; the renderer does not send the input again                    | press `Stop` again              |
| A hash collision of `propsHash`                                | a change is not shown as out of date (one in 2^64 changes)               | run the task again              |

The restore is not idempotent as an input, but the storage sends it one time for each start. A write of the file is idempotent.

## Security

- The task storage reads and writes only `.wishem/tasks.json` and its temporary file in `.wishem/` of the workbench model folder. The file holds component IDs, field IDs, and hashes, and no value of a field and no secret.
- The link cannot change `made`: `tasks/restore` is refused from each source other than `task-storage`.
- `stopTask()` sends only `tasks/stop` for the component of the view. The stage passes only `update/send` and `tasks/stop` to `play`.

## Migration Plan

No data migration. A workbench with no `.wishem/tasks.json` starts as before. A record of #949 replays: its results have no `made`, so the entries keep `made: null`.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                                       |
| -------------------------------------- | -------------------- | ----- | ----------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`              | private              | minor | `taskView`, `TaskView`, `IDLE_TASK`, `TASKS_ID`, `TASKS_STOP`                             |
| `@thrashplay/wishem-update`            | private              | minor | `made`, `outOfDate`, `propsHash`, `tasks/restore`                                         |
| `@thrashplay/wishem-construct-manager` | private              | minor | `attachTaskStorage`; the proxy passes `made`                                              |
| `@thrashplay/wishem-renderer-react`    | private              | minor | `task`, `stopTask`, `taskOf`, the stub, the part `tasks`                                  |
| `@thrashplay/wishem-renderer-pixi`     | private              | minor | the same members, the optional input port                                                 |
| `@thrashplay/wishem-workbench-app`     | private              | minor | `TaskStatus`, the style guide, the stage input, the task storage in `start.ts`, `--tasks` |
| `@thrashplay/wishem-agent`             | private              | patch | the topics `view-api` and `renderers`                                                     |
| `@thrashplay/wishem-docs-check`        | private              | patch | the architecture document                                                                 |

No published package changes. `pixi-page`, `three-renderers`, and `product-build` depend on a changed renderer and do not change; the final review runs their checks.

## The test guide

The expected results are the results after the change; the behavior is not on `main`. The fixture is `workbench-app/tests/fixtures/tasks/` of #949. Task 5 changes its React views: the view of `Generator` shows `TaskStatus` with `wishem.task` and `onStop={wishem.stopTask}`, and calls `progress('Asking the service')` before the request; the view of `Shot` shows `wishem.task.status`, `error`, and `outOfDate` as text, and has a button `Stop` that calls `wishem.stopTask()`. `<C>` is the component of `Generator`, and `<S>` the component of `Shot`.

1. Run `WISHEM_FAKE_IMAGE_KEY=test-key node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log /tmp/fake.log`. It prints `fake-image-service: listening at http://127.0.0.1:<port>`. Run `node -e "const s=require('net').createServer(()=>{}).listen(0,'127.0.0.1',()=>console.log(s.address().port))"`. It prints the port of a service that never answers.
2. Copy the fixture to `/tmp/t951/`. Run `node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/t951/workbench/model --scripts /tmp/t951/workbench/scripts --views /tmp/t951/workbench/views --product /tmp/t951/product/model --product-scripts /tmp/t951/product/scripts --product-views /tmp/t951/product/views`. Open the page. The view of `Generator` shows the badge `IDLE` and no `Stop`.
3. Set `service` of `Generator` to the port of the service that never answers. Click `Generate`. The view shows `WORKING` with the spinner, `generate · Asking the service`, and `Stop`. Press Tab to `Stop` and press Enter. The view shows `FAILED` and `The task was stopped.`, and the focus is on the status. The image keeps its hash.
4. Set `service` to the URL of step 1. Click `Generate`. The view shows `WORKING`, then `IDLE` and the PNG. `/tmp/t951/workbench/model/.wishem/tasks.json` holds one fact for `<C>`.
5. Change `prompt` of `Generator` in the inspector. The view shows `IDLE` and `OUT OF DATE`. Change `prompt` back to its old value. `OUT OF DATE` goes. Change it again. `OUT OF DATE` shows.
6. Stop the workbench with Ctrl+C, and run the command of step 2 again. The terminal shows no line about `tasks.json`. The view shows `IDLE` and `OUT OF DATE`.
7. Set `service` to the URL of step 1 with the path `/missing`. Click `Generate`. The view shows `FAILED`, `The service answered 404.`, and `OUT OF DATE`. The run bar does not show `Paused`.
8. Write `{` into `.wishem/tasks.json`, and run step 6 again. The terminal shows `wishem: .wishem/tasks.json is not valid, so it is ignored`, and the view shows `IDLE` with no `OUT OF DATE`. After the next successful `Generate`, the file is valid JSON again.
9. Press `Run` in the stage. Set `service` of `Shot` to the port of the service that never answers, and click its `Generate` in the stage. The stage shows `working`. Click its `Stop`. The stage shows `failed` and `The task was stopped.`, and no refusal message shows below the stage.
10. Set `service` of `Shot` to the URL of step 1, and click `Generate`. Step back in the stage to the `bytes/add` input of this task (after its mark, before its result). The stage shows `interrupted` and `The task was interrupted.`, and `/tmp/fake.log` has no new line.

Automated tests:

- `workbench-app/tests/tasks.guide.spec.ts` (Playwright) does steps 2 to 10 with the e2e mode `--tasks` (port 4208). The server starts the in-process fake service (key `test-key`) and copies the fixture to new folders `.e2e-tasks-{model,scripts,views,product,product-scripts,product-views}-<id>/`, which it removes when it stops. Routes: `/__tasks-service` (the URL), `/__tasks-hold`, `/__tasks-release`, `/__tasks-requests` (the log length), and `/__tasks-restart` (it closes the workbench and starts it again with the same folders and ports, and answers after the start). Steps 3 and 9 hold the service with `/__tasks-hold` in place of the port that never answers, and call `/__tasks-release` at the end. Step 6 calls `/__tasks-restart` and reloads the page. The restored `OUT OF DATE` differs from the state before the restore (no entry). Limits: the start of the server 60 s (expected 15 s), the page 15 s (expected 3 s), each status wait 10 s (expected 2 s, 12 waits), the restart 45 s (expected 10 s), the start of `play` 20 s (expected 5 s), and the step back 10 s (expected 1 s). The sum is 270 s; the test timeout is 300 s.
- `workbench-app/src/start.tasks-status.guide.test.ts` (real processes, through the link) does steps 4 to 8 at the data level: the part `tasks`, the file, the record of the restart, and the line of the file that is not valid. It sends SIGTERM to the process group of the workbench and starts it again. Limits: each start 30 s (expected 8 s, 3 starts), each task wait 10 s (expected 2 s, 3 waits), each file wait 10 s (expected 1 s, 2 waits). The sum is 140 s; the test timeout is 180 s. It runs on Node.js 24 and 26.
- The tests of `update`, `construct-manager`, `renderer-react`, and `renderer-pixi` cover each scenario of the specs, also the rewind and the replay.

## Other work and open bugs

- #949 (`949-task-runner`, apply): this change merges after it. Shared files: `update/src/tasks.ts`, `task-result.ts`, `names.ts`, `index.ts`, `construct-manager/src/script-host/proxy.ts` and `protocol.ts`, `workbench-app/scripts/start.ts`, `tests/fixtures/tasks/`, `src/start.tasks.guide.test.ts`, the update README.
- #1264 (`1264-task-chains`, plan final): shared `TaskEntry` (`event` can be `null`, `path`, `pending`, `cycle`) and `update/src/tasks.ts`. Either order: the second keeps one copy of the `event` change and adds the fields of the other to the restored entry of D6.
- #950 (planned now): shared `workbench-app/scripts/start.ts` (`onStart`), the panels of `workbench-app`, `docs/designer-guide.md`, `scripts/e2e-server.ts`, `playwright.config.ts`, `docs/flow/ports.md` (#950 uses port 4206), and the style guide screenshots. The second to merge rebases and takes the screenshots again.
- #952 (no plan): shared `agent/guide/view-api.md` and `renderers.md`. #952 writes the topic `tasks`; it links to the members that this change documents.
- #973 (`973-image-list-field`, plan): it also modifies the requirement "The entity diagram of the model folder" of `wishem/architecture/diagrams`. The second to archive keeps both sets of scenarios. Shared: `scripts/e2e-server.ts` (port 4205), `playwright.config.ts`, `.gitignore`, `docs/flow/ports.md`, `docs/designer-guide.md`, the architecture README and `render.mjs`.
- #971 (`971-agent-package-tools`, finish): shared `scripts/e2e-server.ts` (port 4204), `docs/flow/ports.md`, `render.mjs`, the README of `workbench-app`.
- #1268: steps 2 to 5 and 9 of #948 use the members of this change. #1273: the Godot part (D4).
- Open bugs: #1063 and #1039 (an e2e server left on its port after a cut or a timeout) apply to the server `--tasks`: the implementer stops it by its process group and reports each case. #1222 (the Vite cache in full runs of `workbench-app`) applies to the new Playwright test; the change does not fix it. #941 (the state of the update subsystem after a failure of the script process during a replay or a reload): `made` comes in the part `update` of the proxy, so it follows the same rules; the change does not fix #941. #1188 (a SIGTERM test of the workbench scripts): the restart test sends SIGTERM to the process group and waits for the exit with its own limit; it does not depend on the exit code.
