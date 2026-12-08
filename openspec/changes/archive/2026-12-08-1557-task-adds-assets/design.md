# Design

## Context

See proposal.md, "Why". A task result goes this way on `main`: the task process runs the task, the secret guard of the parent walks the whole result, and the update subsystem applies it with `writeResult` in a `WriteSession`. Each write is a `StoreWrite` in `writes` of the part `update`. `design-record.md` gives the full path.

## Goals / Non-Goals

**Goals:** the key `newAssets` of a task result, the IDs, the product side, the refusals, the types and the check, the guide text, and a test with real processes.

**Non-Goals:** the topic `generators` (#1258), the removal of assets, new entities, new assets of a pure handler, a change of `productChanges`, and the fix of an open bug.

## Decisions

`design-record.md` holds the reasons and the rejected alternatives.

### D1. The extension of an Agreed item of #948

The brief of #948 has an **Agreed** item on the writes of a task (`design-record.md` quotes it). This change extends that item: a task result can also add new assets. A pure handler cannot. The new assets and the other writes are one recorded input.

### D2. The key `newAssets`

A task result can hold `newAssets`, a list of new assets. Each item is `{ id, product?, enabled?, components }`. Each component is `{ id, type, enabled?, fields }`, the form of `NewComponent` of `core`, with field IDs as the keys of `fields`. A new asset goes to the end of the assets of its store.

- `newAssets` is a reserved name of a prop map, beside `through` (`SCRIPT_RESERVED_PROP_NAMES`).
- The result refers to a new asset or component by its ID, in its own props and in `through`. No placeholder key.

### D3. The task runner makes the IDs

The context of a task gets `newId(kind: 'asset' | 'component')`. It gives `a_<uuid>` or `c_<uuid>` from `globalThis.crypto.randomUUID()` of the task process. A pure handler has no `newId`. The record holds the result, so a rewind and a replay use the recorded IDs. The update subsystem accepts each ID that is not in use (D5).

### D4. The product is the first target store

`product: true` puts the asset into the first store of `targets` of the update subsystem. In a workbench with a product, that store is `product`. A product construct and a workbench with no product have no target. The result then fails with `The new asset <id> cannot go into the product: only a task of a workbench with a product can do this.`

### D5. The apply in `writeResult`

`writeResult` gets the option `newAssets: true` for a task result. With it, before the own props:

1. It reads `newAssets` when the result has the key: a list, each item an object with a string `id` and a list `components`, each component with a string `id`, a string `type`, and an object `fields`. `product` and `enabled` are booleans or absent. Each problem throws a `TypeError` with a text of the spec.
2. It checks each asset ID and each component ID against each entity, asset, and component of each store of `session.scope()`, and against the earlier IDs of the list.
3. It makes a copy of each item with new objects and new lists, and applies `{ type: 'add-asset', payload: { asset }, script, store? }` with `session.apply`, in the order of the list. The store makes its own checks.
4. Then the own props, then `through`. They read the models after the earlier writes, so they can name a new asset.

Without the option (a pure handler), the key `newAssets` throws `TypeError('The key "newAssets" is only for the result of a task.')` before any write of that handler. `runHandlers` makes it a fault.

A throw in a task result ends the input with `done(errorText(problem))`, so no write of the result applies.

`StoreWrite` gets the variant `add-asset`, and each reader of `writes` narrows on `type`:

- `writeInput` maps it to `storeInputs(store.id).addAsset(payload.asset)`.
- In `taskResult` of `update.ts`, the set `written` and the `changed` events skip it.
- `scriptWrites` skips it: it gives field writes only.
- `attach.ts` of `construct-manager` skips it in the line of a field write (D7 adds its line).
- `tick-case.ts` and `frame-case.ts` of `bench` read field writes only.

### D6. The product change needs no new input

The wrapped product store applies the `add-asset` write, and `productChanges` sends the new asset to `play` as `store/add-asset`, before the `set-field` inputs. A test of `productChanges` covers this order.

### D7. The terminal line

`attachScriptHost` prints one line for each `add-asset` write: `wishem: the script <name> added the asset <asset ID> (input <seq>, <type>)`, with ` in the product` after the asset ID when the write has `store`. No line shows after `hub/rewind`.

### D8. The check of a script

`HandlerResult` has no `newAssets`, and `TaskResult` has it. TypeScript does not check the excess keys of a returned object, so `default-export.ts` of `agent` gives a problem when the code has no TypeScript error: for each handler that is not a task and whose result type has the property `newAssets`, `The handler "<name>" returns "newAssets", but only a task can add assets.` A handler is a task when its type has the property of `TASK_MARK` or its call signatures return a `Promise`. The loop of the unknown prop names skips `newAssets` for each handler, so a pure handler gets one problem. For a default export whose initializer is an object literal, the check also reads the inferred return type of each function of the literal. The check reads no other form. The update subsystem refuses the result of such a handler when it runs.

### D9. The guide

- `tasks`: an item `newId` in "The context of a task", an item `newAssets` in the list of the differences of "The writes of a task", and a new section "New assets" at the end of the topic, after "Example". The section gives the form, `product: true`, the order, a reference in the same result, the refusal texts, no write after a refusal, the replay, and one `ts` example. The example of "Example" stays the first `ts` block.
- `script-api`: the item of the reserved name names `newAssets`, and says that only a task result holds it, with the fault text.
- `guide-check.test.ts` gets a second fixture of `tasks.md`, with the sidecar and the definitions of the new example. The `target` field requires `bytes` of the type `bytes` that accepts `image/*`.
- `guide-topics.test.ts` gets the checks of the spec. Its test of one `ts` block, and `task-wish.fixture.test.ts` of `workbench-app`, read the first `ts` block only.

## Interfaces

### The types of scripts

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
  /** `true`: the asset goes into the product. Only a task of a workbench with a product. */
  readonly product?: boolean
  readonly enabled?: boolean
  readonly components: readonly ResultAssetComponent[]
}
export type TaskResult<P, R extends object = ScriptRefs> =
  string extends keyof P ?
    Readonly<Record<string, PropValue | Through<R> | readonly ResultAsset[]>> & {
      readonly through?: Through<R>
      readonly newAssets?: readonly ResultAsset[]
    }
  : HandlerResult<P, R> & { readonly newAssets?: readonly ResultAsset[] }
