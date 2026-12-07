# Design

## Context

See proposal.md for the reason. Facts of `main` (1dc95f4d) that shape the design:

- `checkRules` (`agent/src/check/rules.ts`) gives `Import only types of "<package>": use import type.` for each value import of a package of `TYPE_PACKAGES`. A task script needs `import { task } from '@thrashplay/wishem-scripts'`. At run time, the import hook of `scripts/src/scripts-import-hook.ts` gives that exact specifier to each file that a load of a scripts folder imports, in the workbench, in a product construct, and in a task process. A product build bundles it.
- `AMBIENT_SCRIPT` (`agent/src/check/host.ts`) declares only `console`. The lib is `lib.esnext.d.ts`, and `types` is `[]`. So `fetch` gives TS2304, and `Buffer` gives TS2591.
- `TaskSignal` (`scripts/src/task.ts`) is the global `AbortSignal` when the program declares it, else `{ readonly aborted: boolean }`.
- A task runs in a task process (`construct-manager`, `startTaskProcess`) with `--permission`, read paths only, and `--allow-net` on Node.js 25 or later. The workbench script process has no network on Node.js 26. On Node.js 24 no process has a network limit (#1356).
- `parseSecretNames` (`scripts/src/secret-names.ts`) refuses a list of 0 or more than 16 names, a bad name, and a name two times. `scriptSidecarTypes` gives each such problem to the check as a problem of the sidecar file.
- `argumentSidecar` (`agent/src/tools/code-state.ts`) keeps each key of the sidecar of the state except `props`, so `secrets` of the state stays today.
- The context of a task has no group `secrets`. #1272 adds it.
- A missing key is added in the panel of the component type (the field `Key of <name>` and the button `Save key`). The panel `Settings` only replaces and removes a key.

## Goals / Non-Goals

**Goals:** the agent can check and write a task script, declare its secrets, and learn from the guide what `main` does with a task.

**Non-Goals:**

- #1358 (blocked by #1272, #951, #1264): `context.secrets` and the guard text, the status in a view (`wishem.task`, `stopTask`, `taskOf`), out of date, `changed` from a task result and the path, `agent/guide/pixellab.md`, and the test guide in which the agent makes a task component from the wish box (Playwright, port, real-model step).
- A change of the permissions of a process. The globals are types for the check only. #1356 holds the network of a task.
- An image service.

## Decisions

### D1. The value `task` is the one value of `@thrashplay/wishem-scripts`

For a script, a site of `@thrashplay/wishem-scripts` passes when it is an `ImportDeclaration` with an import clause, no default name, `NamedImports`, at least one item, and each item is `isTypeOnly` or has the imported name (`propertyName ?? name`) `task`. A type-only declaration (`import type`) passes as today. Each other value site gives `Import only types and the value "task" of "@thrashplay/wishem-scripts".` at the specifier, one time for each site. The rule for `@thrashplay/wishem-renderer-react` in a view does not change. `checkRules` needs the `ImportDeclaration` node in `Site`, so `Site` gets the optional `declaration`.

Alternatives (design-record.md): permit each value of the package; a separate import path for `task`.

### D2. The web globals of a task, for each script

`AMBIENT_SCRIPT` gets the declarations of the Interfaces section, for each script of each target (ruling of the lead). The declarations are a hand-written subset: only members that a task needs and that Node.js 24 and 26 both have. `AbortSignal` is a declared `var` with a `prototype`, so `TaskSignal` becomes that interface and the `signal` of a task fits `fetch`. No `Blob`, `FormData`, `ReadableStream`, `Request`, timer, or Node.js global is declared, so `Response` has no `body`, `blob()`, or `formData()`.

The guide states the rule: only a task uses the network. A handler is synchronous, so a handler that starts a `fetch` starts asynchronous work, which `script-api` already forbids.

### D3. The test of the globals reads the declaration text

`agent/src/check/task-globals.process.test.ts` parses `AMBIENT_SCRIPT` with the TypeScript compiler API: each `declare var`, `declare const`, and `declare function` name is a global, and each member of an `interface` whose name is a declared `var` is a member of its `prototype`; each member of the type of the `var` (for example `AbortSignal.timeout`) is a static member. It writes a temporary scripts folder with one task script, starts `startTaskProcess` of `@thrashplay/wishem-construct-manager/task-process`, and runs the task. The task returns `{ missing: [...] }`: each name whose `typeof globalThis[name]` is `undefined`, and each member that `in` does not find. The test expects `[]`. It runs on Node.js 24 and 26. `agent` gets the development dependency `@thrashplay/wishem-construct-manager`.

### D4. `sidecar.secrets` of `checkScript` and `writeScript`

The script tools take `sidecar.secrets?: string[]`. `checkView` and `writeView` keep the schema of today. `argumentSidecar` gets the argument: with `secrets` of length 0 it drops the key, with names it sets the key to a copy of the list, with no `secrets` it keeps the key of the state. The check and the write use this one object (D4 of #1015 stays: the check gets the sidecar that the write writes). The order of the written sidecar is `componentType`, `props`, the other keys with `secrets`, `wish`, `wishCode`. The rules of a name are the rules of the load: the schema takes any list of strings, and the check gives the problem of `parseSecretNames` for the sidecar file. A refused list writes nothing.

### D5. The topic `tasks` describes `main`

The topic gives only what `main` does when this change applies. It says that the context has no group `secrets`. #1358 replaces that sentence when #1272 is on `main`, and adds the sections of #951 and #1264. So no text of this change describes behavior that is not on `main`. The system prompt tells the agent to ask the designer to add the key in the panel of the component type (`Key of <name>`, `Save key`), because `main` adds a missing key there, not in `Settings`. `Settings` replaces and removes a key.

### D6. The example of the topic

The `ts` example of `tasks` uses `const script: Script<Props, 'generate'> = { generate: task(async (props, context) => ...) }` with no type argument of `task`. The probe of the earlier planner (design-record.md) found that `task<Props>(...)` for a custom event does not fit (`E` defaults to `ScriptEvent`), and that the form with no type argument passes with the generated `Handlers<'generate'>`. If the check refuses the `Script` form, the implementer uses `satisfies Script<Props, 'generate'>` and reports it.

## Interfaces

`@thrashplay/wishem-agent`, `src/check/host.ts` (the added part of `AMBIENT_SCRIPT`, shape only):

```ts
interface Headers {
  get(name: string): string | null
  has(name: string): boolean
  set(name: string, value: string): void
  append(name: string, value: string): void
  forEach(callback: (value: string, name: string) => void): void
}
declare var Headers: { prototype: Headers; new (init?: Record<string, string> | [string, string][]): Headers }
interface AbortSignal {
  readonly aborted: boolean
  readonly reason: unknown
  throwIfAborted(): void
}
declare var AbortSignal: {
  prototype: AbortSignal
  timeout(ms: number): AbortSignal
  any(signals: AbortSignal[]): AbortSignal
}
interface AbortController {
  readonly signal: AbortSignal
  abort(reason?: unknown): void
}
declare var AbortController: { prototype: AbortController; new (): AbortController }
interface Response {
  readonly ok: boolean
  readonly status: number
  readonly statusText: string
  readonly headers: Headers
  readonly url: string
  arrayBuffer(): Promise<ArrayBuffer>
  json(): Promise<unknown>
  text(): Promise<string>
}
declare var Response: { prototype: Response }
interface RequestInit {
  method?: string
  headers?: Headers | Record<string, string> | [string, string][]
  body?: string | Uint8Array | URLSearchParams
  signal?: AbortSignal | null
}
declare function fetch(input: string | URL, init?: RequestInit): Promise<Response>
// URL (href, origin, protocol, host, hostname, port, pathname, search, hash, searchParams, toString),
// URLSearchParams (get, getAll, has, set, append, delete, toString), TextEncoder (encode),
// TextDecoder (decode), atob, and btoa, in the same form.
```

`@thrashplay/wishem-agent`, `src/tools/schemas.ts`:

```ts
const scriptSidecarSchema = sidecarSchema.extend({
  secrets: z.array(z.string()).optional(), // described for the MCP client
})
export const checkScriptSchema: z.ZodObject<{ target; name; code; sidecar: z.ZodOptional<typeof scriptSidecarSchema> }>
export type CheckScriptArgs = z.infer<typeof checkScriptSchema> // sidecar?: { componentType: string; props?: Record<string, string>; secrets?: string[] }
```

`src/tools/code-state.ts`:

```ts
interface SidecarArgument {
  readonly componentType: string
  readonly props?: Readonly<Record<string, string>>
  readonly secrets?: readonly string[]
}
export const argumentSidecar: (
  kind: 'script' | 'view',
  partSidecar: string | undefined,
  argument: SidecarArgument,
) => Record<string, unknown>
```

## Data Model

The script sidecar does not change. The argument of the script tools changes (modified: `ScriptSidecarArgument`).

```mermaid
classDiagram
  class ScriptSidecarArgument {
    componentType: string
    props?: Record~string,string~
    secrets?: string[]
  }
  class ScriptSidecar {
    componentType
    props
    secrets?
    wish?
    wishCode?
  }
  ScriptSidecarArgument ..> ScriptSidecar : writeScript writes
```

## Sequence

```mermaid
sequenceDiagram
  participant A as Agent
  participant T as Tool server
  participant C as Check process
  participant H as Hub
  participant P as Task process
  participant S as Local service
  A->>T: writeScript(Fetcher, code with task, sidecar.secrets)
  T->>C: check (sidecar with secrets)
  C-->>T: problems
  alt a problem
    T-->>A: not written, the problems
  else no problem
    T->>H: code/set-files (Fetcher.ts, Fetcher.script.json)
    T-->>A: seq, files, props
  end
  A->>T: addEntity(Fetcher component)
  H->>P: the task on start (task runner)
  P->>S: fetch
  S-->>P: status
  P-->>H: tasks/result (writes or error)
```

## Failure Modes

| Failure                                                  | Behavior                                                              | Recovery                           |
| -------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------- |
| The check process ends or times out during `checkScript` | The error result of the checker, as on `main`                         | Call again                         |
| A bad secret name or a name two times                    | `passes: false` with the problem of the sidecar file; nothing written | Correct the list                   |
| A second `writeScript` with the same code and secrets    | `unchanged: true`, no input (idempotent)                              | None                               |
| A hand edit of the sidecar during the check              | The write stops, as on `main`                                         | Write again                        |
| A task fetch fails (no key, network refused, timeout)    | The task is `failed` with its error, no writes, no fault              | The designer sends the event again |

## Examples

A call and its result after the change (the IDs are cut):

```json
{
  "tool": "writeScript",
  "arguments": {
    "target": "workbench",
    "name": "Fetcher",
    "code": "import { task } from '@thrashplay/wishem-scripts'\n...",
    "sidecar": { "componentType": "ct_3ec07d93-...", "secrets": ["fake-image"] },
    "wish": "Fetch an image from the service at each start."
  }
}
```

```text
wishem: call 4 writeScript: ok {"ok":true,"seq":3,"files":["scripts/Fetcher.ts","scripts/Fetcher.script.json"],"props":{"service":"fld_...","image":"fld_..."},"warnings":[]}
wishem: call 6 checkScript: ok {"passes":false,"problems":[{"file":"Fetcher.ts","line":1,"column":22,"message":"Import only types and the value \"task\" of \"@thrashplay/wishem-scripts\"."}],"more":0,"warnings":[]}
```

## Package Impact

| Package                            | Private | Bump  | Why                                                                                      |
| ---------------------------------- | ------- | ----- | ---------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | yes     | minor | the check accepts a task script, `sidecar.secrets`, the topic `tasks`, the system prompt |
| `@thrashplay/wishem-workbench-app` | yes     | patch | the test of the test guide and its fixtures                                              |
| `@thrashplay/wishem`               | yes     | patch | the installed workbench ships the agent                                                  |
| `@thrashplay/wishem-docs-check`    | yes     | patch | the package view of the architecture document                                            |

No published package changes.

## Migration Plan

No migration. A sidecar keeps its text. A script that passed the check on `main` passes it after the change.

## The test guide

The expected results are the results after the change. On `main`, step 2 gives the import problem and TS2304 for `fetch` (probe in design-record.md). Use a temporary folder `/tmp/w952`.

1. Run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log /tmp/w952/service.log`. It prints `fake-image-service: listening at <URL>`. Copy `workbench-app/tests/fixtures/task-tools/` to `/tmp/w952/calls`, and put `<URL>/v2/create-image-pixen` in place of `<SERVICE>` in `write.json`.
2. Run `WISHEM_SECRETS_FILE=/tmp/w952/secrets.json pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/call-tools.ts --model /tmp/w952/wb --scripts /tmp/w952/wbs --product /tmp/w952/product --calls /tmp/w952/calls/write.json` with `/tmp/w952/wb` a copy of `task-tools/wb/` (a workbench model with no definition), `/tmp/w952/wbs` an empty folder, and `/tmp/w952/product` a copy of `sample-product/model`. The lines show: call 1 `guide` `tasks` ok; call 2 `addComponentType` `Fetcher` ok; call 3 `checkScript` ok with `"passes":true` and a `types` text that holds `export type Secrets = 'fake-image'`; call 4 `writeScript` ok; call 5 `checkScript` of the namespace form gives the problem of D1; call 6 `addEntity` ok.
3. `cat /tmp/w952/wbs/Fetcher.script.json` shows `"secrets": ["fake-image"]` after `props`. Open the page: the panel of `Fetcher` shows `Needs a key`.
4. The terminal shows `wishem: the task start of <component> failed: The service answered 401.` The service log has one line with `"auth":"missing"` and `"status":401`. The task has no key, because the context has no group `secrets` (#1272).
5. Stop with Ctrl+C. Add `"retro-diffusion"` to `secrets` of `Fetcher.script.json` by hand. Run `call-tools.ts` again with `rewrite.json`: call 2 `writeScript` with new code and no `secrets`; the sidecar holds `["fake-image", "retro-diffusion"]`. Call 3 `writeScript` with `sidecar.secrets: []`; the sidecar has no key `secrets`, and the page shows no `Needs a key`.
6. Stop the workbench and the service. `grep -r fake-key /tmp/w952/wbs /tmp/w952/wb` prints nothing.
7. Manual step with the real model: in the wish box, wish "read the topic tasks and tell me what a task can do". The reply names `task()`, the returned writes, and the panel field `Key of <name>`, and asks for no key value. A program cannot judge the reply, so this step is manual.

Automated tests (limits in tasks.md):

- `workbench-app/src/start.task-tools.guide.test.ts` (real processes, Node.js 24 and 26, the in-process fake service on port 0, `WISHEM_SECRETS_FILE` of the setup file) does steps 1 to 6 with the same calls files: the result lines, the sidecar texts, the route `GET /@wishem/secrets` (no `fake-image`, so the panel shows `Needs a key`), the failed entry of the part `tasks` with the error, one request in the log with `auth` `missing`, the hand edit, and no process left. The badge itself is the data of the panel tests of #950 (`secrets.guide.spec.ts`); the wish-box page flow is #1358.
- The globals test of D3, and the check and write tests of Tasks 1 and 2.

## Other work and open bugs

- Shared files: `agent/guide/script-api.md` (#1264, PR #1347: the row `changed` and the paragraph of `through`; this change edits only the paragraph of the handlers and the rule of the imports, so the merge is by text), the guide spec delta (#951 and #1354 add requirements; no shared requirement), `agent/src/check/checker.process.test.ts` (PRs #1341, #1318; this change adds a new test file and does not edit it), `agent/src/tools/check-code.test.ts` (PR #1293: add new cases at the end), `scripts/src/task.types.test.ts` (PR #1352; not edited). #1272 (plan c7187d82) and #1358 edit `guide/tasks.md` after this change. #1271 and #1354 share no file of this change.
- Open bugs on the same files or behavior: #1205 and #1298 (code check tests under CI load): the new check tests use the limits of `checker.process.test.ts` and no second-check time limit. #1222 (Vite cache) and #1300 (default test limit): the new workbench-app test sets its own timeout. #1308 and #1309 (fixed waits and time bounds) and #1317 (a killed process checked once): the new tests wait for events and check the process list with `untilNoProcess`. #1356 (a task with network can send a secret): not changed; the globals are types only. This change fixes none of them.
