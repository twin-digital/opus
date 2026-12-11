# Design

## Context

See proposal.md, "Why". The store of `core` (`src/store.ts`) applies twenty inputs. Each handler gets the part and the payload, refuses with `InputRefusedError`, checks the whole model with `check` (`validateModel`) when a value can break a rule, and gives a frozen part, or the same part when nothing changes. `apply` must give the same part at each replay of the record, so a handler makes no random ID. The callers make the IDs (`use-import.ts` of `workbench-app` makes `a_` and `c_` IDs with `crypto.randomUUID()`).

The name rule is `nameOf` in `workbench-app/src/components/entity-name.ts`: the first `string` field with the label `Name` (case and end spaces ignored) whose value is not empty after a trim, in the order of the components and of the fields. `assetLabel` in `workbench-app/src/components/assets.ts` uses it first, then the file stem, then the type labels, then `Asset`.

`remove-asset` refuses while a use names the asset. The refusal comes from `check`: the validation reports a value that names no asset. A real run on `main` (commit `99a93ca6e`) gives `"ok":false` for `remove-asset` of a used asset, also with `clear: true`, because the store ignores the key `clear` today.

The tool `query` of `agent` (`src/tools/query.ts`) gives each asset with `id`, `enabled`, `uses`, and `components`.

## Goals / Non-Goals

**Goals:**

- One input names an asset, also an asset with no `Name` field. One input removes a used asset.
- One name rule, in `core`, for the store, the tool `query`, and the workbench page.

**Non-Goals:**

- No UI. The asset row (rename, replace, remove) is the change D of the split of #1666.
- The agent tool `removeAsset` does not get `clear`. It needs its own issue.
- No change of the label order of an asset, and no rename of an asset file.

## Decisions

### D1: The name rule moves to `core`

`core` gets `src/names.ts` with `isNameField`, `nameFields`, `nameFieldOf`, and `nameOf` (see "Interfaces"). `nameOf` keeps the behavior of the `workbench-app` function. `nameFieldOf` gives the place of the field that `nameOf` reads. `nameFields` gives each `Name` field of the owner, in order, with its value or no value. `src/index.ts` exports the four.

`workbench-app/src/components/entity-name.ts` removes its own `isNameField` and `nameOf`, and imports `nameOf` from `@thrashplay/wishem-core` for `entityName` and re-exports it, so that each importer of `./entity-name.js` stays the same. The tests of `nameOf` move from `entity-name.test.ts` to `core/src/names.test.ts`. The page behavior does not change. The other alternatives are in `design-record.md`.

### D2: The input `set-asset-name`

The payload is `{ asset, name, ids? }`. The issue and ruling R3 give `{ asset, name }`: `set-asset-name` also takes `ids` `{ componentType, field, component }` for the IDs that it adds, so the change D sends them. The handler `setAssetName` in `store.ts` does these steps:

1. Refuse when the payload is not an object, when `asset` is not a string (`requireString`), when no asset has the ID (`No asset has the ID "<ID>"`, path `payload`, `asset`), when `name` is not a string (`The payload has no string "name" key`), and when `ids` is present and is not an object (`The payload has an "ids" key that is not an object`, path `payload`, `ids`).
2. `trimmed = name.trim()`. `places = nameFields(asset, part.definitions)`.
3. Empty `trimmed`: remove the value of each place that has a string value. No such place: give `part`. The clear of a `string` value needs no `check` (as `isScalarWrite`).
4. Not empty, and `places` is not empty: the target is `nameFieldOf(asset, definitions)`, or else the first place. When the target holds `trimmed`, give `part`. Else set `trimmed`. No `check` is needed.
5. Not empty, and no place: find the type `Name`: the first definition whose label is `Name` (case and end spaces ignored). When that type has no field for which `isNameField` is true, refuse with `The component type "<label>" has no string field "Name"`, path `payload`, `asset` (`<label>` is the label as the definition writes it). Else its first such field is the target field. With no type with the label `Name`, the handler needs `ids.componentType` and `ids.field`, and appends `{ id: ids.componentType, label: 'Name', fields: [{ id: ids.field, label: 'Name', type: 'string' }] }` to the definitions. It always needs `ids.component`, and appends `{ id: ids.component, type, enabled: true, fields: { [field]: trimmed } }` to the components of the asset. A missing ID refuses with `The payload has no string "<key>" key in "ids"`, path `payload`, `ids`, `<key>`. An `ids.component` that a component of the model has refuses with `A component has the ID "<ID>"`, path `payload`, `ids`, `component` (use `takenComponentIds`). Then `check` the whole model: it refuses an ID of the wrong form and an ID of a type that exists. Freeze and give the new part. Each entity, each other asset, and each other definition stays the same object.