export interface TaskContext<E, R, S> {
  // ... the members of main
  newId(kind: 'asset' | 'component'): string
}
// TaskHandler and Task return Promise<TaskResult<P, R> | undefined | void>.
export const SCRIPT_RESERVED_PROP_NAMES = ['through', 'newAssets'] as const
```

The untyped branch is necessary: an intersection of the index signature of `HandlerResult` with `newAssets` fails the type check of an untyped task.

### The signatures of update

`@thrashplay/wishem-update` (`src/part.ts`, `src/task-result.ts`):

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

`runTask` adds `newId` to the context. `TaskServices` and `ScriptWrite` do not change.

## Data Model

The persisted model schema does not change: a new asset is an `Asset` of `core`.

```mermaid
classDiagram
  TaskResult "1" --> "0..*" ResultAsset : newAssets
  ResultAsset "1" --> "0..*" ResultAssetComponent : components
  TaskResult ..> StoreWrite : writeResult
```

New: `TaskResult`, `ResultAsset`, `ResultAssetComponent`. Modified: `StoreWrite`, `TaskContext`.

## Sequence

```mermaid
sequenceDiagram
  participant TP as Task process
  participant H as Workbench hub
  participant U as Update (script process)
  participant P as Product construct play
  TP->>H: tasks/result with newAssets (after the secret guard)
  H->>U: apply
  alt each write is valid
    U-->>H: writes (add-asset, then set-field)
    H->>H: the stores apply them, storage writes both folders
    H->>P: store/add-asset, store/set-field (construct manager)
  else a write is refused
    U-->>H: no write, taskResult.error
  end
