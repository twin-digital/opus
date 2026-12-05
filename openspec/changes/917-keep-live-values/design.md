# Design

## Context

See `proposal.md` for the reason. The construct manager (`construct-manager/src/construct-manager.ts`) calls `productChanges(before, after)` (`construct-manager/src/product-changes.ts`) in two places: `submitChanges` after each input that changes the part `product`, and `stepBack` after the `hub/rewind` of a step back. `productChanges` gives part inputs when `needsReplace` is false. `needsReplace` is true when the definitions differ, when the kept entities or assets change their order or their list of component IDs and types, or when an added owner reuses a component ID of a removed owner. Then it gives one `store/replace-model`, which sets each live value back to its authored value.

The proof on `main` (a2242899) is in `design-record.md`. A probe with a paused `play` (count `25`) showed that each of these inputs sends one `store/replace-model`, and the count is then `0`: `product/add-component-type`, `add-field`, `add-component`, `remove-component`, `remove-field`, `remove-component-type`, a hand edit of a type label, and a `hub/rewind` that undoes `add-component-type` (the count is `0`, not `30`). `product/set-field` and `product/add-entity` send part inputs, and the count stays `25`.

The same cause resets the values for each source: agent tool, client input, hand edit of a definition file or of `state.json`, undo of a wish, and step back (`stepBack` sends `productChanges(first.given, item.given)`). A code write (#1013, #1015) changes the part `code` or `product-code`, not `product`. The spec `wishem/workbench/code-state` already requires that a reload keeps the live state.

## Goals / Non-Goals

**Goals:**

- Each change of the definitions, and each added or removed component of a kept entity or asset, keeps the live values of each other value, in a running or a paused product construct.
- One rule for each source: tool, client, hand edit, undo, step back.

**Non-Goals:**

- A new order of entities, assets, or components, a component that keeps its ID and gets a different type, and a component ID that moves. They still send `store/replace-model`. No tool makes them.
- The live values of a component that the change adds or removes. An added component has its authored values. A removed component is gone.

## Decisions

### D1. A store input that replaces the definitions

The store gets `<storeId>/replace-definitions` with the payload `{ definitions }`. The handler:

1. Refuses a payload that is not an object (`The payload is not an object` at `payload`), or whose `definitions` is not an array (`The payload has no "definitions" list` at `payload`, `definitions`).
2. For each component of each entity and each asset, keeps a value only when the new definition of the type of the component holds a field with the same ID, and that field has the same `type`, `accept`, and `requires` (compare with `isEqual`) as the field of the current definition. It removes each other value. An owner with no removed value stays the same object. A list with no changed owner stays the same object.
3. Checks the result with `check` (`validateModel`). A component of a type that the new list does not hold makes the model not correct, so the store refuses the input.
4. Returns the same part when the result is equal to the part (as `replaceModel` does).

The handler is pure, so the record and a replay give the same part. The update subsystem takes its store input types from `store.inputs`, so the workbench and each product construct get the new type with no other change.

### D2. When `productChanges` still replaces the model

`needsReplace(before, after)` is true only when one of these is true:

- The entities that the two models both hold are not in the same order. The same for the assets.
- In an owner that the two models both hold, the components that it keeps (the same ID in the owner in `before` and in `after`) are not in the same order, or one of them has a different type.
- An added component (a component of an added owner, or a component that a kept owner gets) has an ID that `before` holds anywhere. This replaces `reusesRemovedComponentId`.

The definitions are not in the condition.

### D3. The inputs of a change, in order

`productChanges` gives the inputs in this order. Steps 1, 4, 8, and 10 are new or changed. The others are the steps of `main`, with the changes that the list gives. The store accepts each input, and the model is correct after each input.

1. When the definitions differ: `replace-definitions` with `first`. When a component of `before` (of an entity or an asset, also of a removed owner) has a type that `after` drops, `first` is `after.definitions`, and then each type of `before.definitions` that `after` does not hold (all of them, in the order of `before`). Else `first` is `after.definitions`. Step 1 removes the value of each field that `first` does not hold or holds with a different `type`, `accept`, or `requires`. "A changed field" below means such a field.
2. `add-asset` for each added asset (as on `main`).
3. `add-entity` for each added entity (as on `main`).
4. `add-component` for each component that a kept owner gets, in the order of `after`, owner by owner (entities, then assets). The payload has `entity` or `asset`, the component with its authored values and flag, and `index`. The index is the position after the previous component of `after` in the current list of the owner (the list of `before` with the components that step 4 added, and with the removed components still in it), or 0. Omit `index` when the position is the end.
5. `set-field` and `clear-field` for the changed values of the kept components, matched by component ID, not by index. Also `set-field` for each authored value in `after` of a changed field, also when the value equals the value in `before`. No `clear-field` of a value that step 1 removed (the store refuses a `clear-field` of a field that the type does not hold).
6. `set-field` for the values that waited in steps 2 to 4.
7. The flags of the kept owners and of the kept components, matched by component ID.
8. `clear-field` of each value that blocks a removal in step 9: a value of a removed owner, or of a component that step 9 removes, that names a different removed owner, or that names a kept asset which loses a component of the type that the field `requires`. Skip a value that step 1 removed. A removed type with a component stays in `first`, so its values get this clear.
9. `remove-component` for each component that a kept owner loses (entities, then assets), then `remove-entity`, then `remove-asset` (as on `main`).
10. Only when step 1 kept a type that `after` drops (a component of `before` has the type): `replace-definitions` with `after.definitions`. Else the change has one `replace-definitions`, the one of step 1.

A value waits for the `set-field` of step 6 (it is not in the add input of steps 2 to 4) when it names an entity or an asset that is not yet in the store, or when it names a kept asset that holds no component of the type that the `asset` field `requires`. That asset gets the component in step 4.

Step 1 makes each new type and field exist before an addition uses it, and keeps each dropped type that a component of `before` has until step 10. A removed component that a `component` field names is not a problem: the store does not check that reference (spec `wishem/core/store`, "A removal does not depend on a component reference").

### D4. What a value gets

| Change                                             | The value in the running product construct                        |
| -------------------------------------------------- | ----------------------------------------------------------------- |
| A kept field of a kept component                   | Its live value, or the authored value when the change sets it     |
| A removed field                                    | No value                                                          |
| A new field                                        | The authored value of `after`, or no value (`addField` sets none) |
| A field with a new `type`, `accept`, or `requires` | The authored value of `after`, or no value                        |
| A new label, a new order of types or fields        | Its live value                                                    |
| A new component (also one that an undo puts back)  | Its authored values                                               |
| A removed component                                | Gone                                                              |

The update subsystem compares the state before and after each input, so a removed value of a mapped prop gives `changed` to a started live component, and a new live component gets `start`. This is the behavior that `guide/script-api.md` gives for each tool.

### D5. The guide and the system prompt

`agent/guide/script-api.md`, section "The events that a change tool causes": the item of `addComponentType` and `addField` ends after "A kept component gets `changed` only for a mapped prop whose value changed." The paragraph "Live values" becomes:

> **Live values.** `addComponentType`, `addField`, `addComponent`, and `removeComponent` keep the live values of a running product, also of a paused one. A removed field or component loses its value. A new field or component gets its authored value, or no value. A field with a new `type`, `accept`, or `requires` gets its authored value, or no value. No tool gives a new order of entities or components, or a new type for a component that keeps its ID. Such a change sets each live value back to its authored value.

`agent/prompt/system.md`: remove the line that starts with "`addComponentType`, `addField`, `addComponent`, and `removeComponent` set the live values". Add no rule in its place.

## Interfaces

`@thrashplay/wishem-core` (`core/src/store.ts`, exported from `core/src/index.ts`):

```ts
export interface ReplaceDefinitionsPayload {
  definitions: ComponentTypeDefinition[]
}

export interface StoreInputs {
  // ...the eighteen functions of main
  replaceDefinitions(payload: ReplaceDefinitionsPayload): Input
}

// storeInputs(id).replaceDefinitions(payload) => { type: `${id}/replace-definitions`, payload }
// OPERATIONS gets 'replace-definitions' after 'remove-component'; the store applies nineteen inputs.
```

`@thrashplay/wishem-construct-manager` (`src/product-changes.ts`): the signature does not change.

```ts
export const productChanges: (before: Model, after: Model, storeId?: string) => Input[]
```

## Data Model

The model types do not change. The change adds one payload type.

```mermaid
classDiagram
  class ReplaceDefinitionsPayload {
    definitions: ComponentTypeDefinition[]
  }
  class ComponentTypeDefinition {
    id
    label
    fields: FieldDefinition[]
  }
  class FieldDefinition {
    id
    type
    accept?
    requires?
  }
  ReplaceDefinitionsPayload --> "*" ComponentTypeDefinition
  ComponentTypeDefinition --> "*" FieldDefinition
```

New: `ReplaceDefinitionsPayload`. The other two are context.

## Sequence

```mermaid
sequenceDiagram
  participant A as Agent tool or person
  participant W as Workbench hub (part product)
  participant M as Construct manager
  participant P as Product construct process (play)
  A->>W: product/add-field (source: wish, client, or product-files)
  W-->>M: applied, part product changed
  M->>M: productChanges(given, product)
  M->>P: store/replace-definitions (source construct-manager)
  P-->>M: ok
  Note over P: count stays 25
  A->>W: hub/rewind (undo)
  W-->>M: applied, part product changed
  Note over M: undo of a type that a component has
  M->>P: store/replace-definitions (first), store/remove-component, store/replace-definitions (last)
  Note over M: undo of a type with no component: one store/replace-definitions
  alt the store refuses an input
    P-->>M: refused with problems
    M->>W: constructs/report with the message, then the next input
  end
```

## Examples

A definitions input to the store of a product construct, through the link:

```json
{
  "type": "store/replace-definitions",
  "payload": {
    "definitions": [
      {
        "id": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
        "label": "Ticks",
        "fields": [{ "id": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705", "label": "count", "type": "number" }]
      },
      {
        "id": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512",
        "label": "Color",
        "fields": [{ "id": "fld_694d6cb2-97e8-444e-961e-aa76744837fb", "label": "color", "type": "string" }]
      }
    ]
  }
}
```

Result: `{ "ok": true, "seq": 41 }`. The count keeps its live value.

A refusal (no `Color` type while the sample entity has a `Color` component):

```json
{
  "ok": false,
  "reason": "invalid",
  "problems": [
    {
      "message": "Component c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94 of Entity e_99969ed3-f499-4dbb-bf6d-958db4542884 has the type \"ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512\", which is not defined",
      "path": ["entities", 0, "components", 1, "type"]
    }
  ]
}
```

The terminal of the workbench then shows `wishem: construct play: the change of the product was refused: <message>`.

## Failure Modes

| Failure                                                                                   | Behavior                                                                                           | Recovery                                                                                              |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| A client input through `constructs/send` added a component of a type that step 10 removes | The construct refuses step 10. The manager reports the message and keeps the extra type in `play`. | Stop and start `play`; the start uses the authored model.                                             |
| The construct refuses an input in the middle of a change                                  | As on `main`: the manager reports it and sends the next input. Later inputs can be refused also.   | The same.                                                                                             |
| The process of `play` ends during a change                                                | As on `main`: the construct is failed.                                                             | Run again.                                                                                            |
| The same change twice                                                                     | `productChanges(a, a)` is empty. `replace-definitions` with equal definitions keeps the part.      | None needed. Each input is idempotent except `add-component`, which the store refuses for a taken ID. |

## Migration Plan

No data changes. The record of a product construct holds new input types after the change. A record of `main` replays as before, because `replace-model` stays.

## Package Impact

| Package                                | Published | Bump  | Why                                                                                                                        |
| -------------------------------------- | --------- | ----- | -------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`              | private   | minor | The store input `replace-definitions` and `StoreInputs.replaceDefinitions`.                                                |
| `@thrashplay/wishem-construct-manager` | private   | minor | `productChanges` keeps the live values for definitions and components.                                                     |
| `@thrashplay/wishem-agent`             | private   | patch | The guide topic `script-api` and the system prompt.                                                                        |
| `@thrashplay/wishem`                   | private   | patch | The workbench that it ships keeps the live values (a dependent of `construct-manager` and `core`). No code change.         |
| `@thrashplay/wishem-command`           | private   | patch | A new test with real processes. No code change.                                                                            |
| `@thrashplay/wishem-workbench-app`     | private   | patch | A new test with real processes and a fixture. No code change. The workbench keeps live values through `construct-manager`. |

The changesets are `917-01-replace-definitions` (`core`, minor), `917-02-keep-live-values` (`construct-manager` minor; `wishem`, `wishem-command`, and `wishem-workbench-app` patch), and `917-03-live-values-guide` (`agent`, patch).

No breaking change. No package, process, relationship, or import changes, so the architecture document and its diagrams do not change. The final review still runs `node nodejs/wishem/docs/architecture/render.mjs --check`.

## Related work

- #969 (branch `969-package-inputs`): it changes `core/src/index.ts` (new exports of `packages.ts`), `host-nodejs`, `workbench-app/scripts/start.ts`, and the agent-subsystem spec. This change also adds one export to `core/src/index.ts`: a merge conflict of two lines at most. No behavior meets.
- #878 (branch `878-component-type-panel`, plan 7eb2b458): it changes `agent/prompt/system.md`, the guide topics `sidecars` and `workbench-and-product`, the write tools, and the tests `agent/src/system-prompt.test.ts` and `agent/src/guide-topics.test.ts`. Task 3 of this change also edits both test files and removes one line of `system.md`: a text conflict at most. The panel reads the definitions live and changes none, so its plan already says it does not meet #917.
- #840 (reorder in the product panel) needs move inputs. Until they exist, a reorder sends `store/replace-model`.
- Open bugs: #1213 (asset files of the model folder, `host-nodejs`) touches no file and no behavior of this change; no action. #1215 (`workbench-app/src/start.write-tools.guide.test.ts` flake) is a different file; this change does not edit it. #1085 (a pause behind a rewind, update subsystem) does not meet the step back of D3; no action.

## The test guide

The expected results are the results after the change. On `main`, each count in steps 3 to 7 and 11 is `0` or a count from the authored value (see Context). Each step is also an automated test (named after the step). Each wait is on an event (a part value, a file state, or a line of output), never on a fixed time. Each wait has its own limit of at least 3 times the expected time, and the sum stays under the test timeout. Each test ends each process that it starts, on a pass and on a failure. No step sends an event during a start, so no hold point is needed. Each restore (steps 6 and 8) restores a value that differs from the current one.

Setup: build the command (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-command...`). Copy `nodejs/wishem/workbench/model` to `$T/model`, `nodejs/wishem/sample-product/model` to `$T/product`, and `nodejs/wishem/sample-product/scripts` to `$T/scripts`.