The store adds the component at the end of the asset. A `Name` field that the asset gets later from a different component can come before it in the order. Then `nameOf` reads the first one with a value, which is the rule of the page.

### D3: `remove-asset` with `clear`

`RemoveAssetPayload` gets `clear?: boolean`. The handler `removeAsset` refuses a `clear` that is present and is not a boolean (`The payload has no boolean "clear" key`, path `payload`, `clear`), before the check of the asset ID. With `clear: true`, it cleans each entity and each other asset before the filter of the assets:

- For each component, the handler reads the type of each field from the definition of the component type.
- An `asset` value that is the ID: remove the key.
- An `asset-list` value that holds the ID: the list with no such item (`[]` when it was the only item).
- An `image-list` value with an item whose `candidate` is the ID: each such item loses the key `candidate`; each other key stays.
- A `component` value does not change (requirement "A removal does not depend on a component reference").

A component, an owner, and a list with no change stay the same object. Then `check` the new model and freeze it, as today. Without `clear`, or with `clear: false`, the handler is the same as today.

### D4: `storeInputs`

`storeInputs(id).setAssetName(payload)` gives `{ type: '<id>/set-asset-name', payload }`. `storeInputs(id).removeAsset(asset, options?)` gives the payload `{ asset }` with no `options`, and `{ asset, clear }` with `options.clear`. Each existing caller stays the same.

### D5: The name in the tool `query`

In `owners(model.assets, true)` of `query.ts`, each asset gets `name: nameOf(owner, model.definitions)` when that is not `undefined`, with no key else. `nameOf` reads the whole asset before the filter of `componentType`. The key order of an asset is `id`, `name`, `enabled`, `uses`, `components`. The README of `agent` gives the key.

## Interfaces

```ts
// core: src/names.ts (exported from src/index.ts)
export interface NameFieldPlace {
  /** The index of the component in the owner. */
  component: number
  field: Id
  /** The value of the field, or `undefined` when the component has no value for it. */
  value: FieldValue | undefined
}
export const isNameField: (field: FieldDefinition) => boolean
export const nameFields: (owner: ComponentOwner, definitions: readonly ComponentTypeDefinition[]) => NameFieldPlace[]
export const nameFieldOf: (
  owner: ComponentOwner,
  definitions: readonly ComponentTypeDefinition[],
) => NameFieldPlace | undefined
export const nameOf: (owner: ComponentOwner, definitions: readonly ComponentTypeDefinition[]) => string | undefined

// core: src/store.ts (the types exported from src/index.ts)
export interface SetAssetNamePayload {
  asset: Id
  name: string
  /** The IDs of the things that the input adds. The store reads only the IDs that it needs. */
  ids?: { componentType?: Id; field?: Id; component?: Id }
}
export interface RemoveAssetPayload {
  asset: Id
  /** `true` clears each use of the asset in the same input. */
  clear?: boolean
}
export interface RemoveAssetOptions {
  clear?: boolean
}
export interface StoreInputs {
  // ...each existing member, and:
  removeAsset(asset: Id, options?: RemoveAssetOptions): Input
  setAssetName(payload: SetAssetNamePayload): Input
}

// agent: the asset of the result of query
interface QueryAsset {
  id: Id
  name?: string
  enabled: boolean
  uses: number
  components: QueryComponent[]
}
```

