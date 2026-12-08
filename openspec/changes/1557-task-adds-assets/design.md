# Design

## Context

See proposal.md, "Why". On `main` a task result goes this way:

- The task runs in a task process (`runTask` of `@thrashplay/wishem-update/run-task`). `checkResult` accepts only JSON data. The secret guard of the parent walks each key and each string of the whole result. The runner sends `tasks/result` with `result`.
- The update subsystem (in the workbench, in the script process) applies `result` with `writeResult` in a `WriteSession`: the own props, then `through`. Each write is a `StoreWrite` in `writes` of the part `update`. A throw in `writeResult` ends the input with `done(errorText)`: the entry is `failed`, and no write applies.
- `createWritesStore` applies each `StoreWrite` of `writes` to its store with `writeInput`. In the workbench, `wrapProduct` wraps the store `product` in the same way. The storage subsystems write the model folders. The construct manager diffs the part `product` with `productChanges` and sends the inputs to each running product construct. `productChanges` already gives `add-asset` for an added asset, before the `set-field` inputs.
- A script has no `crypto` global: the check knows only the web globals of a task and the libs `SCRIPT_LIBS`. A task can use `Math.random`.

## Goals / Non-Goals

**Goals:** the key `newAssets` of a task result, the IDs, the product side, the refusals, the types and the check, the guide text, and a test with real processes.