```

## Examples

The result of the first `generate` of the fixture of "The test guide" (IDs shortened). The product type is `Image` of `sample-product`, and its field has the label `bytes`:

```json
{
  "newAssets": [
    {
      "id": "a_7c…",
      "components": [
        { "id": "c_1a…", "type": "<Image>", "fields": { "<bytes>": "sha256-…" } },
        { "id": "c_2b…", "type": "<Generation>", "fields": { "<prompt>": "a red ring" } }
      ]
    },
    {
      "id": "a_9d…",
      "product": true,
      "components": [{ "id": "c_3c…", "type": "ct_2835dcbe-2648-4881-90d5-75a8893d41c2", "fields": {} }]
    }
  ],
  "outputs": ["a_7c…"],
  "picked": "a_7c…",
  "target": "c_3c…",
  "through": { "target": { "bytes": "sha256-…" } }
}
```

The terminal: `wishem: the script Generator added the asset a_9d… in the product (input 9, tasks/result)`. An error: `wishem: the task broken of c_5e… failed: <the refusal text of the store>`.

## Failure Modes

| Failure                                                         | Behavior                                                          | Recovery                               |
| --------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------- |
| A form problem, a taken ID, or `product` with no product target | `TypeError` in `writeResult`; entry `failed`; no write            | Correct the script; run the task again |
| The store refuses a new asset (type, value, hash)               | `InputRefusedError`; entry `failed` with the store text; no write | Same                                   |
| A later own prop or `through` write fails                       | No write, also no new asset                                       | Same                                   |
| The result holds a secret                                       | Refused by the guard, which walks `newAssets`                     | Do not return the key                  |
| A rewind or a replay                                            | The recorded result applies with its IDs; no task runs            | Not needed                             |
| A product construct refuses `add-asset`                         | The construct manager logs the refusal                            | Restart `play`                         |

The apply is not idempotent: a second apply of the same result fails on the taken IDs. The hub applies each recorded input one time, and the runner sends one result for each run.

## Migration Plan

No data migration. A prop map with the name `newAssets` fails its load with the reserved-name error. Task 1 searches each fixture and the sample product for this name.

## Package Impact

| Package                                | Private | Bump  | Why                                                          |
| -------------------------------------- | ------- | ----- | ------------------------------------------------------------ |
| `@thrashplay/wishem-scripts`           | yes     | minor | `TaskResult`, `ResultAsset`, `newId`, the reserved name      |
| `@thrashplay/wishem-update`            | yes     | minor | the apply of `newAssets`, the refusals, `newId` of `runTask` |
| `@thrashplay/wishem-construct-manager` | yes     | minor | the terminal line of a new asset                             |
| `@thrashplay/wishem-agent`             | yes     | minor | the check problem; the topics `tasks` and `script-api`       |
| `@thrashplay/wishem-bench`             | yes     | patch | code change: the two cases read field writes only            |
| `@thrashplay/wishem-workbench-app`     | yes     | patch | the README lines; the tests                                  |
| Each other dependent (below)           | yes     | patch | it depends on `scripts`                                      |

The other dependents: `@thrashplay/wishem`, `@thrashplay/wishem-command`, `-docs-check`, `-pixi-page`, `-product-build`, `-renderer-godot`, `-renderer-react`, `-sample-product`, `-three-renderers`, and `-workbench`. No published package changes. The architecture document does not change: no package, process, relationship, or import between packages changes. The READMEs of `scripts`, `update`, `construct-manager`, `agent`, and `workbench-app`, and the blueprint (`docs/concepts.md`, `docs/glossary.md`), change.

## The test guide

Use Node.js 26, and run each command from the root of the repository. The fixture `nodejs/wishem/workbench-app/tests/fixtures/task-assets/` holds:

- `workbench/model`: the types `Generator` (`prompt`; `service`; `target`, a `component` field that requires `bytes` of the type `bytes` that accepts `image/*`; `outputs`, an `asset-list` that requires `Generation`; `picked`, an `asset`), `Generation` (`prompt`), and `Image` (`bytes`, accepts `image/png`), and one entity with a `Generator` whose `service` is `http://127.0.0.1:5383/v2/create-image-pixen`.
- `workbench/scripts/Generator.ts` with the tasks `generate` and `broken` (sidecar `"secrets": ["fake-image"]`), and `workbench/views/Generator.tsx` with the buttons `generate` and `broken`. `broken` sends no request. It returns a candidate, `outputs` with the candidate, and a product asset whose component has a type that the product does not define.

The product is a copy of `sample-product`. Its type `Image` (`ct_2835dcbe-2648-4881-90d5-75a8893d41c2`) has one field with the label `bytes` (type `bytes`, accepts `image/*`). `<G>` is the ID of the `Generator` component.

1. Run `W=$(mktemp -d)`, `cp -r nodejs/wishem/workbench-app/tests/fixtures/task-assets "$W/project"`, `cp -r nodejs/wishem/sample-product/model "$W/product"`, and write `{"version":1,"secrets":{"fake-image":"fake-key-5f2c"}}` to `$W/secrets.json`. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. It ends with exit code 0.
2. Run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c pnpm --filter @thrashplay/wishem-workbench-app exec wishem-fake-image-service --port 5383 --log "$W/service.log" --sequence`. The terminal shows `fake-image-service: listening at http://127.0.0.1:5383`.
3. Run `WISHEM_SECRETS_FILE="$W/secrets.json" node nodejs/wishem/workbench-app/scripts/start.ts --model "$W/project/workbench/model" --scripts "$W/project/workbench/scripts" --views "$W/project/workbench/views" --product "$W/product" --port 5381 --hub-port 5382`. Open the page at port 5381. Press `Run` in the run area. The run state is `Running`.
4. Click `generate` of the generator. The terminal shows `wishem: the task generate of <G> started`, `wishem: the script Generator added the asset <A1> (input <n>, tasks/result)`, `wishem: the script Generator added the asset <P> in the product (input <n>, tasks/result)`, and `wishem: the task generate of <G> ended`. `$W/service.log` has 1 line with the status 200. `grep -c '"<A1>"' "$W/project/workbench/model/state.json"` and `grep -c '"<P>"' "$W/product/state.json"` each print a number of at least 1.
5. Click `generate` again. The terminal shows one new `added the asset <A2>` line and no new `added the asset` line with `in the product`. `$W/service.log` has 2 lines. In the product panel, set `Model` to `Workbench` and select the entity `Generator`. The panel shows each ID in its short form. `outputs` lists `<A1>` and `<A2>`, `picked` is `<A2>`, and `target` names a component in the asset `<P>`. Set `Model` to `Product`. In the assets section, the thumbnail of `<P>` shows the second PNG (`#ef4444`).
6. Run `node nodejs/wishem/workbench-app/scripts/link-rewind.ts --component <G> --url ws://127.0.0.1:5382/link`. It rewinds to the input before the mark of the second `generate`, and then back to the last input. A `fields:` line names each field by its ID: `outputs` is `fld_c82f1b9e-7d45-4036-9c1b-6a0e5f4d8a29`, and `picked` is `fld_2e6a9c04-f1b8-4d57-b3e6-8c5a0d7f1e93`. The first `fields:` line holds `outputs` `["<A1>"]` and `picked` `<A1>`. The second `fields:` line holds `outputs` `["<A1>","<A2>"]` and `picked` `<A2>`. `$W/service.log` still has 2 lines, and the terminal shows no new `started` line. In the assets section of the model `Product`, the thumbnail of `<P>` shows the second PNG.
7. Run the two `grep -c` commands of step 4. Click `broken`. The terminal shows `wishem: the task broken of <G> failed: ` with a text that holds `which is not defined`, and no `added the asset` line. With `Model` at `Workbench`, `outputs` of the generator lists `<A1>` and `<A2>` only. Run the two `grep -c` commands again. `broken` changes no count.
8. Stop the workbench and the service with Ctrl+C. Run `grep -rc fake-key-5f2c "$W/project" "$W/product"`. Each count is 0.

Automated test: `nodejs/wishem/workbench-app/src/start.task-assets.guide.test.ts` (real `startWorkbench` with the script process and the task process, the in-process fake image service on port 0, a link client, and the product construct `play`) does steps 3 to 8 with link inputs in place of the clicks and of `link-rewind.ts`. It also replays the record in a new hub with `src/test/replay-record.ts`. The models of the replay equal the models of the first hub, with the same IDs, and the service gets no new request. The rewind goes to the input before the mark of the second `generate`, so `outputs`, `picked`, and the product hash differ from the current values.

Limits (expected time): the start 24 s (8 s), `play` 15 s (5 s), each of the 3 task waits 8 s (2 s), each of the 2 rewinds 5 s (1 s), the replay 15 s (3 s), the stop 15 s (3 s). The sum is 103 s. The test timeout is 130 s, below the 140 s limit of `heavy.mjs`. The test kills each process that it started, on a pass and on a failure, and checks that no process of its folder stays. It needs no hold point: it sends no signal and no event during a start. The implementer runs the test 5 times (3 plain, 2 with `under-load.mjs`), and breaks the apply of `newAssets` once to show a failing run.

## Other work and open bugs

### PR #1418

PR #1418 (`1358-tasks-guide`) changes the topic `tasks`. Task 3 starts after #1418 merges: merge `main` into this branch first. Do not rebase on its draft branch. The delta of `wishem/agent/guide` MODIFIES three requirements of #1418. When the merged text of a requirement differs from the copy in the delta, copy the merged text again and add the same changes. Meeting points: `agent/guide/tasks.md`, `agent/src/guide-check.test.ts`, `agent/src/guide-topics.test.ts`, `workbench-app/src/task-wish.fixture.test.ts`, and `workbench-app/README.md`.

### PR #1566

PR #1566 (#975, `eachImage`) adds a member to the context of a task. Meeting points: `scripts/src/task.ts`, `scripts/src/index.ts`, `scripts/src/task.types.test.ts`, `scripts/README.md`, `update/src/run-task.ts` and its test, `update/README.md`, `construct-manager/README.md`, `agent/guide/tasks.md`, `agent/src/guide-check.test.ts`, `agent/src/guide-topics.test.ts`, and `workbench-app/README.md`. Both changes only ADD to `wishem/update/tasks` for the context. The change that merges second merges `main` and keeps both members.

### Open bugs

This change makes no fix and no change for these bugs:

- #1576 (the script check accepts `// @ts-ignore`) is in `agent/src/check/`, the module of D8.
- #1567 (an undo can pause the running product) is in the path from a product change to a running construct, which D6 uses.
- #1058 (a list value with `toJSON` or a Proxy ends the process) is in the result path of a handler. A task result arrives as JSON data, and D5 copies each value of `newAssets`.