## Data model

No persisted schema changes. The type `Name` is a normal component type in a definition file, and the `Name` component is a normal component in `state.json`. The diagram shows what `set-asset-name` adds to an asset with no `Name` field.

```mermaid
classDiagram
  class Asset {
    id: a_
    enabled
  }
  class Component {
    id: c_ (ids.component)
    type
    enabled: true
    fields: Name value
  }
  class ComponentType {
    id: ct_ (ids.componentType)
    label: Name
  }
  class Field {
    id: fld_ (ids.field)
    label: Name
    type: string
  }
  Asset "1" *-- "1..*" Component : new last component
  Component "*" --> "1" ComponentType : type
  ComponentType "1" *-- "1" Field
```

New: none of the types. Modified: none. The input adds instances only.

## Failure modes

| Failure                                                                            | Behavior                                                                                                                                  | Recovery                                                                                                            |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Two callers send `set-asset-name` with no `Name` field                             | The first adds the type and the component. The second reuses the type and adds a second `Name` component when its `ids.component` is new. | The page sends one input for each action. The second name is in the second component, and `nameOf` reads the first. |
| The same input twice (a resend)                                                    | The second gives the same part (the name is equal).                                                                                       | None needed: the input is idempotent once the field exists.                                                         |
| `remove-asset` with `clear: true` and a concurrent `set-field` that uses the asset | The hub applies the inputs one at a time. A later use is refused only if it comes after the removal.                                      | The caller sends again.                                                                                             |

## Examples

A sample run through the link of `wishem start` (the raw client `raw-link.mjs`):

```text
sent: {"t":"submit","request":1,"subsystem":"raw-1","input":{"type":"store/set-asset-name","payload":{"asset":"a_0a55e750-0000-4000-8000-0000000000a1","name":"Gold ring","ids":{"componentType":"ct_0a55e750-0000-4000-8000-0000000000c1","field":"fld_0a55e750-0000-4000-8000-0000000000c2","component":"c_0a55e750-0000-4000-8000-0000000000c3"}}}}
received: {"t":"result","request":1,"result":{"ok":true,"seq":4}}

sent: {"t":"submit","request":1,"subsystem":"raw-1","input":{"type":"store/set-asset-name","payload":{"asset":"a_0a55e750-0000-4000-8000-0000000000ff","name":"Gold ring"}}}
received: {"t":"result","request":1,"result":{"ok":false,"reason":"invalid","problems":[{"message":"No asset has the ID \"a_0a55e750-0000-4000-8000-0000000000ff\"","path":["payload","asset"]}]}}
```

## Package Impact

| Package                                                                                                                                                                                                                                                                                                               | Published | Bump  | Why                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ----- | ---------------------------------------------------- |
| `@thrashplay/wishem-core`                                                                                                                                                                                                                                                                                             | private   | minor | the input `set-asset-name` (changeset 1)             |
| `@thrashplay/wishem-core`                                                                                                                                                                                                                                                                                             | private   | minor | `remove-asset` with `clear` (changeset 2)            |
| `@thrashplay/wishem-core`                                                                                                                                                                                                                                                                                             | private   | minor | the name rule `nameOf` and its helpers (changeset 3) |
| `@thrashplay/wishem-agent`                                                                                                                                                                                                                                                                                            | private   | minor | `name` in the result of `query`                      |
| each other dependent of `core` (`bench`, `clock`, `command`, `construct-manager`, `docs-check`, `host-nodejs`, `pixi-page`, `product-build`, `renderer-godot`, `renderer-pixi`, `renderer-react`, `sample-product`, `scripts`, `three-renderers`, `ui`, `update`, `workbench`, `workbench-app`, `@thrashplay/wishem`) | private   | patch | a dependency changed                                 |

