# Design

See `proposal.md` for the reason.

## Context

These facts are on `main` after #952 and #1272. The apply starts only when both are on `main`.

- `AMBIENT_SCRIPT` (`agent/src/check/host.ts`) declares `console` and the web globals of #952: `fetch`, `RequestInit`, `Response`, `Headers`, `AbortController`, `AbortSignal`, `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `atob`, and `btoa`. The libs are the script libs of `host.ts`, and `types` is `[]`.
- `problemOf` in `agent/src/check/check-program.ts` makes one `CodeProblem` from each diagnostic of TypeScript, with the code `TS<n>`.
- `TaskContext<E, R, S>` (`scripts/src/task.ts`) has the lookups, `event`, `self`, `ref`, `bytes`, `secrets` (#1272), `signal`, and `progress`. `TaskSignal` is the global `AbortSignal` when the project declares it.
- `runTask` (`update/src/run-task.ts`) builds the frozen context from `TaskServices` (`bytes`, `signal`, `progress`, and the secrets of #1272). Only `task-process-child.ts` of `construct-manager` calls it. The task process of a build runs the same child code.
- The signal of a task aborts at a stop, at the time limit, and after a rewind that ends the run (spec `wishem/update/tasks`). On `main`, a request of a task aborts only when the task gives this signal to the global `fetch`.
- The hosts at run time. The workbench script process has no `--allow-net`, so the global `fetch` fails with `ERR_ACCESS_DENIED` on Node.js 26. A product construct process, the construct process of a build, and each task process get `--allow-net` on Node.js 25 or later. On Node.js 24 no process has a network limit. Top-level code of a script runs at each load in each of these processes, also in a task process.
- The topic `tasks` (#952) says that the check does not refuse a global `fetch` outside a task, and gives what each host does. Its example calls the global `fetch` with the `signal` of the context.
- Five fixtures call the global `fetch` in a task: `construct-manager/src/fixtures/tasks/Widget.ts`, `product-build/src/run/fixtures/task-scripts/Image.ts`, and `workbench-app/tests/fixtures/` `chains/scripts/Stage.ts`, `tasks/product/scripts/Shot.ts`, `tasks/workbench/scripts/Generator.ts`. The calls file `workbench-app/tests/fixtures/task-tools/write-1.json` (#952) gives the check two task scripts that call the global `fetch`.

## Goals / Non-Goals

**Goals:** only a task reaches the network in code that passes the check, and each request of a task stops with the task.

**Non-Goals:**

- A refusal of the global `fetch` at run time. It needs #911 and #1356 (see D4).
- #1364 (Bug): the check accepts APIs that Node.js 24 does not have. This change does not touch the lib.
- The text of `context.secrets` and the PixelLab topic (#1358).
- A list of hosts that a task can reach, and a guard of a secret in a request (#1356).

## Decisions

### D1. The network is a capability of the context of a task

The context of a task gets `fetch`. The check of a script declares no global `fetch`. So the types refuse a call in a pure handler, in top-level code, and in a helper that does not get `fetch` from a task. The marker issue #948 gives the context as "named groups of capabilities. More groups can be added later", and `fetch` is one more capability of that kind.

Alternatives:

1. **A rule of the check that finds `fetch` outside the function of `task(...)`.** Rejected: it reads the text, not the types. A helper file of the folder that a task calls cannot use `fetch`, and an alias (`const f = fetch`) needs its own case.
2. **Text only (the state after #952).** Rejected: the check then accepts code whose result changes with the host and with a replay.
3. **A host rule in this change** (each host removes the global `fetch` before it loads scripts). Rejected for this change: a script can get the function back in many ways, and #911 gives the permission model of Node.js 26 for this (D4).

On-path: #1356 can later move the request of `context.fetch` to the parent of the task process (a task process with no `--allow-net`, and a check of the secret values in each request). No script then changes.

### D2. The fetch of the context

`runTask` makes `context.fetch(input, init?)` from `services.fetch`, the raw `fetch` of the process.

- It calls `services.fetch(input, { ...init, signal })`. `signal` is the signal of the task when `init.signal` has no value, and `AbortSignal.any([taskSignal, init.signal])` when it has one. So a stop, the time limit, and a rewind abort each request, and the signal of the call can abort its request earlier.
- When the handler settles (resolve or reject), `runTask` sets the context to ended. A later call rejects with `Error('The task ended, so it cannot use the network.')` and does not call `services.fetch`. Reason: the record holds the result of the task, and a request after it is not part of any result.
- The response is the response of the process. A failed request rejects as the global `fetch` does, and the task fails with the text of the error (no change).
- `task-process-child.ts` gives `fetch: globalThis.fetch` in the services. A test gives a fake function.
- `update` stays free of Node.js APIs: `AbortSignal.any` is a web global.

### D3. The check refuses a global fetch

`AMBIENT_SCRIPT` loses `declare function fetch` and `interface RequestInit`. The other declarations of #952 stay, and the test of #952 that runs each declared name in a task process stays (`task-globals.process.test.ts`). Its expected names lose `fetch` and `RequestInit`.

In `problemOf`, a diagnostic gets the message below when its span in the file is the text `fetch` and its code is 2304 or 2552 (`Cannot find name`; 2552 when a similar name is in scope), 2339 or 2551 (`Property does not exist`; 2551 when a similar member exists), or 7017 (no index signature on `typeof globalThis`):

```text
fetch is not a global of a script. A task uses the network with the fetch of its context: task(async (props, { fetch }) => ...).
```

The code, the file, the line, and the column stay. `globalThis.fetch` gives TS7017 at `fetch`. A `context.fetch` in a pure handler gives TS2339 at `fetch` with this text, which is correct for it. A local name `fetch` gives no diagnostic, so it keeps its meaning. The check of a view does not change.

Stopping rule for a global `fetch` that the rewrite misses: these forms each give the text, and no other form is in scope: `fetch(...)`, `fetch(...)` with a similar name in scope, `globalThis.fetch`, `context.fetch` in a pure handler, and `const { fetch } = globalThis`.

### D4. What of #1365 needs other changes

- In a product construct process and the construct process of a build, the global `fetch` of a script on the disk still sends a request. #911 runs each product script in a script process with no `--allow-net`, and makes Node.js 26 the minimum for a build. After #911, Node.js 26 refuses the call outside a task process.
- In a task process, top-level code and a detached call of the global `fetch` still have the network. #1356 (under #1016) decides if a task process loses `--allow-net`. With D1, the request of `context.fetch` can then go through the parent.
- The plan of #911 (draft pull request #961) needs no change for D1 to D3. Its rows for the network of a product script process stay true.

## Interfaces

`@thrashplay/wishem-scripts` (`scripts/src/task.ts`, exported from the root entry):

```ts
/** The instance type of the global `Name` when the project declares it, else `F`. */
type GlobalInstance<Name extends string, F> = typeof globalThis extends { [K in Name]: { prototype: infer I } } ? I : F

export type TaskResponse = GlobalInstance<
  'Response',
  {
    readonly ok: boolean
    readonly status: number
    readonly statusText: string
    readonly url: string
    arrayBuffer(): Promise<ArrayBuffer>
    json(): Promise<unknown>
    text(): Promise<string>
  }
>

export interface TaskRequestInit {
  readonly method?: string
  readonly headers?: Readonly<Record<string, string>> | [string, string][]
  readonly body?: string | Uint8Array | GlobalInstance<'URLSearchParams', never>
  /** Aborts the request. The signal of the task also aborts it. */
  readonly signal?: TaskSignal
}

export type TaskFetch = (input: string | GlobalInstance<'URL', never>, init?: TaskRequestInit) => Promise<TaskResponse>

export interface TaskContext<E, R, S> {
  // the members of main, and:
  /** Sends an HTTP request. A stop, the time limit, and a rewind abort it. Rejects after the task ends. */
  readonly fetch: TaskFetch
}
```

`@thrashplay/wishem-update` (`update/src/run-task.ts`):

```ts
export interface TaskServices {
  // the members of main, and:
  /** The raw fetch of the process. `runTask` adds the signal of the task. */
  fetch: TaskFetch
}

export const TASK_ENDED = 'The task ended, so it cannot use the network.'
```

`@thrashplay/wishem-agent` (`agent/src/check/host.ts`): `AMBIENT_SCRIPT` with no `fetch` and no `RequestInit`. `agent/src/check/check-program.ts`: `export const GLOBAL_FETCH_PROBLEM: string` with the text of D3.

## Data Model

Modified: `TaskContext` (new member `fetch`) and `TaskServices` (new member `fetch`). New: `TaskFetch`, `TaskRequestInit`, `TaskResponse`.

```mermaid
classDiagram
  class TaskContext {
    event
    self
    ref(name)
    bytes TaskBytes
    secrets
    fetch TaskFetch
    signal TaskSignal
    progress(message)
  }
  class TaskFetch {
    (input, init?) Promise~TaskResponse~
  }
  class TaskRequestInit {
    method
    headers
    body
    signal TaskSignal
  }
  class TaskServices {
    bytes
    fetch TaskFetch
    signal
    progress
  }
  TaskContext --> TaskFetch
  TaskFetch --> TaskRequestInit
  TaskServices --> TaskFetch : raw fetch of the process
```

## The flow

```mermaid
sequenceDiagram
  participant Child as task process (runTask)
  participant Handler as task handler
  participant Service as HTTP service
  participant Parent as parent (task runner)
  Child->>Handler: handler(props, context)
  Handler->>Child: context.fetch(url, init)
  Child->>Service: request, signal = task signal (+ init.signal)
  alt the service answers
    Service-->>Handler: response
    Handler-->>Child: writes
    Child-->>Parent: done { result }
  else tasks/stop, time limit, or rewind
    Parent->>Child: stop
    Child->>Service: abort (the client closes)
    Handler-->>Child: rejects (AbortError)
    Child-->>Parent: done { error }
  end
  Note over Child: after the handler settles, context.fetch rejects with TASK_ENDED and sends nothing
```

## Failure Modes

| Failure                                       | Behavior                                                                              | Recovery                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------- |
| The service does not answer                   | The time limit aborts the request; the task is `failed` with the text of the limit    | Send the event again            |
| A stop or a rewind while a request waits      | The request aborts; the service sees a closed client; no write                        | None needed                     |
| The signal of the call aborts                 | The call rejects; the task fails or continues as its code says; the task signal stays | The code of the task            |
| The network is refused (Node.js 26, no net)   | The call rejects; the task is `failed` with the error                                 | The host, see D4                |
| A call after the end of the task              | Rejects with `TASK_ENDED`; no request                                                 | Make the call before the return |
| Code that is not a task uses the global fetch | The check refuses it (D3); a script on the disk runs as on `main` (D4)                | Use `context.fetch` in a task   |

A request is not idempotent in general. A replay sends no request: the record holds the task result (no change). A second request comes only from a new event.

## Examples

```text
wishem: call 2 checkScript: ok {"passes":false,"problems":[{"file":"Fetcher.ts","line":3,"column":37,"message":"fetch is not a global of a script. A task uses the network with the fetch of its context: task(async (props, { fetch }) => ...).","code":"TS2304"}],"more":0,"warnings":[]}
wishem: call 5 checkScript: ok {"passes":true,"problems":[],"more":0,"warnings":[],...}
```

```ts
import { task } from '@thrashplay/wishem-scripts'
import type { TaskFetch } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Fetcher.script.gen.js'

const ask = async (fetch: TaskFetch, service: string): Promise<Uint8Array> => {
  const response = await fetch(service, { method: 'POST', body: '{}' })
  if (!response.ok) {
    throw new Error(`The service answered ${String(response.status)}.`)
  }
  return new Uint8Array(await response.arrayBuffer())
}

export default {
  start: task(async ({ service }, { fetch, bytes }) => ({
    image: await bytes.put(await ask(fetch, service ?? ''), 'image/png'),
  })),
} satisfies Handlers
```

## Package Impact

| Package                                | Private | Bump  | Why                                                                     |
| -------------------------------------- | ------- | ----- | ----------------------------------------------------------------------- |
| `@thrashplay/wishem-scripts`           | yes     | minor | `TaskFetch`, `TaskRequestInit`, `TaskResponse`, and `TaskContext.fetch` |
| `@thrashplay/wishem-update`            | yes     | minor | `TaskServices.fetch`, the join of the signals, and `TASK_ENDED`         |
| `@thrashplay/wishem-construct-manager` | yes     | minor | the task process gives the `fetch` of the process; the fixture          |
| `@thrashplay/wishem-agent`             | yes     | minor | the check refuses a global `fetch`; the topics `tasks` and `script-api` |
| `@thrashplay/wishem-product-build`     | yes     | patch | the fixture `Image.ts`; its task process runs the new context           |
| `@thrashplay/wishem-command`           | yes     | patch | `wishem start` runs tasks with the new context                          |
| `@thrashplay/wishem-workbench-app`     | yes     | patch | the fixtures and the test of the test guide                             |
| `@thrashplay/wishem`                   | yes     | patch | the installed workbench ships the packages above                        |

No published package changes. The gate runner adds each other dependent that `check-change.mjs` names.

## Migration Plan

A script that the agent wrote with the global `fetch` fails its next check. The agent changes it to `context.fetch`. A script on the disk runs as on `main`. No data changes.

## Risks / Trade-offs

- [The agent writes the global `fetch` from habit] → The problem text names the fix, and the topic `tasks` gives `context.fetch` in its example.
- [`TaskResponse` in a project with no global `Response`] → The fallback type has the members that the check knows.
- [`AbortSignal.any` holds the task signal] → The task process does not abort the signal of a task that ends normally. `AbortSignal.any` keeps only weak references, so no listener stays after the run.

## The test guide

The expected results are the results after the change. On `main` with #952, the calls 2 to 4 of step 2 give `"passes":true`. Make one folder with `mktemp -d` and call it `$W`; use `$W` in each step.

1. Run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log "$W/service.log"`. It prints `fake-image-service: listening at <URL>`. Copy `workbench-app/tests/fixtures/script-network/` to `$W/calls`, and put `<URL>/v2/create-image-pixen` in place of `<SERVICE>` in `write-1.json`.
2. Run `WISHEM_SECRETS_FILE="$W/secrets.json" pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/call-tools.ts --model "$W/wb" --scripts "$W/wbs" --product "$W/product" --calls "$W/calls/write-1.json" --no-view-types` with `$W/wb` a copy of `script-network/wb/`, `$W/wbs` an empty folder, and `$W/product` a copy of `sample-product/model`. The lines show: call 1 `addComponentType` `Fetcher` ok; call 2 `checkScript` of a pure handler `generate` that calls `fetch` gives `"passes":false` with one problem: the text of D3 and `"code":"TS2304"`; call 3 `checkScript` with top-level `await fetch(...)` gives the same text and `TS2304`; call 4 `checkScript` of a task that calls `globalThis.fetch` gives the same text and `"code":"TS7017"`; call 5 `checkScript` of the task of "Examples" (a `start` task with the helper `ask`) gives `"passes":true`; call 6 `writeScript` of that task ok. The task of calls 5 and 6 has `service ?? '<SERVICE>'` in place of `service ?? ''`, because the entity of step 3 has no value of `service`. Wait until the terminal shows the reload line of `Fetcher`. Then stop with Ctrl+C. The service got no request, so `$W/service.log` does not exist.
3. Put the ID of `Fetcher` (call 1) in place of `<FETCHER>` in `$W/calls/write-2.json`. Run the command of step 2 with `--calls "$W/calls/write-2.json"`. Call 1 `addEntity` is ok. The terminal shows `wishem: the task start of <component> failed: The service answered 401.` `$W/service.log` has one line, with `"auth":"missing"` and `"status":401`.
4. Stop the workbench and the service. `grep -r fake-key "$W/wbs" "$W/wb"` prints nothing.

Automated tests: `workbench-app/src/start.script-network.guide.test.ts` does steps 1 to 4 with the same calls files (Task 3). The stop of a request is in `construct-manager/src/task-process.fetch.test.ts` (Task 1), and step 6 of `start.tasks.guide.test.ts` covers it in the workbench with the fixture `Generator.ts`, which gives no `signal` to `fetch` after Task 1.

## Other work and open bugs

- #952 (branch `952-task-guide`) adds `AMBIENT_SCRIPT`, the topic `tasks`, and `task-tools/write-1.json`. #1365 changes them. The deltas of `wishem/agent/code-check` and `wishem/agent/guide` modify requirements that #952 adds: copy them again from `main` before the apply and before the archive.
- #1272 (branch `1272-task-secrets`, in work) changes `scripts/src/task.ts`, `update/src/run-task.ts`, `construct-manager/src/task-process-child.ts`, and the `TaskServices` of the secrets. Add `fetch` next to its members.
- #1358 changes the topic `tasks` (secrets, status, chains) and `agent/guide/pixellab.md`. Its example of a call must use `context.fetch`.
- #1258 (the topic of generators) and #1268 write task scripts: they use `context.fetch`.
- #911 (draft #961) and #1356 hold the refusal at run time (D4).
- Open bugs on the same files: #1364 (branch `1364-node24-apis`; the check accepts APIs that Node.js 24 does not have). It changes `compilerOptions('script')` in `host.ts` and adds one rule line to `guide/script-api.md`. If it merges first, rebase onto it. D3 changes only `AMBIENT_SCRIPT` and `problemOf`, so the meanings do not conflict. This change does not fix #1364. No other open `Bug` issue touches these files.
