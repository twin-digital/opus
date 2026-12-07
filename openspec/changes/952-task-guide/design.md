# Design

## Context

See proposal.md for the reason. Facts of `main` (1dc95f4d) that shape the design:

- `checkRules` (`agent/src/check/rules.ts`) gives `Import only types of "<package>": use import type.` for each value import of a package of `TYPE_PACKAGES`. A task script needs `import { task } from '@thrashplay/wishem-scripts'`. The import hook of `scripts/src/scripts-import-hook.ts` and the product build give that specifier to each script host.
- `AMBIENT_SCRIPT` (`agent/src/check/host.ts`) declares only `console`. The lib is `lib.esnext.d.ts`, and `types` is `[]`. So `fetch` gives TS2304, and `Buffer` gives TS2591.
- `TaskSignal` (`scripts/src/task.ts`) is the global `AbortSignal` when the program declares it.
- A task runs in a task process (`construct-manager`, `startTaskProcess`) with `--permission`, read paths only, and `--allow-net` on Node.js 25 or later. The workbench script process has no network on Node.js 26. On Node.js 24 no process has a network limit (#1356).
- `parseSecretNames` (`scripts/src/secret-names.ts`) refuses a list of 0 or more than 16 names, a bad name, and a name two times. `scriptSidecarTypes` gives each such problem to the check as a problem of the sidecar file.
- The text of how a task reads a declared secret belongs to #1358, after #1272. This change does not say whether the context has a group `secrets`.

## Goals / Non-Goals

**Goals:** the agent can check and write a task script, declare its secrets, and learn from the guide what `main` does with a task.

**Non-Goals:**

- #1358 (blocked by #1272, #951, #1264): the text of `context.secrets`, the status in a view, `agent/guide/pixellab.md`, and the test guide from the wish box (list in proposal.md).
- #1365: the follow-up that decides a check problem or a host rule for a call of `fetch` by code that is not a task. This change gives guide text only.
- #1364 (Bug): the check accepts APIs that Node.js 24 does not have (`Uint8Array.fromBase64`, `toBase64`, `Temporal`). This change does not fix it. The topic `tasks` uses `atob`.
- A change of the permissions of a process. The globals are types for the check only. #1356 holds the network of a task.
- An image service.

## Decisions

### D1. The value `task` is the one value of `@thrashplay/wishem-scripts`

For a script, a site of `@thrashplay/wishem-scripts` passes when it is an `ImportDeclaration` with an import clause, no default name, `NamedImports`, at least one item, and each item is `isTypeOnly` or has the imported name (`propertyName ?? name`) `task`. A type-only declaration (`import type`) passes as today. Each other value site gives `Import only types and the value "task" of "@thrashplay/wishem-scripts".` at the specifier, one time for each site. The sites are `import x = require('@thrashplay/wishem-scripts')` (the only `require` form that `sitesOf` finds), `export ... from`, and a dynamic `import()`. The text `allowed` of the problem of a module that is not permitted says "types and the value `task` of @thrashplay/wishem-scripts" for a script, with and without `packages`. The rule for `@thrashplay/wishem-renderer-react` in a view does not change. `checkRules` needs the `ImportDeclaration` node in `Site`, so `Site` gets the optional `declaration`.

Alternatives (design-record.md): permit each value of the package; a separate import path for `task`.

### D2. The web globals of a task, for each script

`AMBIENT_SCRIPT` gets the declarations of the Interfaces section, for each script of each target (ruling of the lead). The declarations are a hand-written subset: only members that a task needs and that Node.js 24 and 26 both have. `AbortSignal` is a declared `var` with a `prototype`, so `TaskSignal` becomes that interface and the `signal` of a task fits `fetch`. No `Blob`, `FormData`, `ReadableStream`, `Request`, timer, or Node.js global is declared, so `Response` has no `body`, `blob()`, or `formData()`.

The check does not refuse a `fetch` outside `task(...)`. The topic `tasks` and the paragraph of the synchronous handler in `script-api` state what happens for each host when code that is not a task calls `fetch`: in the workbench script process on Node.js 26 the call fails with `ERR_ACCESS_DENIED`, and the workbench shows only the line `the script <name> has an asynchronous error`; in a product construct on Node.js 25 or later and in each process on Node.js 24 the request goes out, the record does not hold it, and a replay sends it again; top-level `await fetch(...)` runs at each load. #1365 decides a check problem or a host rule.

### D3. The test of the globals reads the declaration text

`agent/src/check/task-globals.process.test.ts` parses `AMBIENT_SCRIPT` with the TypeScript compiler API: each `declare var`, `declare const`, and `declare function` name is a global, and each member of an `interface` whose name is a declared `var` is a member of its `prototype`; each member of the type of the `var` (for example `AbortSignal.timeout`) is a static member. It writes a temporary scripts folder with one task script, starts `startTaskProcess` of `@thrashplay/wishem-construct-manager/task-process`, and runs the task. The task returns `{ missing: [...] }`: each name whose `typeof globalThis[name]` is `undefined`, and each member that `in` does not find. The test expects `[]`. It runs on Node.js 24 and 26. `agent` gets the development dependency `@thrashplay/wishem-construct-manager`.

### D4. `sidecar.secrets` of `checkScript` and `writeScript`

The script tools take `sidecar.secrets?: string[]`. `checkView` and `writeView` keep the schema of today. `argumentSidecar` gets the argument: with `secrets` of length 0 it drops the key, with names it sets the key to a copy of the list, with no `secrets` it keeps the key of the state. The check and the write use this one object (D4 of #1015 stays: the check gets the sidecar that the write writes). The order of the written sidecar is `componentType`, `props`, the other keys with `secrets`, `wish`, `wishCode`. The rules of a name are the rules of the load: the schema takes any list of strings, and the check gives the problem of `parseSecretNames` for the sidecar file. A refused list writes nothing.

### D5. The topic `tasks` describes `main` and does not depend on #1272

The topic gives what `main` does with a task. It does not say whether the context has a group `secrets`. It says that the text of how a task reads a declared secret comes with #1272 and #1358, so the topic stays true in each merge order. #1358 adds that text. The system prompt tells the agent to declare each secret in `sidecar.secrets` and to ask the designer to add the key in the panel of the component type (`Key of <name>`, `Save key`), because `main` adds a missing key there; `Settings` replaces and removes a key. When the topic `tasks` does not say that a task can read a key, the prompt tells the agent to say in its reply that the use of the key is not documented yet. The prompt keeps the rule never to ask for a value or write one.

The base64 image of a service decodes with `atob` in the example and the text of the topic. The topic says not to use `Uint8Array.fromBase64`, `toBase64`, or `Temporal` while Node.js 24 is supported (#1364).

### D6. The example of the topic

The `ts` example of `tasks` uses `const script: Script<Props, 'generate'> = { generate: task(async (props, context) => ...) }` with no type argument of `task`. `task<Props>(...)` for a custom event does not fit (`E` defaults to `ScriptEvent`; probe in design-record.md). If the check refuses the `Script` form, the implementer uses `satisfies Script<Props, 'generate'>` and reports it.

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
  participant H as Hub
  participant P as Task process
  participant S as Local service
  A->>T: writeScript(Fetcher, code with task)
  alt the check has a problem
    T-->>A: not written, the problems
  else no problem
    T->>H: code/set-files
    T-->>A: seq, files, props
  end
  A->>T: addEntity(Fetcher component)
  H->>P: the task on start
  P->>S: fetch
  S-->>P: status
  P-->>H: tasks/result (writes or error)
```

## Failure Modes

| Failure                                               | Behavior                                                              | Recovery                           |
| ----------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------- |
| A bad secret name or a name two times                 | `passes: false` with the problem of the sidecar file; nothing written | Correct the list                   |
| A hand edit of the sidecar during the check           | The write stops, as on `main`                                         | Write again                        |
| A task fetch fails (no key, network refused, timeout) | The task is `failed` with its error, no writes, no fault              | The designer sends the event again |

## Examples

```text
wishem: call 8 writeScript: ok {"ok":true,"seq":3,"files":["scripts/Keyed.ts","scripts/Keyed.script.json"],"warnings":[]}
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

The expected results are the results after the change. On `main`, step 2 gives the import problem and TS2304 for `fetch` (probe in design-record.md). Make one folder with `mktemp -d` and call it `$W`; use `$W` in each step.

1. Run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log "$W/service.log"`. It prints `fake-image-service: listening at <URL>`. Copy `workbench-app/tests/fixtures/task-tools/` to `$W/calls`, and put `<URL>/v2/create-image-pixen` in place of `<SERVICE>` in `write-1.json`.
2. Run `WISHEM_SECRETS_FILE="$W/secrets.json" pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/call-tools.ts --model "$W/wb" --scripts "$W/wbs" --product "$W/product" --calls "$W/calls/write-1.json" --no-view-types` with `$W/wb` a copy of `task-tools/wb/` (a workbench model with no definition), `$W/wbs` an empty folder, and `$W/product` a copy of `sample-product/model`. The lines show: call 1 `guide` `tasks` ok; calls 2 and 3 `addComponentType` `Fetcher` and `Keyed` ok; call 4 `checkScript` of `Fetcher` ok with `"passes":true`; call 5 `writeScript` of `Fetcher` (no `secrets`) ok; call 6 `checkScript` of the namespace form gives the problem of D1; call 7 `checkScript` of `Keyed` with `secrets: ["fake-image"]` ok with `"passes":true` and a `types` text that holds `export type Secrets = 'fake-image'`; call 8 `writeScript` of `Keyed` ok. Wait until the terminal shows the reload line of `Keyed` (the last written script), and `$W/wbs/Fetcher.script.json` and `$W/wbs/Keyed.script.json` exist. Then stop with Ctrl+C.
3. Copy the ID of the component type `Fetcher` (call 2) into `$W/calls/write-2.json` in place of `<FETCHER>`. In the same file, add a second call after the first: `{ "tool": "addEntity", "arguments": { "target": "workbench", "components": [{ "type": "<KEYED>" }] } }`, with the ID of `Keyed` (call 3 of step 2) in place of `<KEYED>`. Run the command of step 2 again with `--calls "$W/calls/write-2.json"`. The result is: calls 1 and 2 `addEntity` ok. The terminal shows `wishem: the task start of <component> failed: The service answered 401.` The service log has one line with `"auth":"missing"` and `"status":401`. `Fetcher` declares no secret, so its task runs with and with no #1272.
4. `cat "$W/wbs/Keyed.script.json"` shows `"secrets": ["fake-image"]` after `props`. Open the page. Select the Model `Workbench`, open the entity `Keyed` in Entities, and open the type button `Keyed`. The panel of the component type `Keyed` shows `Needs a key`.
5. Stop with Ctrl+C. Add `"retro-diffusion"` to `secrets` of `Keyed.script.json` by hand. Put the ID of `Keyed` (call 3 of step 2) in place of `<KEYED>` in `$W/calls/rewrite.json`. Run the command of step 2 with `--calls "$W/calls/rewrite.json"`. Wait until the terminal shows `wishem: the calls are done` and two lines that start with `wishem: wrote $W/wbs/Keyed.script.json`. The results are: call 1 `writeScript` of `Keyed` with new code and no `secrets`; the sidecar holds `["fake-image", "retro-diffusion"]` (call 2 follows immediately, so read this sidecar in the file that the second of these lines names after `the file before it:`). Call 2 `writeScript` with `sidecar.secrets: []`; the sidecar has no key `secrets`. Open the panel of the component type `Keyed` as in step 4: it shows no `Needs a key`.
6. Stop the workbench and the service. `grep -r fake-key "$W/wbs" "$W/wb"` prints nothing.
   Automated tests: `workbench-app/src/start.task-tools.guide.test.ts` does steps 1 to 6, except the page, with the same calls files (Task 3.3). The globals test of D3 and the tests of Tasks 1 and 2 cover the rest.

For the owner (no agent runs this step; it needs the real model): in the wish box, wish "read the topic tasks and tell me what a task can do". The reply names `task()`, the returned writes, and the panel field `Key of <name>`, and asks for no key value.

## Other work and open bugs

- Shared files, merged by text (#951, #1264, PR #1347, PRs #1293, #1318, #1341, #1352; list in design-record.md): `agent/guide/script-api.md`, `agent/prompt/system.md`, `agent/src/guide-check.test.ts`, `agent/src/tools/check-code.test.ts` (add new cases at the end), and `construct-manager/src/task-process-support.ts` (not edited).
- The text of `context.secrets` in the topic `tasks` belongs to #1358, not to #1272 and not to this change.
- Open bugs on the same files: #1310 (the temporary folder guard of `agent`: the test of D3 removes its folder in `finally`), #1364, and #1356 (the globals are types only). This change fixes none of them.