`workbench-app` changes only its import of the name rule. Its patch is in the dependents changeset. The gate runner checks the list against `check-change.mjs`. No breaking change.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code.
- A unit test of the store builds a model with fixed IDs (for example `ct_00000000-0000-4000-8000-0000000000a1`) and checks the part, the same object where the spec says so, and the problem message and path of each refusal.
- A hub test (`store.hub.test.ts`) checks the replay and each rewind of the requirement "The name input and the removal with clear are in the record". The restored value of each rewind differs from the current value.
- The guide test with real processes (Task 4) keeps the margin: each time limit is at least 3 times the expected time, each wait has its own limit below the test timeout, and the test ends each process that it starts, on a pass and on a failure (`endRuns`). It has no hold point, because it tests no signal and no event during a start.
- Five runs: the implementer of Task 4 runs the guide test 5 times, 3 plain runs and 2 runs with `under-load.mjs`, and gives the result line of each run. It breaks the code on purpose once (for example, `clear` ignored), shows the failing run, and restores the code.

## The test guide

The results of Step 1 and of the first input of Step 5 come from a real run on `main` (commit `99a93ca6e`). Each other result is the result after the change. Each step that a program can do is also in the guide test `command/src/cli.asset-name.guide.test.ts`, which runs the same inputs with two differences: the input type prefix is `product/` (not `store/`), and the start command is `wishem start --product` with the helpers of `src/test/bytes-guide.ts`.

Run each command from the root of the worktree, after `pnpm build --filter "@thrashplay/wishem-command..."`. Port 4815 is not in the port table.

### Step 1: a model with a used asset

```sh
export T=$(mktemp -d) M=$PWD/nodejs/wishem
export RAW=$M/docs/milestones/a1-construct/raw-link.mjs U=ws://127.0.0.1:4815/link
export E=e_99969ed3-f499-4dbb-bf6d-958db4542884 A=a_0a55e750-0000-4000-8000-0000000000a1
export H=ct_0a55e750-0000-4000-8000-0000000000b1 P=fld_0a55e750-0000-4000-8000-0000000000b2 B=fld_0a55e750-0000-4000-8000-0000000000b3
cp -r $M/sample-product/model "$T/model"
node $M/command/bin/wishem.js start "$T/model" --port 4815 & S=$!
sleep 3
node $RAW --url $U --once \
  --send "{\"type\":\"store/add-component-type\",\"payload\":{\"componentType\":{\"id\":\"$H\",\"label\":\"Holder\",\"fields\":[{\"id\":\"$P\",\"label\":\"pick\",\"type\":\"asset\"},{\"id\":\"$B\",\"label\":\"bag\",\"type\":\"asset-list\"}]}}}" \
  --send "{\"type\":\"store/add-asset\",\"payload\":{\"asset\":{\"id\":\"$A\",\"components\":[]}}}" \
  --send "{\"type\":\"store/add-component\",\"payload\":{\"entity\":\"$E\",\"component\":{\"id\":\"c_0a55e750-0000-4000-8000-0000000000b4\",\"type\":\"$H\",\"fields\":{\"$P\":\"$A\",\"$B\":[\"$A\"]}}}}"
```

Result: the start prints `wishem: 4 component types, 1 entity` and `wishem: link at ws://127.0.0.1:4815/link`. The three results are `{"ok":true,"seq":1}`, `{"ok":true,"seq":2}`, and `{"ok":true,"seq":3}`.

### Step 2: a name for an asset with no Name field

