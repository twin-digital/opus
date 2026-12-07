# Design

## Context

See proposal.md for the reason. The brief of the milestone is issue #948. Its items marked **Agreed** bind this design.

The current state that shapes the design:

- The update subsystem (`update/src/update.ts`) runs each handler synchronously inside `apply`. It puts the writes of one input in `writes` of the part `update`. The wrapped store (`createWritesStore`) applies them. `update/send` runs one custom handler for one component.
- In the workbench construct, the update subsystem is a proxy (`construct-manager/src/script-host/proxy.ts`). Each input is one synchronous call to the workbench script process (limit 5 seconds). The script process holds the script library and runs the handlers. It runs with the permission model, serves no link, writes no file, and gets no `--allow-net` (the answer of the owner to #885, 2026-11-30).
- A product construct (`startProductConstruct`) runs the hub and the scripts in one process. In the workbench, that is the product construct process (`product-construct-process.ts`), which reads bytes from the workbench process over IPC. In a product build, it is `construct.mjs`, which `run.mjs` starts. Both serve a link, so both get `--allow-net` on Node.js 25 or later.
- `startProductConstruct` and `attachScriptHost` submit `update/start` through `attachScripts`, and the hub applies it in the submit. A subsystem that attaches after that call does not see the `start` marks as new.
- The hub emits `applied` for each accepted input, also for `hub/rewind`. A rewind applies the inputs of the record again and emits no event for them. A new hub with a `record` emits no event.
- `Construct.bytes.<store>.put` of `host-nodejs` writes the hidden store and sends the `add` input of the byte index. The store refuses a `bytes` value whose hash the byte index lacks. A product build with no asset has no `bytes.json`, so its construct has no byte index, except for a build whose scripts have a task.
- A script imports only types of `@thrashplay/wishem-scripts`. The product build refuses each import of a product script that is not a file of the product.

## Goals / Non-Goals

**Goals:** each item of #949, and the **Agreed** items of #948 that the task runner needs: a task in each construct, a task on `start` that runs at each start, the context, `bytes.put` before the result, and no direct write to the hub.

**Non-Goals:** secrets (#1272); "out of date", `wishem.task`, `wishem.stopTask()`, and `taskOf` (#951); the guide topic, the agent tools, and the warning of the agent check (#952); `changed` from a task result, the path of a task result, the refusal of a cycle, and the end-to-end run of the milestone test guide (#1264).

## Decisions

### D1. `task()` returns a marked wrapper

`task(handler, options)` returns a new function that calls `handler`. The wrapper has the property `Symbol.for('wishem.task')` with the frozen options `{ timeLimit }`. The registry symbol makes the mark of a bundled copy equal to the mark of the copy of the loader. `isTask(value)` and `taskOptions(value)` read it. `checkScripts` keeps the wrapper as the handler, so `LoadedScript` does not change. `taskNames(script)` gives the names of the task handlers. `taskWarnings(scripts)` gives one line for each script with a task on `time/advance`.

"A warning in the validation" (#948) is, in this change, the `scripts:` line that the workbench, the product construct process, and `construct.mjs` print after each load. The warning of the agent check (`checkScript`) is in #952.

### D2. A value import of `@thrashplay/wishem-scripts` resolves to the copy of the process

The loader (`loadScriptSet` of the entry `node`) registers one more resolve hook next to `registerVersionHook`. For a parent URL in a scripts folder, the exact specifier `@thrashplay/wishem-scripts` resolves to the root entry of the package of the loader (`import.meta.resolve`). The permission model already allows a read of that folder (the dependency closure of `construct-manager`). In the product build, `productImportsPlugin` resolves that exact specifier from a product script to the root entry of the builder. A product package that imports it is still refused.

### D3. The mark, the part `tasks`, and the order of the hub

The update subsystem does not call a task handler. For each event of a task handler, it puts a `TaskMark` in the new field `marks` of the part `update`, with `seq` of the input and `version` and `digest` of the current scripts. The new model subsystem `tasks` (`createTasks({ inputs })` of `update`) comes after the update subsystem and the wrapped stores. For an input whose `marks` hold marks with `seq` equal to the sequence number of the input, it sets each entry to `working`. A mark with a different `seq` is stale and is ignored, so a part that keeps old `marks` (for example the answer of a proxy that went down) gives no new task.

The update subsystem reads the part `tasks` of the previous state through `context.read()` (the part is later in the order), so it can refuse a second `update/send` and skip a mark of a working component. In the workbench, `HostState` gets the part `tasks`.

The order of the hub: `[time, bytes?, update, store, product?, ..., tasks]`. In the workbench, `start.ts` adds `createTasks({ inputs: scriptHost.update.inputs })` to `subsystems`. `createProductHub` adds it after the wrapped store.

This change delivers "At the start, a working status becomes interrupted" (D6). #951 only shows the status in a view.

### D4. The inputs of a task

| Input                                                | Sender               | Applied by                        | Effect                                           |
| ---------------------------------------------------- | -------------------- | --------------------------------- | ------------------------------------------------ |
| `tasks/result` `{ component, seq, result?, error? }` | runner               | `update`, wrapped stores, `tasks` | writes of `result`; entry `idle` or `failed`     |
| `tasks/progress` `{ component, seq, message }`       | runner               | `tasks`                           | `progress` of the working entry                  |
| `tasks/stop` `{ component }`                         | each input subsystem | `tasks`                           | entry `failed`, `The task was stopped.`          |
| `tasks/interrupt` `{ component, seq }`               | runner               | `tasks`                           | entry `interrupted`, `The task was interrupted.` |

`tasks/result` is an update input type (`updateInputTypes`), so the proxy, the wrapped stores, and the wrapped store of the product declare it. The update subsystem refuses a result whose entry is not `working` with that `seq`, with the message `The component <ID> has no working task with the sequence number <n>.` `tasks/stop` and `tasks/progress` for a component that is not working get `The component <ID> has no working task.`, and a payload with no string `component` or no number `seq` gets `The payload of <type> has no string component.` or `The payload of <type> has no number seq.` It then converts `result` to writes with the code of the result of a pure handler, refactored out of `runHandlers` into one function (the prop map, `isFieldValue`, `isEqual`, `throughWrites`, and `apply` of each store). The conversion uses the prop map of the scripts of the version that the part `update` holds when the result applies, not the version of the mark. A prop of the result that is not in that prop map fails the task with the message of a handler. An error of the conversion or of a store is caught: the input applies with no write, and `taskResult` of the part `update` holds `{ seq, component, error }`. The `tasks` subsystem reads `taskResult` with the same `seq` to set `failed` or `idle`. The mode `invalidReference: 'refuse'` does not apply to a task result: a write through a reference that is not valid fails the task. A task result runs no handler and sends no `changed`.

While a fault is held, the update subsystem accepts `tasks/result` with no write and the error `A fault of the script <name> holds the construct.`

### D5. One task for each component

`update/send` for a working task handler is refused (`The task of the component <ID> is working.`). Each other event of a working task handler gives no mark and is not refused, because a refusal would block an edit of the designer or a tick. When one input gives events to more than one task handler of one component, the update subsystem puts one mark for the component, for the first event, because one task runs for each component at a time.

### D6. The task runner

`attachTaskRunner(hub, options)` of `update` (no Node.js API) attaches the input subsystem `task-runner` and the output subsystem `task-runner-reader`. Each place attaches it before `attachScripts`, so it sees the `applied` event of `update/start` and runs each task on `start`. It subscribes to the hub events:

- `applied` of an input that is not `hub/rewind`: each entry with the status `working` and `seq` equal to the input is new. The runner starts it with an `AbortController`, a timer of `timeLimit` seconds, and the progress throttle.
- `applied` of `hub/rewind`: the runner aborts each running task whose entry is not `working` with its `seq`, and forgets it. It sends `tasks/interrupt` for each `working` entry that it does not run.
- At the attach: `tasks/interrupt` for each `working` entry of the state at the attach. The attach comes before `update/start`, so such an entry comes only from a record (a replay or a restart).

The executor (`TaskExecutor`) runs the code. It gets the request (the mark and the joined state of that applied input), the signal, and `progress`. It resolves `{ result }` or `{ error }`. The runner sends `tasks/result`. On the timer, the runner aborts the signal and sends the result with `The task did not end in <n> seconds.`, and drops the later outcome of the executor. When the entry stops being `working` with its `seq` (a stop or an interrupt), the runner aborts the signal and sends nothing. The runner prints `the task <event> of <component> started`, `... ended`, and `... failed: <error>` with `onLine`.

`attachTaskRunner` returns `TaskRunner`. `addBytes(payload)` submits `bytes/add` from the port `task-runner` and resolves after the hub applies it; a refusal rejects with the text of the problems. A product place uses it to add the entry of a put (D9).

`runTask(script, request, services, options?)` of `update` runs one task handler: it makes the context from the state (the lookups of `createLookups` and `createRef`, with no `random` and no `bytes(hash)` lookup), calls the handler in `inScript`, and checks that the result is `undefined` or an object that survives a JSON copy. A thrown value gives `{ error: errorText(error) }`. A result that is not JSON data gives `{ error: 'The task gives a value that is not JSON data.' }`. Only a task process (D10) calls it, except in the tests of `update`.

Alternatives: the runner as a model subsystem (rejected: an I/O subsystem holds no state, and a model subsystem cannot wait); the update subsystem runs the task and later writes (rejected by the owner: the result must be one recorded input).

### D7. Question 1: the time limit

The default is 120 seconds. `task(handler, { timeLimit })` sets an integer from 1 to 3600 seconds. The mark holds the limit, so a change of the code changes only later tasks. Reason: an image service answers in seconds to a minute; a script that calls a slow service can set more.

### D8. Question 3: the progress

Each message that the runner sends is the input `tasks/progress`, in the record, so a replay gives the same status. The runner sends the first message at once, and then at most one in each 1000 milliseconds for each task. In the wait, a new message replaces the waiting one. A message equal to the current `progress` is not sent. A message is `String(message)` cut to 200 characters. The runner sends no waiting message after the end of the task.

### D9. The bytes of a task

`bytes.put(data, mediaType)` rejects data that is not a `Uint8Array` or is larger than 32 MiB (`The bytes are larger than 32 MiB.`). It resolves the hash only after the byte index of the construct holds the entry, so the result can refer to it. The task process sends the put to its parent (D10). The parent does the put of its place:

- Workbench: the parent calls `put` of each store of the construct (`construct.bytes.store`, and with a product `construct.bytes.product`), which writes the hidden store and sends the `add` input. The script host gets the byte services as `() => Promise<TaskBytes>`, which resolves when `startConstruct` returns. A put of a task on `start` waits for it. No step of the start waits for a task, so the wait ends.
- Product construct of the workbench: the launcher writes the bytes to the hidden store of the product model folder with `createByteStore(...).write` (`writeBytes`), and sends no input to the workbench construct. It then sends `task-bytes-add` with the entry (`describeBytes`) to the product construct process, whose runner calls `addBytes` and then sends the answer `task-bytes-answer { request, error? }`. When the answer does not come in `answerMs`, the put rejects with `The construct did not answer in <n> ms.` The page reads the bytes through `/constructs/<id>/bytes/<hash>` from that hidden store.
- Product build: `run.mjs` sends the bytes to `construct.mjs`, which keeps them in a `Map` for the life of the process and calls `addBytes`. `readBytes` reads the map first. It writes no file. A build with no `bytes.json` whose scripts have a task starts its construct with an empty byte index (`bytes: {}`), so a put can add its entry.

`bytes.get(hash)` reads the same places in the same order (in the workbench, `read` of each store).

### D10. Each task runs in a task process

Decision of the lead (R2 of the plan review, 2026-12-05): a task runs only in a **task process**. A process that holds the hub or a link never runs task code. Reason: the network that #948 needs is only in task code, and the answer of the owner to #885 (2026-11-30) stays true: the workbench script process serves no link and gets no `--allow-net`. The rule of #839 (no network for a pure handler) and the scope of #843 stay. The held milestone "[WSH] Script security" (#1016, #911) keeps its goal for each script process. A person sees no difference.

A task process is a Node.js child process with `scriptProcessOptions(folder, { link: false, net: true })`: the permission model, the read paths of its scripts folder, no write, no child process, no worker thread, no variable, and `--allow-net` on Node.js 25 or later. It serves no link and has no connection to the hub. It gets only the task request (the mark and the joined state of the applied input), the code of the mark, the `targets` of the construct (a start value of the parent, as `folder` and `links`), and a byte channel to its parent. `context.ref` in a task process gives the same result as in a task that runs in the construct itself. Each other process keeps its flags of `main`.

- **Start:** the parent starts it at its first task and keeps it until the parent closes. When the task process ends, each open task fails with `The task process ended (<exit code or signal>).`, and the next task starts a new one. When a stopped or timed-out task gives no `done` in 5 seconds, the parent kills the process with `SIGKILL`. The parent kills it when the parent closes, and the reaper of the parent covers it.
- **Code:** the task process loads its folder with `loadScriptSet` (D2) and keeps each set by its digest. For the digest of a mark that it does not hold, it loads the folder again. When the folder gives a different digest, the task fails with `The code of the script <name> changed before the task ran.` In a build, `construct.mjs --tasks` holds the one set that `construct.mjs` bundles.
- **Messages** (IPC, key `t`): the parent sends `init { targets }` after the fork (before any `run`), `run { task, request }`, `stop { task }`, and `bytes-answer { request, hash?, base64?, error? }`. The task process sends `progress { task, message }`, `bytes-put { task, request, base64, mediaType }`, `bytes-get { task, request, hash }`, and `done { task, outcome }`. `serveTasks` runs `runTask` with services that send `bytes-put` and `bytes-get` and wait for the answer. `stop` aborts the signal.
- **Standard error:** on Node.js 26, `--allow-net` makes the process print `ExperimentalWarning: The flag --allow-net is under experimental phase.` and the line `(Use \`node --trace-warnings ...\` to show where the warning was created)`. The parent drops these two lines and passes each other line on, as for the script process.

### D11. The task process of each place

| Place                              | Parent of the task process                                       | Runner (attached before `update/start`)                   | Executor                                                               |
| ---------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------- |
| Workbench construct                | script host (`startScriptHost`), folder of the workbench scripts | `attachScriptHost`, in the workbench process              | `execute` of the task process                                          |
| Product construct of the workbench | launcher, one for each product construct process                 | `startProductConstruct`, in the product construct process | sends `task-run` and `task-stop` over IPC; the launcher passes them on |
| Product build                      | `run.mjs`, which forks `construct.mjs --tasks`                   | `startProductConstruct` in `construct.mjs`                | sends `task-run` and `task-stop` over IPC; `run.mjs` passes them on    |

A parent passes `progress` and `done` back without a change. The workbench script process has no part in a task.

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
  readonly digest: string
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
  progress: (message: string) => void,
) => Promise<TaskOutcome>
export interface TaskRunnerOptions {
  execute: TaskExecutor
  onLine?: (line: string) => void
  progressMs?: number // default 1000, for tests
  setTimer?: (ms: number, f: () => void) => () => void // default setTimeout, for tests
}
export interface BytesAddPayload {
  hash: string
  mediaType: string
  size: number
  width?: number
  height?: number
}
export interface TaskRunner {
  addBytes(payload: BytesAddPayload): Promise<void> // bytes/add from the port task-runner
  close(): void
}
export const attachTaskRunner: (hub: Pick<Hub, 'attach'>, options: TaskRunnerOptions) => TaskRunner
export interface TaskServices {
  bytes: TaskBytes
  signal: AbortSignal
  progress: (message: string) => void
}
export interface RunTaskOptions {
  targets?: readonly string[]
  inScript?: <T>(script: LoadedScript, body: () => T) => T
}
export const runTask: (
  script: LoadedScript,
  request: TaskRequest,
  services: TaskServices,
  options?: RunTaskOptions,
) => Promise<TaskOutcome>
```

`@thrashplay/wishem-construct-manager` (entry `node`, and the subpath `task-process`, for `run.mjs`: its modules import nothing from the hub module directly, and a task process does not create or attach to a hub):

```ts
// task-process: the parent and the child of D10
export type ToTaskProcess =
  | { t: 'init'; targets: readonly string[] }
  | { t: 'run'; task: number; request: TaskRequest }
  | { t: 'stop'; task: number }
  | { t: 'bytes-answer'; request: number; hash?: string; base64?: string; error?: string }
export type FromTaskProcess =
  | { t: 'progress'; task: number; message: string }
  | { t: 'bytes-put'; task: number; request: number; base64: string; mediaType: string }
  | { t: 'bytes-get'; task: number; request: number; hash: string }
  | { t: 'done'; task: number; outcome: TaskOutcome }
export interface TaskProcessOptions {
  folder?: string // the scripts folder; absent for an entry with its own code
  links?: readonly PackageLink[]
  targets?: readonly string[] // the target stores of the construct; the child gives them to runTask
  bytes: () => Promise<TaskBytes>
  entry?: string // default: the task process entry of construct-manager
  args?: readonly string[] // construct.mjs: ['--tasks']
  execArgv?: readonly string[] // default: scriptProcessOptions(folder, { link: false, net: true }).execArgv
  onLine?: (line: string) => void
  stopMs?: number // default 5000
}
export interface TaskProcess {
  execute: TaskExecutor // starts the process at the first call
  close(): Promise<void>
}
export const startTaskProcess: (options: TaskProcessOptions) => TaskProcess
export const serveTasks: (load: (digest: string) => Promise<ScriptSet>) => void // the child side, over process.send
// node
export interface ScriptProcessContext {
  /* ... */ net?: boolean
}
export interface ScriptHostOptions {
  /* ... */ taskBytes?: () => Promise<TaskBytes>
}
// ScriptHost gets: readonly tasks: TaskProcess
export interface ProductConstructOptions {
  /* ... */ execute?: TaskExecutor
}
// ProductConstruct gets: readonly tasks?: TaskRunner
export interface ChildProcessLauncherOptions {
  /* ... */ writeBytes?: (data: Uint8Array) => Promise<string>
}
// IPC between the launcher and the product construct process gets task-run, task-stop, task-progress,
// task-done, task-bytes-add { request, payload: BytesAddPayload }, and its answer task-bytes-answer { request, error? }.
// The limit of task-bytes-add is the answer time `answerMs` of the launcher.
```

## Data Model

New: `TaskMark`, `TaskEntry`, `TasksPart`. Modified: `UpdatePart` (`marks`, `taskResult`).

```mermaid
classDiagram
  class UpdatePart { writes; marks: TaskMark[]; taskResult; fault }
  class TaskMark { component; script; event; props; version; digest; timeLimit; seq }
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
  participant R as Task runner (workbench process)
  participant T as Task process
  participant B as Byte storage
  participant N as Network service
  V->>H: update/send generate (input 41)
  H->>U: apply
  U->>S: call (sync)
  S-->>U: part update with marks [seq 41]
  H-->>R: applied 41, tasks.C working seq 41
  R->>T: run (IPC, starts the process at the first task)
  T->>N: fetch
  N-->>T: PNG
  T->>R: bytes-put
  R->>B: put (each store) and bytes/add input
  R-->>T: bytes-answer hash
  T->>R: done { result: { image: hash } }
  R->>H: tasks/result (input 44)
  H->>U: apply: writes with checks
  alt service error or timeout or stop
    R->>H: tasks/result { error } (stop: tasks/stop from the view)
  end
  alt rewind
    H-->>R: applied hub/rewind
    R->>T: stop (entry not working)
    R->>H: tasks/interrupt (working entry with no run)
  end
```

In a product place, the runner is in the process of the product construct, and the messages to the task process pass through the parent (D11).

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

Container level. New: the containers "Task process" (a child of the workbench process: one for the workbench scripts, one for each product construct process) and "Task process of a build" (a child of the product process of a build), the external system "Network service", and the relationships below. Changed labels: the workbench process to the product construct process adds "and relays the tasks", and the product process to the construct process becomes "Starts and relays the tasks [child process, IPC]". Each other container and relationship stays as in `docs/architecture/README.md`.

```mermaid
flowchart TB
  subgraph boundary["Wishem"]
    wp["Workbench process [Node.js]"]
    pcp["Product construct process [Node.js]"]
    tp["Task process [Node.js]"]
    pp["Product process [Node.js]"]
    cp["Construct process [Node.js]"]
    tpb["Task process of a build [Node.js]"]
    wsf["Workbench scripts folder"]
    psf["Product scripts folder"]
    build["Product build [files]"]
    hbs["Hidden byte stores [files]"]
  end
  net["Network service [External system]"]
  wp -->|"Starts, stops, and sends the tasks and bytes [child process, IPC]"| tp
  wp -->|"Starts, stops, reaches the hub, gives bytes, and relays the tasks [child process, link, bytes, and tasks over IPC]"| pcp
  wp -->|"Reads and writes [file system]"| hbs
  tp -->|"Reads [file system]"| wsf
  tp -->|"Reads [file system]"| psf
  tp -->|"Calls the service of a task [HTTP, HTTPS]"| net
  pp -->|"Starts and relays the tasks [child process, IPC]"| cp
  pp -->|"Starts, stops, and sends the tasks and bytes [child process, IPC]"| tpb
  tpb -->|"Reads [file system]"| build
  tpb -->|"Calls the service of a task [HTTP, HTTPS]"| net
```

Component diagram of the workbench process. New: the task process outside the boundary. New relationships: the script host to the task process ("Starts, stops, and sends the tasks [child process, IPC]"), the script host to the storage subsystems ("Keeps the bytes of a task"), the launcher to the task process ("Starts, stops, and relays the tasks [child process, IPC]"), and the launcher to the hidden byte stores ("Writes the bytes of a product task [file system]"). The rows of the script host and the launcher name the task runner and the task process. The script bridge does not change.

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
    "digest": "sha256-41d0…",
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

- A task has no handle on the hub. Its context has no port, and its process has no link. Its only output is the returned writes, checked as the writes of a handler.
- Only a task process gets `--allow-net` for task code. The network of a task process can reach each local port, also the link of the workbench on `127.0.0.1` (port 4747 by default), which has no token. A task can therefore open the link as each local program can. #1016 and #911 hold the isolation against code that attacks; the permission model is not that boundary.
- The workbench script process keeps no network (#885). A product construct process and the construct process of a build keep `--allow-net` for their link, as on `main`.
- A task process reads only its code paths, writes no file, starts no process, and reads no variable. The record holds only the inputs, so a replay gives the same state.
- The bytes of a task go only to the hidden stores (as for `putImage`) or to the memory of a build, and are limited to 32 MiB for each put.
- The task context has no secret. #1272 adds the secrets and the guard.
- The link refuses `tasks/result`, `tasks/progress`, and `tasks/interrupt` for each client, whatever its subsystem ID. `serveHub` of `host-nodejs` adds these types to `refusedInputs` of each link that it serves, so the workbench construct, a product construct, and the construct of a build all refuse them. Only the task runner in the process of the hub sends them. `tasks/stop` stays permitted, so a view can stop a task.

## Failure Modes

| Failure                                                                | Behavior                                                                                           | Recovery                         |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------- |
| The service times out or answers an error                              | the handler throws; result with the error; entry `failed`; no pause                                | send the event again             |
| The handler never settles                                              | the time limit aborts the signal and sends the error result                                        | the next event starts a new task |
| A task blocks the event loop of its task process                       | the time limit sends the error; after 5 s more, the parent kills the process                       | the next task starts a new one   |
| A duplicate or late result (after a stop, a rewind, or the time limit) | refused, because the entry is not `working` with that `seq`                                        | none needed                      |
| A write problem of the result (hash with no entry, wrong prop)         | input accepted with no write, entry `failed` with the problem                                      | correct the script               |
| A put fails (store refuses, size, IPC error)                           | `bytes.put` rejects; the handler can catch it, else the task fails                                 | send the event again             |
| The workbench script process ends during a task                        | the result applies with no write; the entry is `failed` with the text of the fault; `fault` is set | restart the script process       |
| The task process ends                                                  | each open task gets a result with `The task process ended (…).`                                    | the next task starts a new one   |
| The code of the mark is not in the folder (an edit or a rewind)        | the task fails with `The code of the script <name> changed before the task ran.`                   | save the code; send it again     |
| A rewind or a replay                                                   | no task runs again; a working entry with no run becomes `interrupted`                              | send the event again             |

A task is not idempotent: each mark calls the service one time. The `seq` of the mark prevents a second result for one mark. A put is idempotent (content hash).

## Migration Plan

No data migration. The part `tasks` is new and starts empty. A record made before the change has no `tasks` input. A script with no task works as before, and no task process starts.

## Accepted deviations

- The import hook is in `scripts-import-hook.ts`, and `read-sources.ts` registers it (D2 names `node.ts`).
- `process.ts` of the script host also changes (D3).
- `workbench-app/src/test/stage.ts` changes for the types.
- `TaskSignal` replaces `AbortSignal` in `TaskExecutor` and `TaskServices` (D6).
- One input holds one mark for each component.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                                     |
| -------------------------------------- | -------------------- | ----- | --------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-scripts`           | private              | minor | `task()`, the task types, `taskNames`, `taskWarnings`, the resolve hook                 |
| `@thrashplay/wishem-update`            | private              | minor | the marks, the part `tasks`, the inputs, `runTask`, `attachTaskRunner`                  |
| `@thrashplay/wishem-construct-manager` | private              | minor | the task process, `net`, the runner of the script host and of a product, bytes over IPC |
| `@thrashplay/wishem-product-build`     | private              | minor | the import of `task`, `construct.mjs --tasks`, the bytes in memory, the empty index     |
| `@thrashplay/wishem-workbench-app`     | private              | minor | the part `tasks` and the byte services in `start.ts`, the test guide test               |
| `@thrashplay/wishem-docs-check`        | private              | patch | the architecture document                                                               |
| `@thrashplay/wishem-host-nodejs`       | private              | minor | the link refuses `tasks/result`, `tasks/progress`, and `tasks/interrupt`                |
| `@thrashplay/wishem-hub`               | private              | patch | the names module uses literal patterns                                                  |
| `@thrashplay/wishem-command`           | private              | patch | `wishem start` gives `writeBytes` to the product construct                              |

No published package changes. Each package that depends on these is private. The changeset `949-09-dependents` lists each other dependent in the dependency graph.

## The test guide

The expected results are the results after the change. The fixture project is `workbench-app/tests/fixtures/tasks/`: a workbench script `Generator` with `start: task(...)` that writes `startedAt`, and `generate: task(...)` that posts the body of #956 to the URL in the field `service` with the key `test-key`, throws `The service answered <status>.` for a status that is not 200, and puts the PNG; and the product script `Shot` with the same `generate` task. The fixture also holds `workbench/views/Generator.tsx` with `Generator.view.json`, and `product/views/Shot.tsx` with `Shot.view.json`; each imports only `react`. The field `image` of each starts with `H1`, the hash of an asset of the fixture, so the first task writes `H2` (the PNG of the service). A React view of each has a button that calls `wishem.send('generate')`, a button that calls `wishem.submit({ type: 'tasks/stop', payload: { component } })`, and an image of the field `image`.

1. Run `WISHEM_FAKE_IMAGE_KEY=test-key pnpm --filter @thrashplay/wishem-workbench-app exec wishem-fake-image-service --log /tmp/fake.log`. It prints `fake-image-service: listening at http://127.0.0.1:<port>`.
2. Run `node -e "const s=require('net').createServer(()=>{}).listen(0,'127.0.0.1',()=>console.log(s.address().port))"`. It prints the port of a service that never answers.
3. Run `node nodejs/wishem/workbench-app/scripts/start.ts --model <fixture>/workbench/model --scripts <fixture>/workbench/scripts --views <fixture>/workbench/views --product <fixture>/product/model --product-scripts <fixture>/product/scripts --product-views <fixture>/product/views`. The terminal shows `wishem: the task start of <C> started` and `... ended` one time each, and no `ExperimentalWarning` line. Open the page. Set the field `service` of `Generator` to the URL of step 1.
4. Click the button `generate` of `Generator`. The terminal shows `wishem: the task generate of <C> started` and `... ended`. `/tmp/fake.log` holds one line with the status 200. The view shows the PNG (`H2`). `.wishem/blobs/<H2>` exists in the workbench model folder.
5. Click `generate` two times fast. The terminal shows one `started` line and one `ended` line, and `/tmp/fake.log` holds one new line. The hub refuses the second click with `The task of the component <C> is working.`
6. Set `service` to the URL of step 2. Click `generate`, and then `stop`. The part `tasks` shows `failed` with the error `The task was stopped.` The terminal shows no line for a stop. The field `image` keeps its hash.
7. Set `service` to the URL of step 1 with the path `/missing`. Click `generate`. The terminal shows `... failed: The service answered 404.` `fault` of the part `update` is `null`, and an edit of a field of `Generator` applies.
8. Start the product construct in the stage, set `service` of `Shot` to the URL of step 1, and click its button. The stage shows the PNG, and `.wishem/blobs/<H2>` exists in the product model folder.
9. Step back in the stage to the `bytes/add` input of the task of step 8 (after its mark, before its result). The rewind alone sends `tasks/interrupt`. The field `image` of `Shot` is `H1`, the entry of `Shot` is `interrupted`, and `/tmp/fake.log` has no new line.

An automated test in `workbench-app` (`src/start.tasks.guide.test.ts`) does steps 1 to 9 through the link with real processes and the in-process fake service. It sends the inputs of the buttons and reads the parts `tasks`, `update`, and `store`.

- Step 5: the test calls `hold()`, sends `generate`, waits for `nextRequest()`, sends `generate` again and expects the refusal, and then calls `release()`.
- Step 6: the test holds the fake service in the same way (the hand run uses the service of step 2, which never answers), and sends `tasks/stop` after `nextRequest()`.
- Step 9: the target of the step back is the sequence number of the `bytes/add` input in the record of `play`. The restored `image` (`H1`) differs from the current `image` (`H2`). The test expects the input `tasks/interrupt` in the record and the same log length.
- Limits: the expected time is 25 s. The waits have their own limits: the start of the workbench 30 s (expected 8 s), the start of `play` 20 s (expected 5 s), each of the seven task waits 10 s (expected 2 s), and the step back 10 s (expected 1 s). The sum is 130 s. The test timeout is 180 s. The test kills each process that it starts, also on a failure.

## Other work and open bugs

- #956 (`956-generator-guide`, apply) adds `@thrashplay/wishem-fake-image-service`. It merges before Task 4, the first task that uses it. Tasks 1 to 3 do not need it.
- #971 (`971-agent-package-tools`, apply) changes `workbench-app/scripts/start.ts` and the one-line container description in `docs/architecture/render.mjs`. Either order: the second change merges the sentences of the description and runs `render.mjs` again.
- #1231 (`1231-player-start`, apply) changes `construct-manager/src/product-construct.ts` and its README, `product-build/src/run/product-process.ts` (`holdScriptsStart`, `godot`, the page tracker, `onLinkSubsystems`), `run/construct.ts`, `run/main.ts`, `run/run-process.ts`, and `product-build/README.md`. It wraps the hub for `serveHub` with `trackAttaches`. If #1231 merges first: Tasks 6 and 7 rebase, keep `onLinkSubsystems` and `holdScriptsStart`, and attach the runner to the raw hub, not the tracked hub, so the page count does not change. If this change merges first: #1231 adds its options next to `execute` and the task process of `run.mjs`.
- `pnpm-lock.yaml`: #956, #971, #1255, and Tasks 4, 7, and 8 change it. After each rebase, run `pnpm install` and commit the lock file.
- #1255 (`1233-reply-markdown`) changes the wish box UI. No shared source file.
- #1254 (`1238-keep-build-on-failure`) changes `product-build/src/build/build-product.ts`. Task 7 does not change that file, but its build test runs the builder. Rebase Task 7 onto it when it merges first.
- #1259 (a product-build test timeout when it builds two times): Task 7 adds one build test that builds one time, with `BUILD_MS = 30_000` as #1261 does. The change does not fix #1259.
- #885, #839, #843, #911, #1016: D10 keeps the rule of each. #911 can later move the pure handlers of a product to a process with no network; the task process stays.
- #951 shows the status of a task in a view; this change delivers the interrupt at the start. #952 gives the code check of a script (`agent/src/check/host.ts`, `lib: ['lib.esnext.d.ts']`, `types: []`) a declaration of `fetch` and `AbortSignal`, and the warning of a task on `time/advance` in `checkScript`. #1264 adds `changed`, the path, and the cycle; the payload of `tasks/result` can get `path` later. The lead adds the end-to-end run of the milestone test guide to #1264.
- Open bugs on nearby code: #1058 (a list value with `toJSON` or a `Proxy` in a handler result ends the process): `runTask` copies the result with a JSON copy inside `inScript`, so a task result cannot reach that path; the change does not fix #1058 for pure handlers. #941 (the state of the update subsystem after a failure of the script process during a replay or a reload): the change keeps the proxy rules; a stale mark is ignored by its `seq`. #979 (the message for a prop that is not in the prop map): a task result uses the same message as a handler, so #979 applies to both. #1085 (a pause behind a rewind): the runner sends no pause. #1188 (a SIGTERM test of the workbench scripts): the change adds no signal handler. #943 (a label in the container diagram): Task 8 keeps that label.

## The Purpose of `wishem/scripts/script-contract`

The Purpose of the main spec says that the rule of #839 forbids a network connection and that only the process that serves the link gets `--allow-net`. The archive of this change replaces its last two sentences with: "The rule of #839 forbids a network connection for a pure handler. A task gets the network only in a task process, which serves no link and has no connection to the hub. A product construct process and the construct process of a build get `--allow-net` on Node.js 25 and later, because they serve the link."
