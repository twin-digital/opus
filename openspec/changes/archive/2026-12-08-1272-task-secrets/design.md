# Design

## Context

See proposal.md for the reason. Issue #948 is the brief of the milestone; its **Agreed** items bind this design. #950 recorded the place of the guard (its D7) and the store of a build (its D8). design-record.md has the state of `main`, the alternatives, and the full list of other work.

The current state that shapes the design (main at `78f2dcb4`):

- Each parent of a task process uses one function: `startTaskProcess` of `construct-manager/src/task-process.ts`. The script host (`script-host/host.ts`), the launcher (`launcher-tasks.ts`, `relayTasks` of a product construct process), and `run.mjs` (`product-build/src/run/task-relay.ts`, subpath `@thrashplay/wishem-construct-manager/task-process`) call it. Its `execute` sends `run`, passes `progress` and `done` back, answers `bytes-put` and `bytes-get`, and gives each line to `onLine`.
- In the workbench construct the runner is in the workbench process. In a product construct of the workbench, the runner is in the product construct process (designer code), and the launcher in the workbench process is the parent. In a build, the runner is in `construct.mjs`, and `run.mjs` is the parent. So the parent is the one process outside the code of the designer that sees each message before the hub.
- A task process has an empty environment, no write, no child process, and no worker thread. On Node.js 24 the permission model does not limit the network, so a task process has the full network. On Node.js 26 the model limits the network, and Wishem gives `--allow-net` to a task process.
- `LoadedScript.secrets` holds the declared names (#950). `SecretStore.get(names)` is the one operation that gives values. The workbench `start.ts` makes one store (`secretStore`). `run.mjs` and `wishem start` have no store. Each script of a task process shares its global scope, so a script can read each `run` message (`process.on('message')`).

## Goals / Non-Goals

**Goals:** each item of #1272 (see proposal.md), the **Agreed** items of #948 on secrets, and D7 and D8 of #950.

**Non-Goals:** a guard against code that attacks: a task with the network can send a value to a local port, also the link, and a script with designer code can ask for any name or read a raw `run` message (see Security, paths N and M); #1356, #1016, and #911 hold that isolation. A copy of a value in a form other than the exact text, the URL-encoded text, and the JSON-escaped text (Base64, a split, a case change). A check of the names in a `task-run` message. The agent guide topic of tasks (#952). The views of a status (#951, #1268). A secret of an end user (#950 D8).

## Decisions

### D1. The declared names go in the mark

The update subsystem copies `script.secrets` into the mark when the script declares secrets: `TaskMark.secrets?: readonly string[]`. A script with no secret gives a mark with no key, so the marks, the entries, and the tests of #949 and #1264 do not change. `TaskEntry` extends the mark, so the part `tasks` shows the names (names are not secret; the page already shows them). The parent reads the names from `request.mark.secrets` of the `run` that the runner gives.

### D2. The context and the types

`TaskServices` gets `secrets?: Readonly<Record<string, string>>` (default `{}`). `runTask` makes `context.secrets` a frozen object with exactly the names of `script.secrets` of the loaded script. When a declared name has no value in the services, `runTask` gives `{ error: SECRET_MISSING(name) }` and calls no handler. `update` defines and exports `SECRET_MISSING` (no Node.js API), and `construct-manager` imports it, so the text has one source. Thus `run.mjs` holds `update/src/run-task.ts`, and of it only `SECRET_MISSING`. `serveTasks` passes `secrets` of the message `run` to the services.

Types (`scripts`, signatures in Interfaces): `S extends string = never` is the last parameter of `TaskContext`, `TaskHandler`, `Task`, `task`, and `Script`. `Task` keeps the call signature of #949, and `S` goes into the type of the mark (`secrets?: readonly S[]`), so a `satisfies Handlers<...>` infers `S` from the contextual type. The runtime mark stays `{ timeLimit }`. For a sidecar with secrets, the generator writes `export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs, Secrets>`; a sidecar with no secret gives the text of `main`. The fixture `workbench-app/tests/fixtures/secrets/workbench/scripts/Generator.script.gen.ts` is written again.

### D3. The parent reads the store at each run

`TaskProcessOptions.readSecrets?: SecretReader`, with `SecretReader = (names) => Promise<Readonly<Record<string, string>>>` (the shape of `SecretStore.get`). With no option, the reader gives no value, so a task that declares a secret fails as missing. In `execute`, before the process starts and before `run`:

1. `names = request.mark.secrets ?? []`. With no name, no read.
2. `values = await readSecrets(names)`. A rejection ends the task with `{ error: errorText(error) }`. A `SecretStoreError` holds no value, and its text keeps the path of the store file: the designer guide and `README.txt` say that a store error shows the path in the task status. The read waits for no other task.
3. The first name in `names` with no value ends the task with `SECRET_MISSING(name)`. The first name whose value is not a well-formed string of at least 8 characters with no character in U+0000 to U+001F, U+007F to U+009F, U+2028, or U+2029 ends the task with `The secret "<name>" has no usable value.`, and no value of that read goes into the guard.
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

A new module `construct-manager/src/secret-guard.ts` (no export from the entries) holds `createSecretGuard()`. `startTaskProcess` makes one guard for each child it spawns, so a guard holds each value that this child got since its start: also a value of another task, and an old value after a replace. The guard keeps one entry for each value, with the name that comes first in the sorted order of the names, also when two names share one value. For each value it also keeps the URL-encoded form (`encodeURIComponent(value)`) and the JSON-escaped form (`JSON.stringify(value).slice(1, -1)`) when they differ from the value; a hit on a form names the secret of the value. The guard:

- `found(text)`: the name of the first value (in the sorted order of the names) that `text` holds in one of its forms, or `undefined`.
- `mask(text)`: replaces each form with `[secret <name>]`, the longest form first.
- `resultHolds(result)`: walks the result without recursion (an explicit stack): each key, each string, and `String(n)` of each number. Gives the name, or `undefined`. A cycle or a depth does not end the walk with a throw (a visited set; a node that is not a plain object or an array is skipped).
- `bytesHold(data)`: `Buffer.indexOf` of the UTF-8 bytes of each form.

`startTaskProcess` applies it to each message of the child before anything else. Each handler of a message of the child is total: a message that is not a plain object with a known `t`, and an outcome that is not a plain object, are dropped (row U) or give `{ error }`. A throw of the guard refuses the message with a fixed text and never leaves the listener (fail closed): a result gives `{ error: SECRET_GUARD_FAILED }`, a put or a get answers `error` with `The guard cannot check the bytes. The put is refused.` or `... The get is refused.`, and a progress message or a line is replaced with `[the guard failed]`. A `bytes-put` whose `base64` or `mediaType` is not a string answers `error` with `The put message is not valid. The put is refused.`, and a `bytes-get` whose `hash` is not a string answers `error` with `The get message is not valid. The get is refused.`; neither calls the byte service. When `add` throws in `execute`, the task ends with `{ error: SECRET_GUARD_FAILED }` and no `run` is sent.

- `done` with `result`: a found value gives the outcome `{ error: 'The task result holds the value of the secret "<name>". The result is refused.' }`.
- `done` with `error`: `mask(String(error))`.
- `progress`: `mask(typeof message === 'string' ? message : String(message))`, then the callback of the runner.
- `bytes-put`: data or media type holds a value: answer `error` `The put holds the value of the secret "<name>". The put is refused.`, and no call of `bytes.put`.
- `bytes-get`: the hash holds a value: answer `error` `The get holds the value of the secret "<name>". The get is refused.`
- each line: `mask(line)` before the warning filter passes it to `onLine`.

The reader step refuses a value with a line break or a line separator (D3), so a value is inside one line. The runner cuts a progress message to 200 characters after the mask, so a cut never leaves part of a value. The task process (`task-process-entry.ts`, and `construct.mjs --tasks` of a build) masks the text of an asynchronous error with a guard of its own before it cuts the text to 500 characters (`TEXT_LIMIT`), so a cut never leaves part of a value. A value has at least 8 characters, so a guard can refuse common text only for a short value; the store rule (#950 D4) is the mitigation. A JSON-escaped form differs from the value only for a value with `"` or `\`; an encoded form differs for a value with a character such as `+`, `/`, `=`, or a space.

### D6. A refused result in the record

The parent gives the refusal as the outcome `{ error }`. The runner of #949 sends `tasks/result` with that error and no `result`, so the record holds the refusal, the entry becomes `failed`, and no write applies. A rewind and a replay apply that input again and read no store (no task runs, #949). The terminal shows `the task <event> of <C> failed: The task result holds ...`.

### D7. Tests of real processes

Each new test of real processes runs on Node.js 24 and 26. A test that fetches from the fake service keeps the skip on Node.js 24 that the tests of #949 have; a task process on Node.js 24 has the full network, so the skip is a rule of #949 and not a missing network. Most paths use a task that needs no service: a task proves that it got a value with `{ note: value.toUpperCase() }` (D5 finds no exact text). The setup files of `product-build` and `command` set `WISHEM_SECRETS_FILE` to a temporary file for each test file, as `workbench-app` does, so no test reads the store of the user. Test values: `fake-key-5f2c`, `fake-key-7a91`, `fake-key-9b03`.

### D8. Page code reads names and no value (fact of the final review of #950)

The design keeps the fact: page code reads the names of the store and no value.

- The values go only from the parent to the task process (D3, `run`). No route, link message, input, part, or file gets one (D5, D6).
- The part `tasks` holds the names (D1), which the page already reads through `GET /@wishem/secrets`.
- A page can start a task (`update/send`), but the result, the error, the progress, and the bytes of the task go through the guard before the hub. The terminal lines are not sent to the page, and they are masked.
- Not covered: a task that sends its value over the network (Security, path N), and a script with designer code that asks for any name or reads a raw `run` message (Security, path M). The limit of D8 holds for the context of a task and for the code that follows the contract, not for code that attacks.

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
export const SECRET_MISSING: (name: string) => string // 'The secret "<name>" is not in the secret store.'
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
export const SECRET_GUARD_FAILED: string // 'The guard cannot check the task result. The result is refused.'; also when the guard cannot take the values (no run)
// SECRET_MISSING is imported from @thrashplay/wishem-update (one source)
// `guard` gets the `secrets` of each `run`
export const serveTasks: (load: (digest: string) => Promise<ScriptSet>, guard?: Pick<SecretGuard, 'add'>) => void
```

`@thrashplay/wishem-host-nodejs/secret-store`:

```ts
export const userSecretReader: (
  env?: NodeJS.ProcessEnv,
) => (names: readonly string[]) => Promise<Readonly<Record<string, string>>>
```

`@thrashplay/wishem-product-build` (`src/run/task-relay.ts`, not exported): `TaskRelayOptions` gets `readSecrets?: SecretReader`; `main.ts` passes `userSecretReader()`.

IPC: `run` to a task process is `{ t: 'run', task, request, secrets }`; design-record.md has a sample.

## Data Model

Modified: `TaskMark` (and so `TaskEntry`) gets `secrets?`; `TaskContext` gets `secrets`. New: `SecretReader` and `SecretGuard` (`add`, `found`, `mask`, `resultHolds`, `bytesHold`) in `construct-manager`. No persisted schema changes: the secret store keeps its form, and no file of a project gets a field. design-record.md has the class diagram.

## Sequence

The flow of one task with a declared secret: the runner calls `execute` of the parent; the parent reads the names of `mark.secrets` from the store (a missing name or a store error ends the task with the error text and no `run`); the parent sends `run { task, request, secrets }` to the task process; each `progress`, `done`, put, get, and line passes the guard (D5) before the hub or the terminal; the hub gets `tasks/result` with the result or with the error. design-record.md has the sequence diagram.

## C4 diagrams

Container level: two new relationships to the existing container "Secret store": from the Wishem command process and from the product process, each "Reads the secrets of a task [file system]". The workbench process keeps "Reads and writes the secrets [file system]". Component diagram of the workbench process: new relationships from the script host and from the launcher to the secret store, with the same label. The rows of the product process, the command process, the task processes, the script host, and the launcher say that only the parent reads the store and applies the secret guard. The package view does not change. design-record.md has the container diagram after the change.

## Examples

Workbench terminal of the test guide:

```text
wishem: the task shout of c_7a1b… failed: The secret "fake-image" is not in the secret store.
wishem: the task leak of c_7a1b… failed: The task result holds the value of the secret "fake-image". The result is refused.
wishem: scripts: key [secret fake-image]
wishem: the task noisy of c_7a1b… failed: The service refused [secret fake-image].
```

A product build on a computer whose store has no key: `wishem: the task shout of c_8b9c… failed: The secret "fake-image" is not in the secret store.` design-record.md has the full sessions and the records of `leak` and `noisy`.

## Security

Each path by which a value can leave a task process, and its test. "TP" is `construct-manager/src/task-process.secrets.test.ts` (a real task process, Node.js 24 and 26).

| Path                                                                           | Guard                                   | Test                                     |
| ------------------------------------------------------------------------------ | --------------------------------------- | ---------------------------------------- |
| R. `done.result` (keys, strings, numbers, `through`, encoded forms)            | refused (D5)                            | TP; guide step 5; `main.secrets.test.ts` |
| E. `done.error`                                                                | masked                                  | TP; guide step 6                         |
| P. `progress`, also a value that is not a string                               | `String`, then masked                   | TP; guide step 6                         |
| B. `bytes-put` data and media type                                             | refused; no write, no `bytes/add`       | TP; guide step 7                         |
| G. `bytes-get` hash                                                            | refused; the store gets no hash         | TP                                       |
| L. output lines, also an asynchronous error of a script                        | masked                                  | TP; guide step 6                         |
| X. a value of an earlier task or an old value in a global                      | the guard of the child holds each value | TP; guide step 8                         |
| U. a message of an unknown type, of a closed task, or not a plain object       | dropped; each handler is total (D5)     | TP (forged `done` with `outcome: null`)  |
| C. exit code and signal                                                        | the text of the end holds no child text | #949 tests (`task-process.test.ts`)      |
| F. a file, a variable, a child process, a worker thread                        | the permission model (#949)             | #949 tests (permission tests)            |
| N. the network of a task (Node.js 24 full, Node.js 26 `--allow-net`), the link | not guarded (Non-Goals)                 | none; #1356, #1016                       |
| M. a forged `task-run` name, a raw `run` message read by a script              | not guarded (no name check)             | none; #1356, #1016                       |

The values are only in the memory of the parent, in the `run` message, and in the task process. The terminal, the record, the joined state, and the project hold none (guide step 10). Path M also means that a product build reads any name of the store of the user who runs it, also a key that the user keeps for a different product.

## Failure Modes

| Failure                                                             | Behavior                                                                         | Recovery                        |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------- |
| A declared secret is missing                                        | task `failed` with `The secret "<name>" is not in the secret store.`; no run     | add the key; send again         |
| The store file is not correct or cannot be read                     | task `failed` with the text of `SecretStoreError`; no value                      | correct the file                |
| `WISHEM_SECRETS_FILE` is relative (build, command)                  | the task fails with the text; the start does not change                          | correct the variable            |
| A result holds a value                                              | refused; entry `failed`; no write                                                | correct the script              |
| A put or a get holds a value                                        | the promise rejects in the task; the task can catch it                           | correct the script              |
| The store changes between two runs                                  | the second run gets the new value                                                | none needed                     |
| Two workbench processes change the store                            | as #950: the last rename wins; a run reads the file at its time                  | set the key again               |
| A stop during the read of the store                                 | the task ends with the error of a stop; no `run`                                 | none needed                     |
| A reader gives a value that is not a string of 8 or more characters | task `failed` with `The secret "<name>" has no usable value.`; no run            | correct the reader or the store |
| The guard throws, or a message of the child is not a plain object   | the message is refused or dropped with a fixed text; the listener does not throw | none needed                     |

A read of the store changes nothing, so it is idempotent. A task is not idempotent (#949); a refused result calls no service again.

## Migration Plan

No migration. A mark of a script with no secret is as on `main`. A generated file with no secret is as on `main`. A generated file with secrets gets a new `Handlers` line: `generate` writes it again, and `generate --check` reports it as `not-current` until then.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                          |
| -------------------------------------- | -------------------- | ----- | ------------------------------------------------------------ |
| `@thrashplay/wishem-scripts`           | private              | minor | `S` on the task types, `TaskContext.secrets`, `Handlers`     |
| `@thrashplay/wishem-update`            | private              | minor | `TaskMark.secrets`, `TaskServices.secrets`, `SECRET_MISSING` |
| `@thrashplay/wishem-construct-manager` | private              | minor | the secret guard, `readSecrets`, script host, launcher       |
| `@thrashplay/wishem-host-nodejs`       | private              | minor | `userSecretReader`                                           |
| `@thrashplay/wishem-product-build`     | private              | minor | `run.mjs` reads the store of the user; `README.txt`          |
| `@thrashplay/wishem-command`           | private              | minor | `wishem start` gives the store of the user to the launcher   |
| `@thrashplay/wishem-workbench-app`     | private              | minor | `start.ts` wiring; guide test                                |
| `@thrashplay/wishem-docs-check`        | private              | patch | the architecture document                                    |

No published package changes. A dependents changeset lists each other dependent in the dependency graph (`@thrashplay/wishem`, `agent`, and the others that the graph gives at Task 5).

## The test guide

The expected results are the results after the change. On `main`, a task has no `context.secrets`, so the steps cannot run there. The fixture `workbench-app/tests/fixtures/task-secrets/` holds:

- `workbench/`: the type `Keyed` (fields `service` text, `note` text with the value `none`, `image` bytes) and one entity; the script `Keyed` with `"secrets": ["fake-image"]` and the tasks `shout` (returns `{ note: secrets['fake-image'].toUpperCase() }`), `leak` (returns `{ note: secrets['fake-image'] }`), `noisy` (calls `progress('Using ' + key)`, waits 1.5 s, `console.log('key', key)`, then throws `Error('The service refused ' + key + '.')`), `put` (puts the bytes of the key as `text/plain`), `generate` (posts to `service` with `authorization: Bearer <key>` and puts the PNG), and `stash` (keeps the key in `globalThis.wishemStash`); the type `Plain` with one entity and a view with a button for `recall`; the script `Plain` (no secret) with the task `recall` (returns `{ note: String(globalThis.wishemStash) }`). A view `Keyed.tsx` has one button for each task.
- `product/`: the type `Shot` and one entity with a `Shot` component in `product/model/state.json`; the script `Shot` with `"secrets": ["fake-image"]` and the tasks `shout` and `leak` as above; the views `product/views/Shot.tsx` (one button for each task) and `Shot.view.json`.

1. Run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c pnpm --filter @thrashplay/wishem-workbench-app exec wishem-fake-image-service --log /tmp/w1272/fake.log`. It prints `fake-image-service: listening at http://127.0.0.1:<port>`.
2. Copy the fixture to `/tmp/w1272/project`. Run `WISHEM_SECRETS_FILE=/tmp/w1272/store/secrets.json node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/w1272/project/workbench/model --scripts /tmp/w1272/project/workbench/scripts --views /tmp/w1272/project/workbench/views --product /tmp/w1272/project/product/model --product-scripts /tmp/w1272/project/product/scripts --product-views /tmp/w1272/project/product/views`. The terminal shows `wishem: secret store at /tmp/w1272/store/secrets.json`.
3. Click `shout`. The terminal shows `wishem: the task shout of <K> failed: The secret "fake-image" is not in the secret store.` The panel of `Keyed` shows `Needs a key`.
4. Type `fake-key-5f2c` in `Key of fake-image` and press `Save key`. Click `shout`. The terminal shows `... started` and `... ended`. `note` is `FAKE-KEY-5F2C`. The entry of `<K>` in the part `tasks` holds `secrets` `["fake-image"]`. On Node.js 26: set `service` to the URL of step 1 and click `generate`; the view shows the PNG, and `/tmp/w1272/fake.log` has one line with the status 200.
5. Click `leak`. The terminal shows `... failed: The task result holds the value of the secret "fake-image". The result is refused.` `note` stays `FAKE-KEY-5F2C`.
6. Click `noisy`. While it works, the part `tasks` shows the progress `Using [secret fake-image]`. The terminal shows `wishem: scripts: key [secret fake-image]` and `... failed: The service refused [secret fake-image].`
7. Click `put`. The terminal shows `... failed: The put holds the value of the secret "fake-image". The put is refused.` `ls /tmp/w1272/project/workbench/model/.wishem/blobs` shows no new file.
8. Click `stash`, then `recall` of `Plain`. The terminal shows `the task recall of <P> failed: The task result holds the value of the secret "fake-image". The result is refused.`
9. In `Settings`, replace `fake-image` with `fake-key-7a91`. Click `shout`. `note` is `FAKE-KEY-7A91`. In the stage, start the product construct and click `shout` of `Shot`: its `note` is `FAKE-KEY-7A91`; click `leak` of `Shot`: the terminal shows the refusal line for `Shot`.
10. Stop the workbench with Ctrl+C. `grep -r fake-key /tmp/w1272/project` prints nothing, and the terminal output holds no `fake-key`.
11. Write `/tmp/w1272/project/pnpm-workspace.yaml` with the text `packages:\n  - workbench\n  - product\n`, and `/tmp/w1272/project/product/package.json` with `{"name":"product","private":true}`. `wishem build` needs these two files of a project. Copy the store to `/tmp/w1272/store2/secrets.json` with only `{"version":1,"secrets":{}}`. Build the product in `/tmp/w1272/project` with `wishem build`, and run `WISHEM_SECRETS_FILE=/tmp/w1272/store2/secrets.json node run.mjs` in the build. Through the page or the link, send `shout`: the terminal shows `... failed: The secret "fake-image" is not in the secret store.` Run it again with `WISHEM_SECRETS_FILE=/tmp/w1272/store/secrets.json`: `note` becomes `FAKE-KEY-7A91`, and `grep -r fake-key <build folder>` prints nothing.

Automated tests (Tasks 4 and 5 give the limits):

- `workbench-app/src/start.task-secrets.guide.test.ts` does steps 2 to 10 through the link and the routes with real processes, the in-process fake service, `--port 0 --hub-port 0`, and its own store file. Step 4 with `generate` skips on Node.js 24. Step 6 reads the progress while the task waits (the hold point is the `tasks/progress` input). Step 10 checks that `hub.record()`, `hub.read()`, the record of `play`, each file under the project copy, and each log line hold neither `fake-key-5f2c` nor `fake-key-7a91`. A last part rewinds the workbench to the input before the mark of the first `shout`: `note` is `none`, no task starts, and a new hub (`recordedLibrary`) replays the `failed` entry of `leak` with the refusal text. A replay and a rewind of a refusal run no executor: that test is in `update` (`tasks.secrets.test.ts`, Task 1).
- `product-build/src/run/main.secrets.test.ts` does step 11 with real `run.mjs` (Node.js 24 and 26, `WISHEM_TEST_NODES`) and the fixture product `task-secrets` of `product-build`.
- Steps 1 to 4 of the panel are the steps of #950; `tests/secrets.guide.spec.ts` does not change. No new e2e port.

## Other work and open bugs

design-record.md has the full list. In short:

- #1264 (PR #1347) and #951 share the mark site, `part.ts`, `run-task.ts`, `task-runner.ts`, `task-process-support.ts`, `start.ts`, and the docs. This change rebases onto #1347 and keeps both sides; the guard runs before the cycle check of #1264.
- #952 owns `agent/guide/`. Task 5.3 updates `agent/guide/pixellab.md` and the guide topic of tasks when #952 merged first; otherwise the lead tells #952.
- #1356 holds the follow-up for paths N and M (the network of a task process on Node.js 24 and 26, a forged `task-run`, a raw `run` message, the scope of a store); #1016 and #911 hold the isolation.
- Open bugs on the same files (#1350, #1174, #1303, #1304, #1188, #1222, #1063, #1039, #1308, #1309, #1317, #1058, #941): this change fixes none; its tests follow the rules that they gave.

## Risks / Trade-offs

- [A value in a form other than the exact, URL-encoded, and JSON-escaped text passes the guard] → The guard is for accidental leaks (#950 D7). The designer guide says so.
- [A distributed build can read any name of the store of the end user, also a key for a different product] → Path M. #1356 holds the later decision on a store scope for each product.
- [A short value can refuse a result with common text] → A value has at least 8 characters (#950 D4).
- [A task with the network can send a value anywhere] → Out of scope (Non-Goals); #1356 and #1016.
- [The part `tasks` shows the declared names] → The page already shows the names (#950).
