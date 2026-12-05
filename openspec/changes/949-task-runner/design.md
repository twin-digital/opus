# Design

## Context

See proposal.md for the reason. The brief of the milestone is issue #948. Its items marked **Agreed** bind this design.

The current state that shapes the design:

- The update subsystem (`update/src/update.ts`) runs each handler synchronously inside `apply`. It puts the writes of one input in `writes` of the part `update`. The wrapped store (`createWritesStore`) applies them. `update/send` runs one custom handler for one component.
- In the workbench construct, the update subsystem is a proxy (`construct-manager/src/script-host/proxy.ts`). Each input is one synchronous call to the workbench script process (limit 5 seconds). The script process holds the script library and runs the handlers. It runs with the permission model, writes no file, and on Node.js 25 or later has no network.
- A product construct (`startProductConstruct`) runs the hub and the scripts in one process. In the workbench, that is the product construct process (`product-construct-process.ts`), which reads bytes from the workbench process over IPC. In a product build, it is `construct.mjs`, which reads the build folder.
- The hub emits `applied` for each accepted input, also for `hub/rewind`. A rewind applies the inputs of the record again and emits no event for them. A new hub with a `record` emits no event.
- `Construct.bytes.<store>.put` of `host-nodejs` writes the hidden store and sends the `add` input of the byte index. The store refuses a `bytes` value whose hash the byte index lacks.
- A script imports only types of `@thrashplay/wishem-scripts`. The product build refuses each import of a product script that is not a file of the product.

## Goals / Non-Goals

**Goals:** each item of #949, and the **Agreed** items of #948 that the task runner needs: a task in each construct, the context, `bytes.put` before the result, no direct write to the hub.

