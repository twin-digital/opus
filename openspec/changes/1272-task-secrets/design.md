# Design

## Context

See proposal.md for the reason. Issue #948 is the brief of the milestone; its **Agreed** items bind this design. #950 recorded the place of the guard (its D7) and the store of a build (its D8). design-record.md has the state of `main`, the alternatives, and the full list of other work.

The current state that shapes the design (main at `78f2dcb4`):

- Each parent of a task process uses one function: `startTaskProcess` of `construct-manager/src/task-process.ts`. The script host (`script-host/host.ts`), the launcher (`launcher-tasks.ts`, `relayTasks` of a product construct process), and `run.mjs` (`product-build/src/run/task-relay.ts`, subpath `@thrashplay/wishem-construct-manager/task-process`) call it. Its `execute` sends `run`, passes `progress` and `done` back, answers `bytes-put` and `bytes-get`, and gives each line of standard output and standard error to `onLine`.
- In the workbench construct the runner is in the workbench process. In a product construct of the workbench, the runner is in the product construct process (designer code), and the launcher in the workbench process is the parent. In a build, the runner is in `construct.mjs`, and `run.mjs` is the parent. So the parent is the one process outside the code of the designer that sees each message before the hub.
- A task process has an empty environment, no write, no child process, and no worker thread. On Node.js 25 or later it has `--allow-net`; on Node.js 24 it has no network.
- `LoadedScript.secrets` holds the declared names (#950). `SecretStore.get(names)` is the one operation that gives values. The workbench `start.ts` makes one store (`secretStore`). `run.mjs` and `wishem start` have no store.

## Goals / Non-Goals

**Goals:** each item of #1272 (see proposal.md), the **Agreed** items of #948 on secrets, and D7 and D8 of #950.

**Non-Goals:** a guard against code that attacks: a task with the network can send a value to a local port, also the link (see Security, path N); #1016 and #911 hold that isolation. An encoded copy of a value (Base64, a split, a case change). The agent guide topic of tasks (#952). The views of a status (#951, #1268). A secret of an end user (#950 D8).

## Decisions

### D1. The declared names go in the mark

The update subsystem copies `script.secrets` into the mark when the script declares secrets: `TaskMark.secrets?: readonly string[]`. A script with no secret gives a mark with no key, so the marks, the entries, and the tests of #949 and #1264 do not change. `TaskEntry` extends the mark, so the part `tasks` shows the names (names are not secret; the page already shows them). The parent reads the names from `request.mark.secrets` of the `run` that the runner gives.

### D2. The context and the types

`TaskServices` gets `secrets?: Readonly<Record<string, string>>` (default `{}`). `runTask` makes `context.secrets` a frozen object with exactly the names of `script.secrets` of the loaded script. When a declared name has no value in the services, `runTask` gives `{ error: 'The secret "<name>" is not in the secret store.' }` and calls no handler. `serveTasks` passes `secrets` of the message `run` to the services.

Types (`scripts`): `TaskContext<E, R, S extends string = never>` gets `readonly secrets: Readonly<Record<S, string>>`. `TaskHandler`, `Task`, `task`, and `Script` get the same last parameter `S` with the default `never`. `Task` keeps the call signature of #949 (the context parameter is `ScriptContext`, so the contextual type of a union with `Handler` stays unambiguous). `S` goes into the type of the mark: `readonly [TASK_MARK]: Required<TaskOptions> & { readonly secrets?: readonly S[] }`, so a `satisfies Handlers<...>` infers `S` for `task(...)` from the contextual type. The runtime mark stays `{ timeLimit }`. The generator writes, only for a sidecar with secrets, `export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs, Secrets>`. A sidecar with no secret gives the text of `main`. The fixture `workbench-app/tests/fixtures/secrets/workbench/scripts/Generator.script.gen.ts` is written again.

### D3. The parent reads the store at each run

`TaskProcessOptions.readSecrets?: SecretReader`, with `SecretReader = (names) => Promise<Readonly<Record<string, string>>>` (the shape of `SecretStore.get`). With no option, the reader gives no value, so a task that declares a secret fails as missing. In `execute`, before the process starts and before `run`:

1. `names = request.mark.secrets ?? []`. With no name, no read.
2. `values = await readSecrets(names)`. A rejection ends the task with `{ error: errorText(error) }` (a `SecretStoreError` holds no value). The read waits for no other task.
3. The first name in `names` with no value ends the task with `The secret "<name>" is not in the secret store.`
4. The values go into the guard of the current child (D5), then `run { task, request, secrets }`.

A stop during the read ends the task with the error of a stop of #949: the runner already sent nothing for an aborted run, so `execute` resolves `{ error: 'The task was stopped.' }` and sends no `run`. Reason for a read at each run: a replaced key works at the next run with no restart (#950 proposal).

### D4. The store of each place

| Place                               | Parent                     | Reader                                                          |
| ----------------------------------- | -------------------------- | --------------------------------------------------------------- |
| Workbench construct                 | script host                | `(names) => secretStore.get(names)` of `start.ts`               |
| Product construct of the workbench  | launcher (workbench)       | the same store, through `childProcessLauncher({ readSecrets })` |
| Product construct of `wishem start` | launcher (command process) | `userSecretReader()` of `host-nodejs/secret-store`              |
| Product build                       | `run.mjs`                  | `userSecretReader()`                                            |

`userSecretReader(env = process.env)` gives a `SecretReader` that calls `secretStoreFile(env)` and `createSecretStore` at its first call and keeps the store. A `SecretStoreError` of the place (a relative `WISHEM_SECRETS_FILE`) rejects that call, so the task fails with the text and the start does not change. Neither `run.mjs` nor `wishem start` prints a line of the store: a build with no secret shows no new line. Reason for the user store in `wishem start`: it runs the launcher, as the workbench does, on the computer of the designer.

### D5. The secret guard

A new module `construct-manager/src/secret-guard.ts` (no export from the entries) holds `createSecretGuard()`. `startTaskProcess` makes one guard for each child it spawns, so a guard holds each value that this child got since its start: also a value of another task, and an old value after a replace (Map from value to name; the first name wins). The guard:

- `found(text)`: the name of the first value (in the sorted order of the names) that `text` holds as exact text, or `undefined`.
- `mask(text)`: replaces each value with `[secret <name>]`, the longest value first.
- `resultHolds(result)`: walks the result (plain JSON data after IPC): each key, each string, and `String(n)` of each number. Gives the name, or `undefined`.
- `bytesHold(data)`: `Buffer.indexOf` of the UTF-8 bytes of each value.

`startTaskProcess` applies it to each message of the child before anything else:

| Message or stream    | Action of the parent                                                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `done` with `result` | a found value: outcome `{ error: 'The task result holds the value of the secret "<name>". The result is refused.' }`                           |
| `done` with `error`  | `mask(String(error))`                                                                                                                          |
| `progress`           | `mask(typeof message === 'string' ? message : String(message))`, then the callback of the runner                                               |
| `bytes-put`          | data or media type holds a value: answer `error` `The put holds the value of the secret "<name>". The put is refused.`; no call of `bytes.put` |
| `bytes-get`          | the hash holds a value: answer `error` `The get holds the value of the secret "<name>". The get is refused.`                                   |
| each line            | `mask(line)` before the warning filter passes it to `onLine`                                                                                   |

A value has no line break (#950), so a value is inside one line. The runner cuts a progress message to 200 characters after the mask, so a cut never leaves part of a value. A value has at least 8 characters, so a guard can refuse common text only for a short value; the store rule (#950 D4) is the mitigation.

### D6. A refused result in the record

The parent gives the refusal as the outcome `{ error }`. The runner of #949 sends `tasks/result` with that error and no `result`, so the record holds the refusal, the entry becomes `failed`, and no write applies. A rewind and a replay apply that input again and read no store (no task runs, #949). The terminal shows `the task <event> of <C> failed: The task result holds ...`.

### D7. Tests of real processes

Each new test of real processes runs on Node.js 24 and 26. A test that needs the network (a fetch of the fake service) skips on Node.js 24, as the tests of #949 do. Each other path uses a task with no network: a task proves that it got a value with `{ note: value.toUpperCase() }` (D5 finds no exact text). The setup files of `product-build` and `command` set `WISHEM_SECRETS_FILE` to a temporary file for each test file, as `workbench-app` does, so no test reads the store of the user. Test values: `fake-key-5f2c`, `fake-key-7a91`, `fake-key-9b03`.

### D8. Page code reads names and no value (fact of the final review of #950)

The design keeps the fact: page code reads the names of the store and no value.

- The values go only from the parent to the task process (D3, `run`). No route, link message, input, part, or file gets one (D5, D6).
- The part `tasks` holds the names (D1), which the page already reads through `GET /@wishem/secrets`.
- A page can start a task (`update/send`), but the result, the error, the progress, and the bytes of the task go through the guard before the hub. The terminal lines are not sent to the page, and they are masked.
- Not covered: a task that sends its value over the network (Security, path N).

## Interfaces

`@thrashplay/wishem-scripts` (root, no Node.js API):

```ts
export interface TaskContext<
  E extends ScriptEvent | CustomEvent = ScriptEvent,
  R extends object = ScriptRefs,
  S extends string = never,
> extends Omit<Lookups, 'bytes'> {
  /* #949 members */
  readonly secrets: Readonly<Record<S, string>>
}
export type TaskHandler<P, E = ScriptEvent, R extends object = ScriptRefs, S extends string = never> = (
  props: Readonly<P>,
  context: TaskContext<E, R, S>,
) => Promise<HandlerResult<NoInfer<P>, NoInfer<R>> | undefined | void>
export type Task<P, E = ScriptEvent, R extends object = ScriptRefs, S extends string = never> = ((
  props: Readonly<P>,
  context: ScriptContext<E, R>,
) => Promise<HandlerResult<P, R> | undefined | void>) & {
  readonly [TASK_MARK]: Required<TaskOptions> & { readonly secrets?: readonly S[] }
}
export const task: <P, E, R extends object, S extends string = never>(
  handler: TaskHandler<P, E, R, S>,
  options?: TaskOptions,
) => Task<P, E, R, S>
export type Script<
  P = Record<string, PropValue>,
  Custom extends string = never,
  R extends object = ScriptRefs,
  S extends string = never,
> = {/* each key: Handler<P, E, R> | Task<P, E, R, S> */}
```

`@thrashplay/wishem-update` (no Node.js API):

```ts
// TaskMark gets:    readonly secrets?: readonly string[]   (absent: none; never a value)
// TaskServices gets: secrets?: Readonly<Record<string, string>> (default {})
```

`@thrashplay/wishem-construct-manager` (subpath `task-process` and entry `node`):

```ts
export type SecretReader = (names: readonly string[]) => Promise<Readonly<Record<string, string>>>
// ToTaskProcess: { t: 'run'; task: number; request: TaskRequest; secrets: Readonly<Record<string, string>> }
// TaskProcessOptions gets:          readSecrets?: SecretReader  (default: gives no value)
// ScriptHostOptions gets:           readSecrets?: SecretReader
// ChildProcessLauncherOptions gets: readSecrets?: SecretReader
// TaskRelayOptions (launcher) gets: readSecrets?: SecretReader
export const SECRET_REFUSAL: (name: string) => string // 'The task result holds the value of the secret "<name>". The result is refused.'
export const SECRET_MISSING: (name: string) => string // 'The secret "<name>" is not in the secret store.'
```

`@thrashplay/wishem-host-nodejs/secret-store`:

```ts
export const userSecretReader: (
  env?: NodeJS.ProcessEnv,
) => (names: readonly string[]) => Promise<Readonly<Record<string, string>>>
```

`@thrashplay/wishem-product-build` (`src/run/task-relay.ts`, not exported): `TaskRelayOptions` gets `readSecrets?: SecretReader`; `main.ts` passes `userSecretReader()`.

IPC (`run` to a task process):

```json
{
  "t": "run",
  "task": 3,
  "request": {
    "component": "c_5e6f…",
    "mark": { "script": "Keyed", "secrets": ["fake-image"], "…": "…" },
    "state": {}
  },
  "secrets": { "fake-image": "fake-key-5f2c" }
}
```

## Data Model

Modified: `TaskMark` (and so `TaskEntry`) gets `secrets?`; `TaskContext` gets `secrets`. No persisted schema changes: the secret store keeps its form, and no file of a project gets a field.

```mermaid
classDiagram
  class LoadedScript { name; secrets?: string[] }
  class TaskMark { component; script; event; props; seq; secrets?: string[] }
  class SecretReader { (names) values }
  class SecretGuard { add(values); found(text); mask(text); resultHolds(result); bytesHold(data) }
  class TaskContext { event; self; bytes; signal; progress; secrets }
  LoadedScript ..> TaskMark : update subsystem copies the names
  TaskMark ..> SecretReader : parent reads the names at each run
  SecretReader ..> SecretGuard : values of the child
  SecretGuard ..> TaskContext : run message gives the values
```

## Sequence

```mermaid
sequenceDiagram
  participant H as Hub and runner (or construct process)
  participant P as Parent (script host, launcher, run.mjs)
  participant S as Secret store (file of the user)
  participant T as Task process
  H->>P: execute(request with mark.secrets ["fake-image"]) (IPC task-run in a product place)
  P->>S: get(["fake-image"])
  alt missing or store error
    P-->>H: { error: The secret "fake-image" is not in the secret store. }
  else values
    P->>T: run { task, request, secrets }
    T-->>P: progress "Using fake-key-5f2c"
    P-->>H: progress "Using [secret fake-image]"
    T-->>P: stdout line with the key
    P->>P: mask, then onLine
    T-->>P: done { result: { note: "fake-key-5f2c" } }
    P-->>H: { error: The task result holds the value of the secret "fake-image". The result is refused. }
  end
  H->>H: tasks/result with the error, entry failed
```

## C4 diagrams

Container level, the changed part. New: two relationships to the existing container "Secret store". The rest stays as in `docs/architecture/README.md`.

```mermaid
flowchart TB
  designer["Designer [Person]"]
  subgraph boundary["Wishem"]
    wp["Workbench process [Node.js]"]
    cmd["Wishem command process [Node.js]"]
    pp["Product process [Node.js]"]
    tp["Task process [Node.js]"]
    tpb["Task process of a build [Node.js]"]
    ss["Secret store [file of the user, outside each project]"]
  end
  wp -->|"Reads and writes the secrets [file system]"| ss
  cmd -->|"Reads the secrets of a task [file system]"| ss
  pp -->|"Reads the secrets of a task [file system]"| ss
  designer -->|"Edits [text editor]"| ss
  wp -->|"Starts, stops, and sends the tasks and bytes [child process, IPC]"| tp
  cmd -->|"Starts, stops, and sends the tasks and bytes [child process, IPC]"| tp
  pp -->|"Starts, stops, and sends the tasks and bytes [child process, IPC]"| tpb
```

Changed rows: the product process, the Wishem command process, the task process, and the task process of a build say that only the parent reads the store and checks each message of the task process with the secret guard, and that a task process gets only the declared values over IPC. Component diagram of the workbench process: new relationships from the script host and from the launcher to the secret store (outside the boundary), each "Reads the secrets of a task [file system]"; the rows of the script host and the launcher name the secret guard. The description of the container diagram and the alt texts change with them. The packages and their imports do not change, so the package view does not change.

## Examples

The terminal of the workbench (test guide):

```text
wishem: secret store at /tmp/w1272/store/secrets.json
wishem: the task shout of c_7a1b… failed: The secret "fake-image" is not in the secret store.
wishem: the task shout of c_7a1b… started
wishem: the task shout of c_7a1b… ended
wishem: the task leak of c_7a1b… failed: The task result holds the value of the secret "fake-image". The result is refused.
wishem: scripts: key [secret fake-image]
wishem: the task noisy of c_7a1b… failed: The service refused [secret fake-image].
```

The record after `leak` and `noisy`:

```json
{ "seq": 31, "source": "task-runner", "type": "tasks/result", "payload": { "component": "c_7a1b…", "seq": 30, "error": "The task result holds the value of the secret \"fake-image\". The result is refused." } }
{ "seq": 33, "source": "task-runner", "type": "tasks/progress", "payload": { "component": "c_7a1b…", "seq": 32, "message": "Using [secret fake-image]" } }
{ "seq": 34, "source": "task-runner", "type": "tasks/result", "payload": { "component": "c_7a1b…", "seq": 32, "error": "The service refused [secret fake-image]." } }
```

A product build on a computer whose store has no key:

```text
$ node run.mjs
wishem: product fixture
wishem: page at http://127.0.0.1:4770/
wishem: link at ws://127.0.0.1:4770/link
wishem: the task shout of c_8b9c… failed: The secret "fake-image" is not in the secret store.
```

## Security

Each path by which a value can leave a task process, and its test. "TP" is `construct-manager/src/task-process.secrets.test.ts` (a real task process, Node.js 24 and 26).

| Path                                                                                            | Guard                                                                            | Test                                                              |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| R. `done.result` (keys, strings, numbers, `through`)                                            | refused (D5)                                                                     | TP; guide test step 5; `main.secrets.test.ts` (build)             |
| E. `done.error`                                                                                 | masked                                                                           | TP; guide test step 6                                             |
| P. `progress`, also a value that is not a string                                                | `String`, then masked                                                            | TP; guide test step 6                                             |
| B. `bytes-put` data and media type                                                              | refused; no write, no `bytes/add`                                                | TP; guide test step 7                                             |
| G. `bytes-get` hash                                                                             | refused; the store and the construct process get no hash                         | TP                                                                |
| L. standard output and standard error lines, also an asynchronous error of a script             | masked                                                                           | TP; guide test step 6                                             |
| X. a value of an earlier task or an old value in a global                                       | the guard of the child holds each value it got                                   | TP; guide test step 8                                             |
| U. a message of an unknown type, or of a task that is not open                                  | dropped, as in #949                                                              | TP                                                                |
| C. exit code and signal                                                                         | the text `The task process ended (<code or signal>).` holds no text of the child | existing tests of #949 (`task-process.test.ts`)                   |
| F. a file, a variable, a child process, a worker thread                                         | the permission model of the task process (#949)                                  | existing tests of #949 (`task-process.test.ts`, permission tests) |
| N. the network of the task (Node.js 25 or later), also the link and the routes of the workbench | not guarded: code that attacks is out of scope (Non-Goals)                       | none; the lead files it under #1016                               |

The values are only in the memory of the parent, in the `run` message, and in the task process. The terminal, the record, the joined state, and the project hold none (guide test step 10).

## Failure Modes

| Failure                                            | Behavior                                                                     | Recovery                |
| -------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------- |
| A declared secret is missing                       | task `failed` with `The secret "<name>" is not in the secret store.`; no run | add the key; send again |
| The store file is not correct or cannot be read    | task `failed` with the text of `SecretStoreError`; no value                  | correct the file        |
| `WISHEM_SECRETS_FILE` is relative (build, command) | the task fails with the text; the start does not change                      | correct the variable    |
| A result holds a value                             | refused; entry `failed`; no write                                            | correct the script      |
| A put or a get holds a value                       | the promise rejects in the task; the task can catch it                       | correct the script      |
| The store changes between two runs                 | the second run gets the new value                                            | none needed             |
| Two workbench processes change the store           | as #950: the last rename wins; a run reads the file at its time              | set the key again       |
| A stop during the read of the store                | the task ends with the error of a stop; no `run`                             | none needed             |

A read of the store changes nothing, so it is idempotent. A task is not idempotent (#949); a refused result calls no service again.

## Migration Plan

No migration. A mark of a script with no secret is as on `main`. A generated file with no secret is as on `main`. A generated file with secrets gets a new `Handlers` line: `generate` writes it again, and `generate --check` reports it as `not-current` until then.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                                    |
| -------------------------------------- | -------------------- | ----- | -------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-scripts`           | private              | minor | `S` on the task types and `Script`, `TaskContext.secrets`, the `Handlers` line         |
| `@thrashplay/wishem-update`            | private              | minor | `TaskMark.secrets`, `TaskServices.secrets`, `runTask`                                  |
| `@thrashplay/wishem-construct-manager` | private              | minor | the secret guard, `readSecrets` of the task process, the script host, and the launcher |
| `@thrashplay/wishem-host-nodejs`       | private              | minor | `userSecretReader`                                                                     |
| `@thrashplay/wishem-product-build`     | private              | minor | `run.mjs` reads the store of the user; `README.txt`                                    |
| `@thrashplay/wishem-command`           | private              | minor | `wishem start` gives the store of the user to the launcher                             |
| `@thrashplay/wishem-workbench-app`     | private              | minor | `start.ts` gives its store to the script host and the launcher; guide test             |
| `@thrashplay/wishem-docs-check`        | private              | patch | the architecture document                                                              |

No published package changes. A dependents changeset lists each other dependent of these packages in the dependency graph (`@thrashplay/wishem`, `agent`, and the other dependents that `pnpm why`/the graph gives at Task 5).

## The test guide

The expected results are the results after the change. On `main`, a task has no `context.secrets`, so the steps cannot run there. The fixture `workbench-app/tests/fixtures/task-secrets/` holds:

- `workbench/`: the type `Keyed` (fields `service` text, `note` text with the value `none`, `image` bytes) and one entity; the script `Keyed` with `"secrets": ["fake-image"]` and the tasks `shout` (returns `{ note: secrets['fake-image'].toUpperCase() }`), `leak` (returns `{ note: secrets['fake-image'] }`), `noisy` (calls `progress('Using ' + key)`, waits 1.5 s, `console.log('key', key)`, then throws `Error('The service refused ' + key + '.')`), `put` (puts `new TextEncoder().encode(key)` as `text/plain`), `generate` (posts to `service` with `authorization: Bearer <key>` and puts the PNG), and `stash` (keeps the key in `globalThis.wishemStash` and returns nothing); the script `Plain` (no secret) with the task `recall` (returns `{ note: String(globalThis.wishemStash) }`). A view `Keyed.tsx` has one button for each task.
- `product/`: the type `Shot` and the script `Shot` with `"secrets": ["fake-image"]` and the tasks `shout` and `leak` as above.

1. Run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c pnpm --filter @thrashplay/wishem-workbench-app exec wishem-fake-image-service --log /tmp/w1272/fake.log`. It prints `fake-image-service: listening at http://127.0.0.1:<port>`.
2. Copy the fixture to `/tmp/w1272/project`. Run `WISHEM_SECRETS_FILE=/tmp/w1272/store/secrets.json node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/w1272/project/workbench/model --scripts /tmp/w1272/project/workbench/scripts --views /tmp/w1272/project/workbench/views --product /tmp/w1272/project/product/model --product-scripts /tmp/w1272/project/product/scripts`. The terminal shows `wishem: secret store at /tmp/w1272/store/secrets.json`.
3. Click `shout`. The terminal shows `wishem: the task shout of <K> failed: The secret "fake-image" is not in the secret store.` The panel of `Keyed` shows `Needs a key`.
4. Type `fake-key-5f2c` in `Key of fake-image` and press `Save key`. Click `shout`. The terminal shows `... started` and `... ended`. `note` is `FAKE-KEY-5F2C`. The entry of `<K>` in the part `tasks` holds `secrets` `["fake-image"]`. On Node.js 25 or later: set `service` to the URL of step 1 and click `generate`; the view shows the PNG, and `/tmp/w1272/fake.log` has one line with the status 200.
5. Click `leak`. The terminal shows `... failed: The task result holds the value of the secret "fake-image". The result is refused.` `note` stays `FAKE-KEY-5F2C`.
6. Click `noisy`. While it works, the part `tasks` shows the progress `Using [secret fake-image]`. The terminal shows `wishem: scripts: key [secret fake-image]` and `... failed: The service refused [secret fake-image].`
7. Click `put`. The terminal shows `... failed: The put holds the value of the secret "fake-image". The put is refused.` `ls /tmp/w1272/project/workbench/model/.wishem/blobs` shows no new file.
8. Click `stash`, then `recall` of `Plain`. The terminal shows `the task recall of <P> failed: The task result holds the value of the secret "fake-image". The result is refused.`
9. In `Settings`, replace `fake-image` with `fake-key-7a91`. Click `shout`. `note` is `FAKE-KEY-7A91`. In the stage, start the product construct and click `shout` of `Shot`: its `note` is `FAKE-KEY-7A91`; click `leak` of `Shot`: the terminal shows the refusal line for `Shot`.
10. Stop the workbench with Ctrl+C. `grep -r fake-key /tmp/w1272/project` prints nothing, and the terminal output holds no `fake-key`.
11. Copy the store to `/tmp/w1272/store2/secrets.json` with only `{"version":1,"secrets":{}}`. Build the product with `wishem build`, and run `WISHEM_SECRETS_FILE=/tmp/w1272/store2/secrets.json node run.mjs` in the build. Through the page or the link, send `shout`: the terminal shows `... failed: The secret "fake-image" is not in the secret store.` Run it again with `WISHEM_SECRETS_FILE=/tmp/w1272/store/secrets.json`: `note` becomes `FAKE-KEY-7A91`, and `grep -r fake-key <build folder>` prints nothing.

Automated tests:

- `workbench-app/src/start.task-secrets.guide.test.ts` does steps 2 to 10 through the link and the routes with real processes, the in-process fake service, `--port 0 --hub-port 0`, and its own store file. It sends the inputs of the clicks and reads the parts `tasks`, `update`, and `store`, the record, and the log lines. Step 4 with `generate` skips on Node.js 24. Step 6 reads the progress while the task waits (the hold point is the `tasks/progress` input; the task waits 1.5 s after it). Step 10 also checks that `hub.record()`, `hub.read()`, the record of `play`, each file under the project copy, and each log line hold neither `fake-key-5f2c` nor `fake-key-7a91` (the upper-case copy in `note` is a field value by design). A last part rewinds the workbench to the input before the mark of the first `shout` of step 4: `note` is `none` (it differs from the current `FAKE-KEY-7A91`), no task starts (no new `started` line), and the replay of the record by a new hub (`recordedLibrary`) gives the `failed` entry of `leak` with the refusal text. The test that a replay and a rewind of a refusal run no executor is in `update` (`tasks.secrets.test.ts`, Task 1). Limits: start 30 s (expected 8 s), `play` 20 s (expected 5 s), 14 task or state waits of 10 s (expected 2 s), the step back 10 s (expected 1 s), the stop 20 s (expected 3 s): the sum is 220 s, and the test timeout is 300 s. The test kills each process that it starts, also on a failure.
- `product-build/src/run/main.secrets.test.ts` does step 11 with real `run.mjs` (Node.js 24 and 26, `WISHEM_TEST_NODES`), with the fixture product `task-secrets` of `product-build`. Limits: the build 30 s, the start 15 s (expected 3 s), each task wait 10 s (expected 2 s), the test 90 s.
- Steps 1 to 4 of the panel are the steps of #950; their Playwright test (`tests/secrets.guide.spec.ts`) does not change. The clicks are views of the fixture; the automated test sends the same inputs. No new e2e port.

## Other work and open bugs

Short form; design-record.md has the detail.

- #1264 (PR #1347, merges soon): shares `update/src/update.ts` (the mark site), `part.ts` (`TaskMark`), `run-task.ts`, `task-runner.ts`, `construct-manager/src/task-process-support.ts`, the update README, `docs/concepts.md`, and `docs/glossary.md`. This change rebases onto it; the guard comes before the cycle check of #1264 (the parent runs before the hub).
- #951 (apply on its branch): shares `part.ts`, `update.ts`, `run-task.ts`, `task-runner.ts`, `task-process-support.ts`, `workbench-app/scripts/start.ts`, `docs/designer-guide.md`, and the update README. Its restored entry (`tasks/restore`) gets no `secrets` (the key is optional).
- #941 (starts after #1347): the proxy and the update subsystem; this change touches only the mark site.
- #952: the agent guide topic of tasks names `context.secrets`; this change does not change `agent/guide/`.
- Milestone "CI Stability": PR #1352 (`scripts/src/task.types.test.ts`), #1326 (`workbench-app/scripts/start.ts`), #1349 and #1312 (`workbench-app` test setup and start tests), #1343 (`construct-manager` host tests), #1344 and #1335 (`product-build` run tests), #1314 (the default test limits). Either order: the second keeps both.
- Open bugs: #1350 (the type test of `scripts` times out; Task 1 adds type tests to the same file), #1174 and #1303 (tests of `run.mjs`), #1188 (a SIGTERM test of the workbench scripts), #1304 (a rewind test of the script host), #1222 (the Vite cache in full `workbench-app` runs), #1063 and #1039 (servers left by a cut run), #1308, #1309, #1317 (test practice: the new tests wait for events and for the end of processes), #1058 (a task result is a JSON copy, so the guard walks plain data), #941. This change fixes none of them.

## Risks / Trade-offs

- [A value in an encoded form, split, or changed passes the guard] → The guard finds the exact text (#950 D7). The designer guide says so.
- [A short value can refuse a result with common text] → A value has at least 8 characters (#950 D4).
- [A task with the network can send a value anywhere] → Out of scope (Non-Goals); #1016.
- [The part `tasks` shows the declared names] → The page already shows the names (#950).