**Non-Goals:** the topic `generators` (#1258), the removal of assets, new entities, new assets of a pure handler, a change of `productChanges`, and the fix of #1058 (see "Other work and open bugs").

## Decisions

`design-record.md` holds the rejected alternatives.

### D1. The extension of an Agreed item of #948

The brief of #948 has the **Agreed** item: a task "returns writes, in the same form as the writes of a pure handler: the fields of its own component, and writes through a reference. The writes are applied as one recorded input, the task result." This change extends that item: a task result can also add new assets. A pure handler cannot.

The reason of the item stays true. The new assets, the own props, and the writes `through` are one recorded input. The record holds the IDs, so a replay gives the same result and runs no task. This design records the change of an **Agreed** text, as "When to ask the owner" permits: a user of Wishem does not see the mechanism, and it is not difficult to change later.

### D2. The key `newAssets`

A task result can hold `newAssets`, a list of new assets. Each item is `{ id, product?, enabled?, components }`. Each component is `{ id, type, enabled?, fields }`, the form of `NewComponent` of `core`, with field IDs as the keys of `fields`. A new asset goes to the end of the assets of its store.

- `newAssets` is a reserved name of a prop map, beside `through` (`SCRIPT_RESERVED_PROP_NAMES`).
- The result refers to a new asset or component by its ID, in its own props and in `through`. No placeholder key.
- The fields of a component of a different type use field IDs, as `entitiesWith` uses type IDs. Reason: only the own component type has a prop map in a script.

### D3. The task runner makes the IDs

The context of a task gets `newId(kind: 'asset' | 'component')`. It gives `a_<uuid>` or `c_<uuid>` from `globalThis.crypto.randomUUID()` of the task process, the form of the IDs of the agent tools. A pure handler has no `newId`.

- The task calls `newId` and puts the IDs in its result. The record holds the result, so a rewind and a replay use the recorded IDs and make no new ID.
- The update subsystem accepts each ID that is not in use (D5). A task that makes its own ID still works. The guide tells the agent to use `newId`.

### D4. The product is the first target store

`product: true` puts the asset into the first store of `targets` of the update subsystem. In the workbench, that store is `product`. A product construct has no target, so the result fails with `The new asset <id> cannot go into the product: the task does not run in the workbench.`

### D5. The apply in `writeResult`

`writeResult` gets the option `newAssets: true` for a task result. With it, before the own props:

1. It reads `newAssets` when the result has the key: a list, each item an object with a string `id` and a list `components`, each component with a string `id`, a string `type`, and an object `fields`. `product` is `true`, `false`, or absent. `enabled` is a boolean or absent. Each problem throws a `TypeError` with a text of the spec.
2. It checks each asset ID and each component ID against each entity, asset, and component of each store of `session.scope()`, and against the earlier IDs of the list.
3. It makes a copy of each item with new objects and new lists, and applies `{ type: 'add-asset', payload: { asset }, script, store? }` with `session.apply`, in the order of the list. The store makes its own checks (types, field values, the byte index, the requirement of an `asset-list` field).
4. Then the own props, then `through`, as on `main`. `session.scope()` and `componentOf(session.model, …)` already read the models after the earlier writes, so a prop or a write `through` can name a new asset.

Without the option (a pure handler), the key `newAssets` throws `TypeError('The key "newAssets" is only for the result of a task.')` before any write of that handler. `runHandlers` makes it a fault, as each other `TypeError` of a result.

`StoreWrite` gets the variant `add-asset`. `writeInput` maps it to `storeInputs(store.id).addAsset(payload.asset)`. In `taskResult` of `update.ts`, the set `written` and the `changed` events skip an `add-asset` write. An asset gets no event, as on `main`.

A throw in step 1, 2, or 3, or in a later write, ends the input with `done(errorText(problem))`, so no write of the result applies. This is the path of a write problem on `main`.

### D6. The product change needs no new input

The wrapped product store applies the `add-asset` write from `writes`, the storage subsystem writes the product folder, and `productChanges` sends the new asset of the part `product` to `play` as `store/add-asset`. `construct-manager` changes only for D7. A test of `productChanges` covers an added asset whose image component holds a hash and a `set-field` into it from the same diff.

### D7. The terminal line

`attachScriptHost` prints one line for each `add-asset` write: `wishem: the script <name> added the asset <asset ID> (input <seq>, <type>)`, with ` in the product` after the asset ID when the write has `store`. As for the other writes, no line after `hub/rewind`.

### D8. The check of a script

`HandlerResult` has no `newAssets`, and `TaskResult` has it. TypeScript does not check the excess keys of an object that a handler returns, so the type alone does not catch a pure handler. `default-export.ts` of `agent` gives a problem: for each handler that is not a task and whose result type has the property `newAssets`, `The handler "<name>" returns "newAssets", but only a task can add assets.` A handler is a task when its type has the property of `TASK_MARK` (a `unique symbol`) or its call signatures return a `Promise`. The loop that skips `through` also skips `newAssets` for a task.

### D9. The guide

- `tasks`: one line `newId` in "The context of a task", and a new section "New assets" after "The writes of a task": the form, `product: true`, the order, a reference in the same result, the refusal texts, no write after a refusal, the replay, and one `ts` example (a candidate with an image component and a Generation component, and a product asset at the first result).
- `script-api`: the item of the reserved name names `newAssets`, and says that only a task result holds it, with the fault text.
- `guide-examples.test.ts` checks the new `ts` block with no change. `guide-topics.test.ts` gets the checks of the spec.

## Interfaces

`@thrashplay/wishem-scripts` (`src/types.ts`, `src/task.ts`, `src/sidecar.ts`):

```ts
export interface ResultAssetComponent {
  readonly id: string
  readonly type: string
  readonly enabled?: boolean
  readonly fields: Readonly<Record<string, Exclude<PropValue, undefined>>>
}
export interface ResultAsset {
  readonly id: string
  /** `true`: the asset goes into the product. Only a task of the workbench. */
  readonly product?: boolean
  readonly enabled?: boolean
  readonly components: readonly ResultAssetComponent[]
}
export type TaskResult<P, R extends object = ScriptRefs> = HandlerResult<P, R> & {
  readonly newAssets?: readonly ResultAsset[]
}
export interface TaskContext<E, R, S> {
  // ... the members of main
  newId(kind: 'asset' | 'component'): string
}
// TaskHandler and Task return Promise<TaskResult<P, R> | undefined | void>.
export const SCRIPT_RESERVED_PROP_NAMES = ['through', 'newAssets'] as const
```

`@thrashplay/wishem-update` (`src/part.ts`, `src/task-result.ts`, `src/write-store.ts`, `src/run-task.ts`):

```ts
export type StoreWrite = (
  | { readonly type: 'set-field'; readonly payload: SetFieldPayload }
  | { readonly type: 'clear-field'; readonly payload: ClearFieldPayload }
  | { readonly type: 'add-asset'; readonly payload: { readonly asset: NewAsset } }
) & { readonly script: string; readonly store?: string }

export const writeResult = (
  session: WriteSession,
  result: Record<string, unknown>,
  script: LoadedScript,
  component: Id,
  current: Component,
  definition: ComponentTypeDefinition,
  path?: readonly Id[],
  options?: { readonly newAssets?: boolean },
): void
```

`runTask` adds `newId` to the context. `TaskServices` does not change.

## Data Model

The persisted model schema does not change: a new asset is an `Asset` of `core`. The types of the result are new:

```mermaid
classDiagram
  class TaskResult {
    own props
    through
    newAssets?: ResultAsset[]
  }
  class ResultAsset {
    id
    product?: boolean
    enabled?: boolean
  }
  class ResultAssetComponent {
    id
    type
    enabled?: boolean
    fields
  }
  class StoreWrite {
    type: set-field | clear-field | add-asset
    script
    store?
  }
  TaskResult "1" --> "0..*" ResultAsset
  ResultAsset "1" --> "0..*" ResultAssetComponent
  TaskResult ..> StoreWrite : writeResult
```

New: `TaskResult`, `ResultAsset`, `ResultAssetComponent`. Modified: `StoreWrite` (the variant `add-asset`), `TaskContext` (`newId`).

## Sequence

```mermaid
sequenceDiagram
  participant TP as Task process
  participant R as Task runner (parent)
  participant H as Workbench hub
  participant U as Update (script process)
  participant CM as Construct manager
  participant P as Product construct play
  TP->>TP: newId('asset'), newId('component'), bytes.put
  TP->>R: done { result with newAssets }
  R->>R: secret guard walks the whole result
  R->>H: tasks/result
  H->>U: apply
  alt each write is valid
    U-->>H: writes [add-asset, add-asset store product, set-field, set-field store product]
    H->>H: store and product apply the writes, storage writes both folders
    H-->>CM: applied (part product changed)
    CM->>P: store/add-asset, store/set-field (productChanges)
  else a write is refused
    U-->>H: writes [], taskResult.error
    H->>H: the entry is failed, no model changes
  end
```

## Examples

The result of the first `generate` of the fixture (IDs shortened):

```json
{
  "newAssets": [
    {
      "id": "a_7c…",
      "components": [
        { "id": "c_1a…", "type": "<Image>", "fields": { "<image>": "sha256-…" } },
        { "id": "c_2b…", "type": "<Generation>", "fields": { "<prompt>": "a red ring" } }
      ]
    },
    { "id": "a_9d…", "product": true, "components": [{ "id": "c_3c…", "type": "<product Image>", "fields": {} }] }
  ],
  "outputs": ["a_7c…"],
  "picked": "a_7c…",
  "target": "c_3c…",
  "through": { "target": { "image": "sha256-…" } }
}
```

The terminal: `wishem: the script Generator added the asset a_7c… (input 9, tasks/result)`, `wishem: the script Generator added the asset a_9d… in the product (input 9, tasks/result)`, and the lines of the `set-field` writes. An error: `wishem: the task broken of c_5e… failed: <the refusal text of the store>`.

## Failure Modes

| Failure                                                      | Behavior                                                                  | Recovery                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------- | -------------------------------------- |
| A form problem, a taken ID, `product` in a product construct | `TypeError` in `writeResult`; entry `failed`; no write                    | Correct the script; run the task again |
| The store refuses a new asset (type, value, hash)            | `InputRefusedError`; entry `failed` with the store text; no write         | Same                                   |
| A later own prop or `through` write fails                    | No write, also no new asset                                               | Same                                   |
| The result holds a secret                                    | Refused by the guard, as on `main` (the guard walks `newAssets`)          | Do not return the key                  |
| A rewind or a replay                                         | The recorded result applies again with its IDs; no task runs              | Not needed                             |
| A product construct refuses `add-asset`                      | The construct manager logs the refusal, as for each change of the product | Restart `play`                         |

The apply is not idempotent by itself: a second apply of the same result fails on the taken IDs. The hub applies each recorded input one time, and the runner sends one result for each run.

## Migration Plan

No data migration. A prop map with the name `newAssets` fails its load with the reserved-name error. Each fixture and the sample product hold no such name (Task 1 checks it with a search).

## Package Impact

| Package                                | Private | Bump  | Why                                                          |
| -------------------------------------- | ------- | ----- | ------------------------------------------------------------ |
| `@thrashplay/wishem-scripts`           | yes     | minor | `TaskResult`, `ResultAsset`, `newId`, the reserved name      |
| `@thrashplay/wishem-update`            | yes     | minor | the apply of `newAssets`, the refusals, `newId` of `runTask` |
| `@thrashplay/wishem-construct-manager` | yes     | minor | the terminal line of a new asset                             |
| `@thrashplay/wishem-agent`             | yes     | minor | the check problem; the topics `tasks` and `script-api`       |
| `@thrashplay/wishem-workbench-app`     | yes     | patch | the README lines; the test                                   |
| Each dependent (below)                 | yes     | patch | it depends on `scripts`; the task result changes for it      |

The dependents: `@thrashplay/wishem`, `@thrashplay/wishem-bench`, `-command`, `-docs-check`, `-pixi-page`, `-product-build`, `-renderer-godot`, `-renderer-react`, `-sample-product`, `-three-renderers`, and `-workbench`. No published package changes. The architecture document does not change: no package, process, relationship, or import between packages is added, changed, or removed. `render.mjs --check` stays green. The READMEs of `scripts`, `update`, `construct-manager`, `agent`, and `workbench-app` change.

## The test guide

The expected results are the results after the change. Use Node.js 26, and run each command from the root of the repository. The fixture `nodejs/wishem/workbench-app/tests/fixtures/task-assets/` holds `workbench/model` (the types `Generator` with `prompt`, `service`, `target` (`component`, requires `image` `bytes` `image/*`), `outputs` (`asset-list`, requires `Generation`), and `picked` (`asset`); `Generation` with `prompt`; `Image` with `image` (`bytes`, `image/png`); one entity with a `Generator` whose `service` is `http://127.0.0.1:5383/v2/create-image-pixen`), `workbench/scripts/Generator.ts` with the tasks `generate` and `broken` (sidecar `"secrets": ["fake-image"]`), and `workbench/views/Generator.tsx` with the buttons `generate` and `broken`. `broken` sends no request, and returns a candidate, `outputs` with the candidate, and a product asset whose component has a type that the product does not define. `<G>` is the ID of the `Generator` component.

1. Run `W=$(mktemp -d)`, `cp -r nodejs/wishem/workbench-app/tests/fixtures/task-assets "$W/project"`, `cp -r nodejs/wishem/sample-product/model "$W/product"`, and write `{"version":1,"secrets":{"fake-image":"fake-key-5f2c"}}` to `$W/secrets.json`. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. It ends with exit code 0.
2. Run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c pnpm --filter @thrashplay/wishem-workbench-app exec wishem-fake-image-service --port 5383 --log "$W/service.log" --sequence`. The terminal shows `fake-image-service: listening at http://127.0.0.1:5383`.
3. Run `WISHEM_SECRETS_FILE="$W/secrets.json" node nodejs/wishem/workbench-app/scripts/start.ts --model "$W/project/workbench/model" --scripts "$W/project/workbench/scripts" --views "$W/project/workbench/views" --product "$W/product" --port 5381 --hub-port 5382`. Open the page at port 5381. Press `Run` in the run area. The stage of `play` runs.
4. Click `generate` of the generator. The terminal shows `wishem: the task generate of <G> started`, `wishem: the script Generator added the asset <A1> (input <n>, tasks/result)`, `wishem: the script Generator added the asset <P> in the product (input <n>, tasks/result)`, and `wishem: the task generate of <G> ended`. `$W/service.log` has 1 line with the status 200. `grep -c '"<A1>"' "$W/project/workbench/model/state.json"` and `grep -c '"<P>"' "$W/product/state.json"` each print a number of at least 1.
5. Click `generate` again. The terminal shows one new `added the asset <A2>` line and no new `in the product` line. `$W/service.log` has 2 lines. In the panel of the workbench model, `outputs` of the generator lists `<A1>` and `<A2>`, `picked` is `<A2>`, and `target` is the component of `<P>`. In the product panel, the image of `<P>` is the second PNG (`#ef4444`).
6. Run `node nodejs/wishem/workbench-app/scripts/link-rewind.ts --component <G> --url ws://127.0.0.1:5382/link`. It rewinds to the input before the mark of the second `generate`, and then back to the last input. The first `fields:` line holds `outputs` `["<A1>"]` and `picked` `<A1>`. The second `fields:` line holds `outputs` `["<A1>","<A2>"]` and `picked` `<A2>`: the same IDs as in step 5. `$W/service.log` still has 2 lines, and the terminal shows no new `started` line. In the product panel, the image of `<P>` is the second PNG again.
7. Click `broken`. The terminal shows `wishem: the task broken of <G> failed: ` with a text that holds `which is not defined`, and no `added the asset` line. `outputs` still lists `<A1>` and `<A2>` only, and the counts of step 4 do not change.
8. Stop the workbench and the service with Ctrl+C. Run `grep -rc fake-key-5f2c "$W/project" "$W/product"`. Each count is 0.

Automated test: `nodejs/wishem/workbench-app/src/start.task-assets.guide.test.ts` (real `startWorkbench` with the script process and the task process, the in-process fake image service with a free port, a link client, and the product construct `play`) does steps 3 to 8 with link inputs in place of the clicks and of `link-rewind.ts`. It also replays the record in a new hub with `src/test/replay-record.ts` and checks that the models of the replay equal the models of the first hub, with the same IDs, and that the service got no new request. The rewind goes to the input before the mark of the second `generate`: `outputs`, `picked`, and the product image then differ from the current values (2 to 1 candidates, `<A2>` to `<A1>`, the second hash to the first).

The margin rule: each wait has its own limit, at least 3 times the expected time and less than the test timeout: the start 30 s (expected 8 s), `play` 20 s (5 s), each of the 3 task waits 10 s (2 s), each of the 2 rewinds 10 s (1 s), the replay 20 s (3 s), the stop 20 s (3 s). The sum is 30 + 20 + 30 + 20 + 20 + 20 = 140 s, and the test timeout is 240 s. The test kills each process that it started, on a pass and on a failure, and checks that no process of its folder stays. No test uses the ports 4771 to 4773 or a port of the ports table: the automated test uses port 0. The implementer runs the test 5 times: 3 plain runs and 2 runs with `under-load.mjs`, and breaks the apply of `newAssets` once to show a failing run.

## Other work and open bugs

- **#1058** (open `Bug`, a list value with `toJSON` or a Proxy in the result of a handler ends the process) touches `writeResult` and the result path of `task-result.ts`. A task result crosses a process boundary as JSON before `writeResult` reads it, and D5 copies each value of `newAssets` into new objects and lists, so the new key does not use the path of #1058. The change does not fix #1058: the own props of a pure handler keep that path.
- **#1418** (`1358-tasks-guide`, open) also edits `agent/guide/tasks.md`. The two meet in "The context of a task" (#1418 changes the lines `signal` and `secrets`; this change adds the line `newId`) and in "The writes of a task" (#1418 rewrites the section; this change adds the section "New assets" after it and changes no line of it). Both add requirements to `wishem/agent/guide`, and neither modifies a requirement that the other modifies. Start the apply of Task 4 after #1418 merges, or rebase on it and keep both sides of each conflict.
- No other open `Bug` issue of Wishem touches these files.