1. `node nodejs/wishem/command/dist/cli.js start $T/model --product $T/product --product-scripts $T/scripts --port 0`. Result: a line `wishem: link at ws://127.0.0.1:<port>/link`.
2. A client of the link sends `constructs/start` for `play` with `running: false`, then `constructs/send` for `play` with `store/set-field` of the count `25`. Result: `play` holds the count `25`.
3. A person edits `$T/product/definitions/ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d.json` and adds the field `{ "id": "fld_00000000-0000-4000-8000-000000000917", "label": "step", "type": "number" }`, and changes the label to `Ticks`. Result: `play` gets one `store/replace-definitions`, its `Counter` type is `Ticks` with two fields, and its count is `25`.
4. The client sends `product/add-component-type` with the type `Speed` (`ct_00000000-0000-4000-8000-000000000917`, no field). Result: the definitions of `play` hold `Speed`, and the count is `25`.
5. The client sends `product/add-component` with a second `Color` component (`c_00000000-0000-4000-8000-000000000917`, color `#b91c1c`) for the sample entity, and then `product/remove-component` for the first `Color` component. Result: `play` holds the new component with `#b91c1c`, has no first `Color` component, and holds the count `25`; it got no `store/replace-model`.
6. The client sends `constructs/send` with the count `30`, and then `hub/rewind` of the workbench to the position before step 4 (the undo). Wait until the file of the `Speed` definition is gone and `state.json` holds the model of step 3. Result: `play` has no `Speed`, holds the first `Color` component with `#1d4ed8` and not the second, and holds the count `30`, not `0` and not `25`.
7. A person removes the field `step` from the definition file. Result: the count of `play` is `30`.
8. Step back across the processes: in `construct-manager.child.test.ts`, `play` runs in a product construct process, pauses after 12 ticks, gets `product/add-field`, and then `constructs/rewind` with `ticks` set to `1`. Result: 11 ticks, the field is in `play`, the count is the count after 11 ticks, and no `store/replace-model`.
9. The workbench with the scripted agent (`workbench-app/src/start.agent.guide.test.ts`, the helpers of the test guide of #876): `play` is paused, 3 steps make the count 3 more than the authored value, and the wish of the fixture `live-values.json` calls `addComponentType`, `addField` (Color), `addComponent` (Color, sample entity), and `removeComponent` (the first Color component). Result: the wish is `done` with 4 changes, the count of `play` did not change, and the next step adds 1. Then an undo. Result: the definitions of `play` and the IDs and types of its components equal the product model before the wish, the `Color` component has its authored color, and the count did not change.
10. Manual step with the real model (not automated): in the workbench with the Claude command, the designer pauses the product with a count of about 5, and asks "add a speed field to the color, and give the entity a second color". Result: the count of the product stays, and the reply of the agent has no warning about live values.
11. The client sends `constructs/send` with `time/set-running` and `running: true`, and waits until the count is above `30`. Then it sends one `product/replace-model` with the current product model, the field `pace` (`fld_00000000-0000-4000-8000-000000000918`, `number`) in `Counter`, and a second `Color` component (`c_00000000-0000-4000-8000-000000000918`, `#0e7490`) for the sample entity. Result: `play` holds the new component, its count is not less than the count before the send, the count then rises above the count that the client read when the component appeared, and the record of `play` has no `store/replace-model`. The terminal has no line "the change of the product was refused".
12. Ctrl+C in the terminal of step 1. Result: the command ends with the exit code 0, and the process of `play` ends.