**Non-Goals:** secrets (#950); "out of date", `wishem.task`, `wishem.stopTask()`, and `taskOf` (#951); the guide topic and the agent tools (#952); `changed` from a task result, the path of a task result, and the refusal of a cycle (see Open Questions).

## Decisions

### D1. `task()` returns a marked wrapper

`task(handler, options)` returns a new function that calls `handler`. The wrapper has the property `Symbol.for('wishem.task')` with the frozen options `{ timeLimit }`. The registry symbol makes the mark of a bundled copy equal to the mark of the copy of the loader. `isTask(value)` and `taskOptions(value)` read it. `checkScripts` keeps the wrapper as the handler, so `LoadedScript` does not change. `taskNames(script)` gives the names of the task handlers. `taskWarnings(scripts)` gives one line for each script with a task on `time/advance`. The script host, the product construct process, and `construct.mjs` print these lines after each load.

Alternative: a key in the sidecar that lists the task handlers. Rejected: the owner decided on `task()`, and the mark must stay with the code.

### D2. A value import of `@thrashplay/wishem-scripts` resolves to the copy of the process

The loader (`loadScriptSet` of the entry `node`) registers one more resolve hook next to `registerVersionHook`. For a parent URL in a scripts folder, the exact specifier `@thrashplay/wishem-scripts` resolves to the root entry of the package of the loader (`import.meta.resolve`). The permission model already allows a read of that folder (the dependency closure of `construct-manager`). In the product build, `productImportsPlugin` resolves that exact specifier from a product script to the root entry of the builder. A product package that imports it is still refused.

### D3. The mark, the part `tasks`, and the order of the hub

The update subsystem does not call a task handler. For each event of a task handler, it puts a `TaskMark` in the new field `marks` of the part `update`, with `seq` of the input. The new model subsystem `tasks` (`createTasks({ inputs })` of `update`) comes after the update subsystem and the wrapped stores. For an input whose `marks` hold marks with `seq` equal to the sequence number of the input, it sets each entry to `working`. A mark with a different `seq` is stale and is ignored, so a part that keeps old `marks` (for example the answer of a proxy that went down) gives no new task.

The update subsystem reads the part `tasks` of the previous state through `context.read()` (the part is later in the order), so it can refuse a second `update/send` and skip a mark of a working component. In the workbench, `HostState` gets the part `tasks`.

The order of the hub: `[time, bytes?, update, store, product?, ..., tasks]`. In the workbench, `start.ts` adds `createTasks({ inputs: scriptHost.update.inputs })` to `subsystems`. `createProductHub` adds it after the wrapped store.

### D4. The inputs of a task

| Input                                                | Sender               | Applied by                        | Effect                                           |
| ---------------------------------------------------- | -------------------- | --------------------------------- | ------------------------------------------------ |
| `tasks/result` `{ component, seq, result?, error? }` | runner               | `update`, wrapped stores, `tasks` | writes of `result`; entry `idle` or `failed`     |
| `tasks/progress` `{ component, seq, message }`       | runner               | `tasks`                           | `progress` of the working entry                  |
| `tasks/stop` `{ component }`                         | each input subsystem | `tasks`                           | entry `failed`, `The task was stopped.`          |
| `tasks/interrupt` `{ component, seq }`               | runner               | `tasks`                           | entry `interrupted`, `The task was interrupted.` |

`tasks/result` is an update input type (`updateInputTypes`), so the proxy, the wrapped stores, and the wrapped store of the product declare it. The update subsystem refuses a result whose entry is not `working` with that `seq`. It then converts `result` to writes with the code of the result of a pure handler, refactored out of `runHandlers` into one function (the prop map, `isFieldValue`, `isEqual`, `throughWrites`, and `apply` of each store). An error of that conversion or of a store is caught: the input applies with no write, and `taskResult` of the part `update` holds `{ seq, component, error }`. The `tasks` subsystem reads `taskResult` with the same `seq` to set `failed` or `idle`. The mode `invalidReference: 'refuse'` does not apply to a task result: a write through a reference that is not valid fails the task. A task result runs no handler and sends no `changed`.

While a fault is held, the update subsystem accepts `tasks/result` with no write and the error `A fault of the script <name> holds the construct.`

### D5. One task for each component

`update/send` for a working task handler is refused (`The task of the component <ID> is working.`). Each other event of a working task handler gives no mark and is not refused, because a refusal would block an edit of the designer or a tick.

### D6. The task runner

`attachTaskRunner(hub, options)` of `update` (no Node.js API) attaches the input subsystem `task-runner` and the output subsystem `task-runner-reader`. It subscribes to the hub events:

- `applied` of an input that is not `hub/rewind`: each entry with the status `working` and `seq` equal to the input is new. The runner starts it with an `AbortController`, a timer of `timeLimit` seconds, and the progress throttle.
- `applied` of `hub/rewind`: the runner aborts each running task whose entry is not `working` with its `seq`, and forgets it. It sends `tasks/interrupt` for each `working` entry that it does not run.
- At the attach: `tasks/interrupt` for each `working` entry.

The executor (`TaskExecutor`) runs the code. It gets the mark, the joined state of that applied input, the signal, and `progress`. It resolves `{ result }` or `{ error }`. The runner sends `tasks/result`. On the timer, the runner aborts the signal and sends the result with `The task did not end in <n> seconds.`, and drops the later outcome of the executor. When the entry stops being `working` with its `seq` (a stop or an interrupt), the runner aborts the signal and sends nothing. The runner prints `the task <event> of <component> started`, `... ended`, and `... failed: <error>` with `onLine`.

`runTask(script, request, services)` of `update` runs one task handler in the process of the code: it makes the context from the state (the lookups of `createLookups` and `createRef`, with no `random` and no `bytes(hash)` lookup), calls the handler in `inScript`, and checks that the result is `undefined` or an object that survives a JSON copy. A thrown value gives `{ error: errorText(error) }`. A result that is not JSON data gives `{ error: 'The task gives a value that is not JSON data.' }`.

Alternatives: the runner as a model subsystem (rejected: an I/O subsystem holds no state, and a model subsystem cannot wait); the update subsystem runs the task and later writes (rejected by the owner: the result must be one recorded input).

### D7. Question 1: the time limit

The default is 120 seconds. `task(handler, { timeLimit })` sets an integer from 1 to 3600 seconds. The mark holds the limit, so a change of the code changes only later tasks. Reason: an image service answers in seconds to a minute; a script that calls a slow service can set more.

### D8. Question 3: the progress

Each message that the runner sends is the input `tasks/progress`, in the record, so a replay gives the same status. The runner sends the first message at once, and then at most one in each 1000 milliseconds for each task. In the wait, a new message replaces the waiting one. A message equal to the current `progress` is not sent. A message is `String(message)` cut to 200 characters. The runner sends no waiting message after the end of the task.

### D9. The bytes of a task

`bytes.put(data, mediaType)` rejects data that is not a `Uint8Array` or is larger than 32 MiB (`The bytes are larger than 32 MiB.`). It resolves the hash only after the byte index of the construct holds the entry, so the result can refer to it.

- Workbench: the script process sends `task-bytes-put` to the workbench process. The runner calls `put` of each store of the construct (`construct.bytes.store`, and with a product `construct.bytes.product`), which writes the hidden store and sends the `add` input. A task of the workbench can then write the hash into its own store and through a reference into the product.
- Product construct of the workbench: the product construct process sends `{ t: 'bytes-put', request, base64 }` to the launcher. The launcher writes the bytes to the hidden store of the product model folder with `createByteStore(...).write` and sends no input to the workbench construct. Then the runner sends the `bytes/add` input of its own byte index from the port `task-runner` (`describeBytes` gives the entry). The page reads them through `/constructs/<id>/bytes/<hash>` from that hidden store.
- Product build: `construct.mjs` keeps the bytes in a `Map` for the life of the process, and `readBytes` reads the map first. It writes no file.

`bytes.get(hash)` reads the same places in the same order.

### D10. The workbench script process runs workbench tasks

A task of the workbench runs in the workbench script process, under the permission model. The runner in the workbench process uses an executor that posts `task-run` (the mark and the `HostState` of the applied input) on the bridge, not a synchronous call. The script process runs `runTask` with the set of the version of the mark from its library, and relays `bytes`, `progress`, and the outcome as messages. `task-stop` aborts the signal in the script process. The event loop of the script process is free between two calls, so a call of a tick still answers while a task waits for the network. When the script host goes down, the executor rejects each open task with the failure text of the proxy.

`scriptProcessOptions` gets the option `net`. The script host passes `net: true`, so on Node.js 25 or later the process has `--allow-net`. A check process keeps no network.

## Interfaces

`@thrashplay/wishem-scripts` (root entry, no Node.js API):

```ts
export const TASK_MARK: unique symbol // Symbol.for('wishem.task')
export interface TaskOptions {
  readonly timeLimit?: number
} // seconds, 1..3600, default 120
type TaskSignal = typeof globalThis extends { AbortSignal: { prototype: infer S } } ? S : { readonly aborted: boolean }
export interface TaskBytes {
  put(data: Uint8Array, mediaType: string): Promise<string>
  get(hash: string): Promise<Uint8Array | undefined>
}
export interface TaskContext<
  E extends ScriptEvent | CustomEvent = ScriptEvent,
  R extends object = ScriptRefs,
> extends Omit<Lookups, 'bytes'> {
  readonly event: E
  readonly self: ScriptSelf
  ref<K extends keyof R & string>(name: K): Readonly<R[K]> | undefined
  readonly bytes: TaskBytes
  readonly signal: TaskSignal
  progress(message: string): void
}
export type TaskHandler<P, E extends ScriptEvent | CustomEvent = ScriptEvent, R extends object = ScriptRefs> = (
  props: Readonly<P>,
  context: TaskContext<E, R>,
) => Promise<HandlerResult<P, R> | undefined | void>
export type Task<P, E extends ScriptEvent | CustomEvent = ScriptEvent, R extends object = ScriptRefs> = TaskHandler<
  P,
  E,
  R
> & { readonly [TASK_MARK]: Required<TaskOptions> }
export const task: <P, E extends ScriptEvent | CustomEvent, R extends object>(
  handler: TaskHandler<P, E, R>,
  options?: TaskOptions,
) => Task<P, E, R>
export const isTask: (value: unknown) => boolean
export const taskOptions: (value: unknown) => Required<TaskOptions> | undefined
export const taskNames: (script: LoadedScript) => readonly string[]
export const taskWarnings: (scripts: readonly LoadedScript[]) => readonly string[]
// Script<P, Custom, R>: each key accepts Handler<P, E, R> | Task<P, E, R>.
```

`@thrashplay/wishem-update` (no Node.js API):

```ts
export const TASKS_ID = 'tasks'
export const TASKS_RESULT = 'tasks/result',
  TASKS_PROGRESS = 'tasks/progress'
export const TASKS_STOP = 'tasks/stop',
  TASKS_INTERRUPT = 'tasks/interrupt'
export interface TaskMark {
  readonly component: Id
  readonly entity: Id
  readonly script: string
  readonly event: ScriptEvent | CustomEvent
  readonly props: Readonly<Record<string, PropValue>>
  readonly version: number
  readonly timeLimit: number
  readonly seq: number
}
// UpdatePart gets: readonly marks: readonly TaskMark[]  (initial [])
//                  readonly taskResult: { seq: number; component: Id; error: string | null } | null (initial null)
export type TaskStatus = 'working' | 'idle' | 'failed' | 'interrupted'
export interface TaskEntry extends Omit<TaskMark, 'component'> {
  readonly status: TaskStatus
  readonly error: string | null
  readonly progress: string | null
}
export type TasksPart = Readonly<Record<Id, TaskEntry>>
export const createTasks: (options: { inputs: readonly string[] }) => ModelSubsystem<TasksPart>
export interface TaskResultPayload {
  component: Id
  seq: number
  result?: Record<string, unknown>
  error?: string
}
export interface TaskProgressPayload {
  component: Id
  seq: number
  message: string
}
export interface TaskStopPayload {
  component: Id
}
export interface TaskInterruptPayload {
  component: Id
  seq: number
}

export type TaskOutcome = { result: Record<string, unknown> | undefined } | { error: string }
export interface TaskRequest {
  component: Id
  mark: TaskEntry
  state: JoinedState
}
export type TaskExecutor = (
  request: TaskRequest,
  signal: AbortSignal,
  progress: (m: string) => void,
) => Promise<TaskOutcome>
export interface TaskRunnerOptions {
  execute: TaskExecutor
  onLine?: (line: string) => void
  progressMs?: number // default 1000, for tests
  setTimer?: (ms: number, f: () => void) => () => void // default setTimeout, for tests
}
export const attachTaskRunner: (hub: Pick<Hub, 'attach'>, options: TaskRunnerOptions) => { close(): void }
export interface TaskServices {
  bytes: TaskBytes
}
export const runTask: (
  script: LoadedScript,
  request: TaskRequest,
  options: { byteIndex?: string; targets?: readonly string[]; inScript?: <T>(s: LoadedScript, body: () => T) => T },
  signal: AbortSignal,
  progress: (m: string) => void,
  services: TaskServices,
) => Promise<TaskOutcome>
```

`@thrashplay/wishem-construct-manager`:

```ts
// protocol.ts: HostRequest gets
//  { type: 'task-run'; task: number; component: Id; mark: TaskEntry; state: HostState }
//  { type: 'task-stop'; task: number }
//  { type: 'task-bytes-answer'; request: number; hash?: string; base64?: string; error?: string }
// HostReply gets
//  { type: 'task-progress'; task: number; message: string }
//  { type: 'task-bytes-put'; task: number; request: number; base64: string; mediaType: string }
//  { type: 'task-bytes-get'; task: number; request: number; hash: string }
//  { type: 'task-done'; task: number; outcome: TaskOutcome }
// HostState gets: tasks?: TasksPart
export interface ScriptProcessOptionsContext {
  /* ... */ net?: boolean
} // ScriptProcessContext
export interface AttachScriptHostOptions {
  /* ... */ taskBytes?: () => TaskBytes | undefined
}
export interface ProductConstructOptions {
  /* ... */ putBytes?: (hash: string, data: Uint8Array) => Promise<void>
}
export interface ChildProcessLauncherOptions {
  /* ... */ writeBytes?: (data: Uint8Array) => Promise<string>
}
```

## Data Model

New: `TaskMark`, `TaskEntry`, `TasksPart`. Modified: `UpdatePart` (`marks`, `taskResult`).

```mermaid
classDiagram
  class UpdatePart { writes; marks: TaskMark[]; taskResult; fault }
  class TaskMark { component; script; event; props; version; timeLimit; seq }
  class TasksPart { [component]: TaskEntry }
  class TaskEntry { status; script; event; props; seq; error; progress }
  UpdatePart "1" o-- "*" TaskMark : marks of one input
  TasksPart "1" o-- "*" TaskEntry : by component
  TaskMark ..> TaskEntry : becomes working
```

```mermaid
stateDiagram-v2
  [*] --> working: mark (event of a task handler)
  idle --> working: mark
  failed --> working: mark
  interrupted --> working: mark
  working --> idle: tasks/result with no problem
  working --> failed: tasks/result with error or write problem
  working --> failed: tasks/stop
  working --> interrupted: tasks/interrupt
```

## Sequence

```mermaid
sequenceDiagram
  participant V as View
  participant H as Hub (workbench process)
  participant U as Update proxy
  participant S as Workbench script process
  participant R as Task runner
  participant B as Byte storage
  participant N as Network service
  V->>H: update/send generate (input 41)
  H->>U: apply
  U->>S: call (sync)
  S-->>U: part update with marks [seq 41]
  H-->>R: applied 41, tasks.C working seq 41
  R->>S: task-run (async)
  S->>N: fetch
  N-->>S: PNG
  S->>R: task-bytes-put
  R->>B: put (each store) and bytes/add input
  R-->>S: task-bytes-answer hash
  S->>R: task-done { result: { image: hash } }
  R->>H: tasks/result (input 44)
  H->>U: apply: writes with checks
  alt service error or timeout or stop
    R->>H: tasks/result { error } (stop: tasks/stop from the view)
  end
  alt rewind
    H-->>R: applied hub/rewind
    R->>S: task-stop (entry not working)
    R->>H: tasks/interrupt (working entry with no run)
  end
```

## C4 diagrams

System context after the change. New: "Network service" and its relationship.

```mermaid
flowchart TB
  designer["Designer [Person]"]
  enduser["End user [Person]"]
  subgraph boundary["Wishem [Software system]"]
    wishem["Wishem"]
  end
  gh["GitHub releases [External system]"]
  npm["npm registry [External system]"]
  claude["Claude command [External system]"]
  anthropic["Anthropic [External system]"]
  net["Network service [External system]"]
  designer -->|"Starts, edits, looks at [terminal, editor, web browser]"| wishem
  enduser -->|"Runs a product build and looks at it [terminal, web browser, Godot]"| wishem
  designer -->|"Downloads the workbench archive [npm, HTTPS]"| gh
  designer -->|"Gets the third-party packages [npm, HTTPS]"| npm
  wishem -->|"Gets the packages of a project [pnpm, HTTPS]"| npm
  wishem -->|"Runs the agent of a wish [claude -p, child process]"| claude
  claude -->|"Sends the prompts [HTTPS]"| anthropic
  wishem -->|"Calls the service of a task [HTTP, HTTPS]"| net
```

Container level: the change adds only the external system "Network service" and three relationships. Each other container and relationship stays as in `docs/architecture/README.md`.

```mermaid
flowchart TB
  subgraph boundary["Wishem"]
    wsp["Workbench script process [Node.js]"]
    pcp["Product construct process [Node.js]"]
    cp["Construct process of a build [Node.js]"]
    wp["Workbench process [Node.js]"]
    hbs["Hidden byte stores [files]"]
  end
  net["Network service [External system]"]
  wsp -->|"Calls the service of a task [HTTP, HTTPS]"| net
  pcp -->|"Calls the service of a task [HTTP, HTTPS]"| net
  cp -->|"Calls the service of a task [HTTP, HTTPS]"| net
  wp -->|"Starts, stops, and calls the handlers [child process, IPC]"| wsp
  wp -->|"Starts, stops, and reaches [child process, link and bytes over IPC]"| pcp
  wp -->|"Reads and writes [file system]"| hbs
```

The labels of the existing relationships stay. The bytes of a task travel on the existing IPC relationships.

## Examples

A view sends the custom event. The record of the workbench construct then holds (the storage subsystem sends `bytes/add` for `put`):

```json
{ "seq": 41, "source": "link-3", "type": "update/send", "payload": { "component": "c_5b1e…", "name": "generate" } }
{ "seq": 42, "source": "files", "type": "bytes/add", "payload": { "hash": "sha256-9f2c…", "mediaType": "image/png", "size": 1180, "width": 32, "height": 32 } }
{ "seq": 43, "source": "task-runner", "type": "tasks/result", "payload": { "component": "c_5b1e…", "seq": 41, "result": { "image": "sha256-9f2c…" } } }
```

The part `tasks` after input 43:

```json
{
  "c_5b1e…": {
    "status": "idle",
    "script": "Generator",
    "entity": "e_77a0…",
    "event": { "type": "generate" },
    "props": { "prompt": "a red ring" },
    "version": 1,
    "timeLimit": 120,
    "seq": 41,
    "error": null,
    "progress": null
  }
}
```

An error: the service answers 500, the handler throws `Error('The service answered 500.')`, and the input is `{ "type": "tasks/result", "payload": { "component": "c_5b1e…", "seq": 41, "error": "The service answered 500." } }`. A second `update/send` while the task works gives `{ "ok": false, "reason": "invalid", "problems": [{ "message": "The task of the component c_5b1e… is working." }] }`.

The terminal of the workbench:

```
wishem: the task generate of c_5b1e… started
wishem: the task generate of c_5b1e… ended
wishem: the task generate of c_5b1e… failed: The service answered 500.
```

## Security

- A task has no handle on the hub. Its only output is the returned writes, checked as the writes of a handler.
- The workbench script process gets the network on Node.js 25 or later. It still reads only its code paths, writes no file, starts no process, and reads no variable. A pure handler can also open a connection now. The record still holds only the inputs, so a replay gives the same state.
- The bytes of a task go only to the hidden stores (as for `putImage`) and are limited to 32 MiB for each put.
- The task context has no secret. #950 adds the secrets and the guard.

## Failure Modes

| Failure                                                                | Behavior                                                                         | Recovery                         |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------- |
| The service times out or answers an error                              | the handler throws; result with the error; entry `failed`; no pause              | send the event again             |
| The handler never settles                                              | the time limit aborts the signal and sends the error result                      | the next event starts a new task |
| A duplicate or late result (after a stop, a rewind, or the time limit) | refused, because the entry is not `working` with that `seq`                      | none needed                      |
| A write problem of the result (hash with no entry, wrong prop)         | input accepted with no write, entry `failed` with the problem                    | correct the script               |
| A put fails (store refuses, size, IPC error)                           | `bytes.put` rejects; the handler can catch it, else the task fails               | send the event again             |
| The workbench script process ends                                      | the executor rejects; result with the failure text; later tasks fail             | restart the workbench            |
| A task blocks the event loop                                           | a tick call can pass its limit, and the script host goes down (as for a handler) | restart the workbench            |
| A rewind or a replay                                                   | no task runs again; a working entry with no run becomes `interrupted`            | send the event again             |

A task is not idempotent: each mark calls the service one time. The `seq` of the mark prevents a second result for one mark. A put is idempotent (content hash).

## Migration Plan

No data migration. The part `tasks` is new and starts empty. A record made before the change has no `tasks` input. A script with no task works as before.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                        |
| -------------------------------------- | -------------------- | ----- | -------------------------------------------------------------------------- |
| `@thrashplay/wishem-scripts`           | private              | minor | `task()`, the task types, `taskNames`, `taskWarnings`, the resolve hook    |
| `@thrashplay/wishem-update`            | private              | minor | the marks, the part `tasks`, the inputs, `runTask`, `attachTaskRunner`     |
| `@thrashplay/wishem-construct-manager` | private              | minor | the workbench task executor, `net`, the product runner, the bytes over IPC |
| `@thrashplay/wishem-product-build`     | private              | minor | the import of `task`, the bytes in memory of a build                       |
| `@thrashplay/wishem-workbench-app`     | private              | minor | the part `tasks` and the byte services in `start.ts`, the test guide test  |
| `@thrashplay/wishem-docs-check`        | private              | patch | the architecture document                                                  |

No published package changes. Each package that depends on these is private.

## The test guide

The expected results are the results after the change. Each time limit of the automated test is at least 3 times the expected time, each wait has its own limit under the test timeout, and the test kills each process that it starts. The fixture project is `workbench-app/tests/fixtures/tasks/`: a workbench script `Generator` with `generate: task(...)` that posts the body of #956 to the URL in the field `service` with the key `test-key`, throws `The service answered <status>.` for a status that is not 200, and puts the PNG, and the product script `Shot` with the same task. A React view of each has a button that calls `wishem.send('generate')`, a button that calls `wishem.submit({ type: 'tasks/stop', payload: { component } })`, and an image of the field `image`.

1. Run `WISHEM_FAKE_IMAGE_KEY=test-key pnpm --filter @thrashplay/wishem-fake-image-service exec wishem-fake-image-service --log /tmp/fake.log`. It prints `fake-image-service: listening at http://127.0.0.1:<port>`.
2. Run `node -e "const s=require('net').createServer(()=>{}).listen(0,'127.0.0.1',()=>console.log(s.address().port))"`. It prints the port of a service that never answers.
3. Run `node nodejs/wishem/workbench-app/scripts/start.ts --model <fixture>/workbench/model --scripts <fixture>/workbench/scripts --product <fixture>/product/model --product-scripts <fixture>/product/scripts`. Open the page. Set the field `service` of `Generator` to the URL of step 1.
4. Click the button `generate` of `Generator`. The terminal shows `wishem: the task generate of <C> started` and `... ended`. `/tmp/fake.log` holds one line with the status 200. The view shows the PNG. `.wishem/blobs/<hash>` exists in the workbench model folder.
5. Click `generate` two times fast. The terminal shows one `started` line and one `ended` line, and `/tmp/fake.log` holds one new line. The hub refuses the second click with `The task of the component <C> is working.`
6. Set `service` to the URL of step 2. Click `generate`, and then `stop`. The terminal shows `... failed: The task was stopped.` The field `image` keeps its hash.
7. Set `service` to the URL of step 1 with the path `/missing`. Click `generate`. The terminal shows `... failed: The service answered 404.` The clock of the stage still runs.
8. Start the product construct in the stage, set `service` of `Shot` to the URL of step 1, and click its button. The stage shows the PNG, and `.wishem/blobs/<hash>` exists in the product model folder.
9. Step back in the stage to before the click of step 8, and run the time again. `/tmp/fake.log` has no new line.

An automated test in `workbench-app` (`src/start.tasks.guide.test.ts`) does steps 1 to 9 through the link with real processes and the in-process fake service. It sends the inputs of the buttons and reads the parts `tasks` and `store`. The test of a stop holds the answer of the service at a known point (`hold()` and `nextRequest()` of the service), not with a delay. The test of a rewind uses a history in which the field `image` changes from `H1` to `H2`, so the restored value differs from the current value.

## Other work and open bugs

- #956 (`956-generator-guide`, plan review) adds `@thrashplay/wishem-fake-image-service`. The tests of Tasks 4 to 7 use it. #956 merges before Task 4 starts. Tasks 1 to 3 do not need it.
- #971 (`971-agent-package-tools`, apply) changes `workbench-app/scripts/start.ts` and `docs/architecture/render.mjs`. Task 7 rebases onto it, adds its lines next to those of #971, and runs `render.mjs` again after the rebase.
- #1231 (`1231-player-start`, apply) changes `construct-manager/src/product-construct.ts` and its README. Task 5 changes the same function. Whichever merges second rebases and keeps both options.
- #1253 (`1234-stored-wish-status`) changes the agent write tools. No shared file.
- #1255 (`1233-reply-markdown`) changes the wish box UI. No shared file.
- #1254 (`1238-keep-build-on-failure`) changes `product-build/src/build/build-product.ts`. Task 6 changes `product-sources.ts` and the run files, not that file, but its build tests run the builder. Rebase Task 6 onto it when it merges first.
- #1259 (a product-build test timeout when it builds two times): Task 6 adds one build test. It builds one time and keeps the margin rule. The change does not fix #1259.
- Open bugs on nearby code: #1058 (a list value with `toJSON` or a `Proxy` in a handler result ends the process): `runTask` copies the result with a JSON copy inside `inScript`, so a task result cannot reach that path; the change does not fix #1058 for pure handlers. #941 (the state of the update subsystem after a failure of the script process during a replay or a reload): the change keeps the proxy rules; a stale mark is ignored by its `seq`. #979 (the message for a prop that is not in the prop map): a task result uses the same message as a handler, so #979 applies to both. #1085 (a pause behind a rewind): the runner sends no pause. #1188 (a SIGTERM test of the workbench scripts): the change adds no signal handler. #943 (a label in the container diagram): Task 7 keeps that label.

## Open Questions

- `changed` from a task result, the path of a task result, and the refusal of a write into a cycle (**Agreed** in #948) are in the scope of no sub-issue of #948. This change sends no `changed` from a task result. The lead agent decides which issue gets them. The design does not block them: the payload of `tasks/result` can get `path` later.