```sh
node $RAW --url $U --once --send "{\"type\":\"store/set-asset-name\",\"payload\":{\"asset\":\"$A\",\"name\":\" Gold ring \",\"ids\":{\"componentType\":\"ct_0a55e750-0000-4000-8000-0000000000c1\",\"field\":\"fld_0a55e750-0000-4000-8000-0000000000c2\",\"component\":\"c_0a55e750-0000-4000-8000-0000000000c3\"}}}"
sleep 1; cat "$T/model/definitions/ct_0a55e750-0000-4000-8000-0000000000c1.json"
node -p "JSON.stringify(require('$T/model/state.json').assets[0].components)"
```

Result (after the change): `"ok":true`. The definition file has the label `Name` and one field `fld_0a55e750-0000-4000-8000-0000000000c2` with the label `Name` and the type `string`. The asset has one component `c_0a55e750-0000-4000-8000-0000000000c3` with `"enabled":true` and the value `Gold ring`.

### Step 3: a rename, then a stop and a start

```sh
node $RAW --url $U --once --send "{\"type\":\"store/set-asset-name\",\"payload\":{\"asset\":\"$A\",\"name\":\"Silver ring\"}}"
sleep 1; ls "$T/model/definitions" | wc -l
kill $S; wait $S; node $M/command/bin/wishem.js start "$T/model" --port 4815 & S=$!
sleep 3; grep -c "Silver ring" "$T/model/state.json"
```

Result (after the change): `"ok":true`. The folder `definitions` holds 6 files (no second type `Name`). After the start, the start prints `wishem: 6 component types, 1 entity, 1 asset`, and `grep` gives `1`.

### Step 4: an empty name

```sh
node $RAW --url $U --once --send "{\"type\":\"store/set-asset-name\",\"payload\":{\"asset\":\"$A\",\"name\":\"  \"}}"
sleep 1; node -p "JSON.stringify(require('$T/model/state.json').assets[0].components)"
```

Result (after the change): `"ok":true`. The asset keeps the component `c_0a55e750-0000-4000-8000-0000000000c3`, with `"fields":{}`.

### Step 5: a removal without clear, then with clear

```sh
node $RAW --url $U --once --send "{\"type\":\"store/remove-asset\",\"payload\":{\"asset\":\"$A\"}}" | grep result
node $RAW --url $U --once --send "{\"type\":\"store/remove-asset\",\"payload\":{\"asset\":\"$A\",\"clear\":true}}" | grep result
sleep 1; node -p "const s=require('$T/model/state.json'); JSON.stringify([s.assets, s.entities[0].components[2].fields])"
kill $S; wait $S
```

Result: the first input gives `"ok":false` with the problem `Entity e_99969ed3-f499-4dbb-bf6d-958db4542884 has the field "pick" of "Holder", which refers to the asset "a_0a55e750-0000-4000-8000-0000000000a1", and no asset has that ID` (from `main`). After the change, the second input gives `"ok":true`, and the last line is `[null,{"fld_0a55e750-0000-4000-8000-0000000000b3":[]}]`: no asset (`null`: `state.json` has no key `assets`), no `pick`, and an empty `bag`.

## Risks / Trade-offs

- [A model with a type `Name` that a person made for a different use] → The store reuses the first type with the label `Name` when it has a `Name` field. This is the rule of the page, so the label of the asset is the value that the person sees. When that type has no `Name` field, the store refuses the input and adds no second type with the label `Name`, so the model gets no validation warning of two types with the same label.
- [Two `Name` components after two concurrent first names] → `nameOf` reads the first, and an empty name clears both. The page sends one input for each action.
- [`remove-asset` with `clear: true` removes uses that a person did not see] → The change D of #1666 shows the uses before the removal. One undo restores all of them, because it is one input.
- [#1649 changes `store.ts` at the same time] → A merge of two lists and one table. #1649 refuses two types with the same label; this change never adds a second type with the label `Name` (see `design-record.md`).

## Migration Plan

No migration. The existing inputs and their payloads stay valid. A model with no type `Name` gets one only at the first `set-asset-name` of an asset with no `Name` field.
