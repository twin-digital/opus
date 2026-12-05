# Design

## Context

See `proposal.md` for the reason. The brief #954 gives the decisions of the owner: a candidate is an asset of the workbench, and the generator field `outputs` is a list of references to its candidates, in order. `design-record.md` holds the alternatives, the facts that the planner checked on `main`, and the reasons for each decision.

Facts of `main` (98c27b6d), in `design-record.md` "Facts checked on main": `core` has eight field types and one list path (`model.ts`, `validate-model.ts`, `store.ts`). `scripts`, `renderer-react`, `construct-manager`, `agent`, and `workbench-app` each switch over the field types. The code for the assets of the workbench model is in `host-nodejs/src/start-construct.ts`, and no test with real processes covers it.

## Goals / Non-Goals

**Goals:**

- One field type `asset-list` with the same rules as `reference-list` for the form of the list, and the same rules as `asset` for each item.
- The same list inputs and the same list control for the two list types.
- The assets of the workbench model specified and tested with real processes.

**Non-Goals:**

- Generators, the field `picked`, the Generation component, and the push of a result (#956, #957).
- An import into the workbench model. An import goes to the product with each value of the select `Model` (`wishem/workbench/import`).
- A list of images (#973), and the removal of old candidates (#902).
- New tools of the agent for one item of a list. `setField` sets the whole list.
- The fix of the faults of the asset files (#1213).

## Decisions

### D1: The field type `asset-list`

The name is `asset-list`, next to `reference-list`. It is after `asset` in `FIELD_TYPES`, so the order of the specification is `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, `component`. The value is a JSON list of asset IDs (`FieldValue` already holds `readonly Id[]`). `requires` is the ID of a component type, as on an `asset` field, and it applies to each item.

What happens in each case:

- An item names no asset of the model: The model is not correct. The store refuses the input.
- An item names an asset of the other model: The same: a value names only an asset of its own model. The workbench and the product have separate `assets`.
- The same ID two times: The model is not correct. `add-reference` of an ID that the list holds is accepted and keeps the part (no second item).
- An item names an entity ID: The model is not correct (the prefix `a_`). `add-reference` refuses with `No asset has the ID "<ID>"` at `payload.reference`.
- `remove-asset` of an asset in a list: Refused, as for an `asset` value. First `remove-reference`, then `remove-asset`.
- `remove-component` of the required type: Refused when an item then names an asset with no component of that type.
- `replace-definitions` changes `requires`: The value is removed, as for each field whose `type`, `accept`, or `requires` changes (no change of code).
- Undo, rewind, and replay: `add-reference`, `remove-reference`, and `set-field` are inputs of the record. A rewind restores the list and `state.json`.

The list has no cap on its length, as `reference-list` has none. Each item is an ID of fixed size. Do not add a cap: #954 keeps each candidate, and the removal of old candidates is #902.

### D2: The validation, and #1227

`agrees` gives `Array.isArray` for `asset-list` as for `reference-list`. A new branch of `readOwners` reads the items: `checkId(item, 'a', itemThing, itemPath)`, a `Set` for repeats, and one entry in `assetUses` for each item, with `requires` of the field. The value is kept only when its items have no problem, as for `reference-list`. The second pass of `assetUses` gives the problems of an item with its index in `thing` (`... which has an item at the index 1 that refers to the asset "<ID>", ...`).

The same task fixes #1227 in this loop: after the definitions, the validation builds `fieldsById: Map<Id, Map<Id, FieldDefinition>>` once, and `readOwners` uses `fieldsById.get(type.id)?.get(fieldId)`. The second pass uses `assetsById: Map<Id, Asset>` and not `assets.find`. Each map keeps the FIRST field or asset of a repeated ID (as `typesById` and `assets.find` do), so the messages and the order of the problems do not change.

The tests of the fix are in `validate-model.test.ts` and call `validateModel` with a spy that counts the items of each array search of an array with 100 items or more (the spy of `store.test.ts` does not count inside `validateModel`). The quadratic code of `main` counts 2000 times 2000 = 4,000,000. The correct code counts 0 or near 0. The bound is `size * 5` = 10,000 (Task 1.2).

### D3: The list inputs of the store

`locateList` gives the kind of the list: `entity` for `reference-list`, `asset` for `asset-list`. Each other type refuses with `The field "<label>" does not have the type "reference-list" or "asset-list"` at `payload.field`. `addReference` checks `part.entities` or `part.assets` and refuses with `No entity has the ID "<ID>"` or `No asset has the ID "<ID>"` at `payload.reference`. The rest (the end of the list, the same part for an ID that the list holds, `[]` after the last removal) does not change. `withFields` runs the validation, so `requires` refuses an asset with no required component. The type guard of #787 for the items of `locateList` comes with this change (`isIdList`), because the line changes.

No new input type: the panel, the hub record, and the agent subsystem already know `add-reference` and `remove-reference`.

### D4: The generated types

`propType` of `scripts` and `valueType` of `renderer-react` give `asset-list` the type `readonly string[]`, as `reference-list` has in `Values`. A view gets the list of asset IDs as its prop (no picture), so `propType` of `renderer-react` gives `readonly string[] | undefined`, and `hasReference` stays only for `reference` and `reference-list`. A view reads each asset with `wishem.assetComponent(id, type)`, which takes a `FieldValue` that is a string. The React, PixiJS, and Godot renderers pass the value of a field with no special rule as it is, so they need no change.

### D5: `productChanges`

`namedBy` gives one `{ kind: 'asset', id, requires }` for each string item of an `asset-list` value. The rest of `productChanges` uses `namedBy` for the waits (step 5) and the clears (step 7), so a list value waits for an added asset, and is cleared before the removal of an asset that it names or of a component that it requires.

### D6: The agent

- `schemas.ts`: `valueSchema` describes `a list of entity IDs or asset IDs`. `newFieldShape.requires` describes the type `asset-list` with the type `asset`.
- `mcp.ts`: the descriptions of `addComponentType` and `addField` name the `requires` of an `asset` field and of an `asset-list` field. `removeAsset` says that the store refuses it while a field of an entity or an item of a list names it.
- `query.ts`: `uses` counts each string item of an `asset-list` value.
- `guide/model-contract.md`: the table has nine types with the row `asset-list`; the text after it gives `requires` of `asset-list` and that `[]` differs from no value. `guide/assets.md`: the section "The collection and the field types" gives `asset-list`, says that the model of the workbench and the model of the product each have `assets`, that `putImage` and `addAsset` with the target `workbench` keep an asset of the workbench with its bytes, and that a value names only an asset of its own model.

### D7: The panel

`ProductPanel` gives each `asset-list` field the options of `assetListView(model, field)` (new `src/components/asset-list-field.ts`): each asset of the model of the panel that meets `requires`, in the order of the model, with `text` (`assetLabel` · short ID) and `hash` (`assetImageHash`). `asset-field.ts` uses the same `assetLabel` (one rule for the text). `FieldRow` takes the list branch for `reference-list` and `asset-list`; for `asset-list` the items and the select use `assets`, and each item shows a `Thumbnail` with `bytesUrl` (and `initial` of the option, for a specimen). An item whose ID is not an option shows its short ID and `no image`. `assetUses` counts list items. The panel sends `<store>/add-reference` and `<store>/remove-reference` by the path that a `reference-list` uses, so `ProductTool` does not change.

### D8: The assets of the workbench model

The change plans no production code for it. It adds the requirement "The model of the workbench keeps its assets and their bytes" and a test with real processes (`workbench-app/src/start.workbench-assets.guide.test.ts`) through `startWorkbench`, the tool server, and a link client. The expected results are the results after the change, and no run on `main` gives them. When the test shows that a workbench asset does not work, the implementer fixes it in this change (it is in the scope of #955) and adds a patch changeset for the package that changed. The undo of a wish is a rewind (`agent/src/runner/undo.ts`), so the rewinds of the test guide cover it. The change also updates the docs that name the assets of the product only (Task 5).

## Interfaces

`@thrashplay/wishem-core` (`src/model.ts`):

```ts
export type FieldType =
  'string' | 'number' | 'boolean' | 'reference' | 'reference-list' | 'bytes' | 'asset' | 'asset-list' | 'component'

export interface FieldDefinition {
  id: Id
  label: string
  type: FieldType
  accept?: string[]
  /** On an `asset` field and an `asset-list` field: the ID of a component type. On a `component` field: the fields that the target must have. */
  requires?: Id | FieldRequirement[]
}
```

`@thrashplay/wishem-core` (`src/store.ts`):

```ts
export interface ReferencePayload {
  component: Id
  /** The ID of a `reference-list` field or of an `asset-list` field. */
  field: Id
  /** The ID of the entity, or of the asset for an `asset-list` field, to add or to remove. */
  reference: Id
}
```

`@thrashplay/wishem-workbench-app` (private, `src/components/asset-list-field.ts` and `FieldRow.tsx`):

```ts
export interface AssetOption {
  id: Id
  /** For example `Image, Generation · a_5f0e1d2c`. */
  text: string
  /** The hash of the first image of the asset. */
  hash?: string
  /** The first state of the thumbnail. For a specimen only. */
  initial?: 'loading' | 'not-shown' | 'held'
}

/** The assets of the model that meet `requires` of the field, in the order of the model. */
export const assetListView: (model: Model, field: FieldDefinition) => { assets: AssetOption[] }

export interface FieldRowProps {
  // ...the props of main
  /** The assets that an `asset-list` field can name, and the text and the image of each item. */
  assets?: readonly AssetOption[]
  /** The address of the bytes of a hash, for the thumbnails of an `asset-list` field. */
  bytesUrl?: (hash: string) => string
}
```

`InspectedComponent.targetFields[fieldId]` (`EntityInspector.tsx`) becomes `{ groups?: readonly ComponentOptionGroup[]; reference?: ReferenceState; assets?: readonly AssetOption[] }`. An `asset-list` entry has `assets` and no `groups`. `EntityInspectorProps` gets `bytesUrl?`, which `ProductPanel` passes from its own prop.

## Data Model

New: the field type `asset-list` (a `FieldValue` that is a list of asset IDs). Modified: the relationship "Uses" from `FieldValue` to `Asset` has the mark "zero or more" at `Asset`. The entity diagram of the model folder (`docs/architecture/render.mjs`, `entitiesModelFolder`) changes the mark and its text in Task 1.

```mermaid
erDiagram
  ComponentTypeDefinition ||--o{ FieldDefinition : has
  Component }o--|| ComponentTypeDefinition : "has the type"
  Entity |o--o{ Component : holds
  Asset |o--o{ Component : holds
  Component ||--o{ FieldValue : holds
  FieldValue }o--|| FieldDefinition : "is a value of"
  FieldValue }o--o{ Entity : "Refers to"
  FieldValue }o--o{ Asset : "Uses (asset, asset-list)"
  FieldValue }o--o| Component : Names
```

```mermaid
classDiagram
  class FieldDefinition {
    id: Id
    type: FieldType
    requires?: Id | FieldRequirement[]
  }
  class AssetListValue {
    <<FieldValue>>
    readonly Id[]
  }
  FieldDefinition <.. AssetListValue : type asset-list
  AssetListValue --> "0..*" Asset : item names
  Asset --> "0..*" Component : components
```

## The path of a change of a list

```mermaid
sequenceDiagram
  participant P as Page (product panel)
  participant H as Hub of the workbench construct
  participant S as Store store
  participant M as Storage subsystem of the workbench model
  P->>H: store/add-reference { component, field, reference: a_third }
  H->>S: apply
  alt the asset exists and meets requires
    S-->>H: next part (list + a_third)
    H-->>P: accepted, then the part store
    H->>M: the part store
    M->>M: write state.json of the workbench model
  else no asset, an entity ID, or no required component
    S-->>H: InputRefusedError (problem at payload.reference or at the item)
    H-->>P: rejected with the problems
    P->>P: row shows "The value is not saved." and the problem
  end
```

## Failure Modes

| Failure                                                                                                       | Behavior                                                                                     | Recovery                                                               |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| A client removes the asset before the store applies the `Add` (a race)                                        | The store refuses `add-reference`; the row shows the refusal; the list does not change       | The designer selects a different asset                                 |
| A hand edit of `state.json` puts an entity ID or a repeat into the list                                       | The storage subsystem sends the model, the store refuses it, and the storage keeps the file  | The person corrects the file (the rule of a refused hand edit of main) |
| A second `add-reference` of an ID that the list holds, or a `remove-reference` of an ID that it does not hold | Accepted, the part is the same object (idempotent)                                           | None needed                                                            |
| A write of the asset file of the workbench fails or races a hand save                                         | The rules of `wishem/host-nodejs/byte-storage` of main; #1213 covers the race                | #1213                                                                  |
| The workbench stops during an `Add`                                                                           | The row shows `The value is not saved. The workbench does not run. Start it, and try again.` | The designer starts the workbench                                      |

## Examples

A link client sends, and the hub accepts:

```json
{
  "type": "store/add-reference",
  "payload": {
    "component": "c_6b1f0c2e-3a4d-4e5f-8a9b-0c1d2e3f4a5b",
    "field": "fld_0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    "reference": "a_7c8d9e0f-1a2b-4c3d-8e4f-5a6b7c8d9e0f"
  }
}
```

The result: `{ "ok": true, "seq": 14 }`, and `state.json` of the model folder of the workbench holds the list with the new ID last.

The same input with the ID of an entity:

```json
{
  "ok": false,
  "reason": "invalid",
  "problems": [
    {
      "message": "No asset has the ID \"e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2\"",
      "path": ["payload", "reference"]
    }
  ]
}
```

`remove-asset` of a candidate in the list gives `reason: "invalid"` and one problem. Its path is `entities`, the index of the entity, `components`, the index of the component, `fields`, the field ID, and the index `0` of the item. Its message is `Entity <ID> has the field "outputs" of "Generator", which has an item at the index 0 that refers to the asset "<ID>", and no asset has that ID`.

## UI

The list control of a list of references, with a thumbnail in each item (`design-record.md` gives the options).

```
outputs        ASSET-LIST
               ┌────┐ Image, Generation         [Remove]   [Clear]
               │ ▓▓ │ A_5F0E1D2C
               └────┘
               ┌────┐ Image, Generation         [Remove]
               │ ░░ │ A_7C8D9E0F
               └────┘
               [ Image, Generation · a_9e8d7c6b  v ] [Add]
```

- Components: `FieldRow` (new branch content), `Thumbnail` (no change), `Button` (no change). No new token.
- States: the items with images; `empty list`; `no value`; saving (each button and the select disabled, `aria-busy="true"`, the label `Saving`); not saved (the alert line); no change function (each control disabled); an item with no image (`no image` in the thumbnail); loading and not shown of the thumbnail. Light mode and dark mode.
- Narrow viewport: the row follows its container (`@lg`). Below 512 pixels, the control spans the two columns. The text of an item wraps beside the thumbnail, and `Remove` stays in view. The test guide checks a page 320 pixels wide.
- Keyboard and focus: the rules of the list control of main. After a `Remove`, the focus goes to the `Remove` of the next item, or of the last item, or to the select. After an `Add` that empties the select, the focus goes to the last `Remove`. The thumbnail is decorative and not in the tab order.
- Style guide: the seven specimens of `wishem/design-system/component-catalog` "The style guide shows the field row of a list of assets", in `src/style-guide/sections/components/ProductPanelSpecimens.tsx` (the group `product`), with images of `data:` URLs. They are the specimens of the items with images, the empty list, no value, saving, not saved, no change function (each control disabled), and the thumbnail states (no image, `initial: 'not-shown'`, `initial: 'held'` for loading). The screenshots are `tests/__screenshots__/components-product-{light,dark}.png`, and the axe test of the group `product` covers them. `Components.tsx` and `style-guide.spec.ts` do not change.

## Package Impact

| Package                                | Published | Bump  | Changeset                                  |
| -------------------------------------- | --------- | ----- | ------------------------------------------ |
| `@thrashplay/wishem-core`              | no        | minor | The type and the list inputs               |
| `@thrashplay/wishem-core`              | no        | patch | The validation time (#1227)                |
| `@thrashplay/wishem-scripts`           | no        | minor | One with `renderer-react`: generated types |
| `@thrashplay/wishem-renderer-react`    | no        | minor | The same changeset                         |
| `@thrashplay/wishem-construct-manager` | no        | minor | `productChanges`                           |
| `@thrashplay/wishem-agent`             | no        | minor | Schemas, `query`, guide topics             |
| `@thrashplay/wishem-workbench-app`     | no        | minor | The row, the uses, the style guide         |
| `@thrashplay/wishem-host-nodejs`       | no        | none  | README only                                |

Task 5 has no changeset (a README and a test). A fix that Task 5 needs adds a patch changeset of the package that it fixes. No change is breaking: a model of `main` stays correct, and no input or export goes away. A consumer that switches over `FieldType` with no default branch gets a type error for the new member; the packages in the table are the ones that do so.

## Tests and fixtures

- Each wait in a test with real processes has its own limit of at least 3 times the expected time, and the sum of the limits is less than the timeout of the test. A wait for a write of the asset files waits for the call of `onAssetWrite` whose paths hold the file of the test, not for the next call (#1183).
- A test of a rewind targets the sequence number BEFORE the input to undo (`seq - 1`, as `s10 - 1` in `start.asset-tools.guide.test.ts`) and uses a history in which each restored value differs from the value before the rewind (for example the list `[first, second]` against `[second]`).
- A test with real processes leaves no process behind on a pass or a failure. It closes the workbench and kills the process group of each child that it starts.
- The tests with real processes also run with Node.js 26.
- An implementer that writes a test of real processes after its code breaks the code on purpose once, shows the failing run, and restores the code.
- Constants of the tests: the type `Image` of the fixture (`bytes` field `image`, `accept: ["image/png"]`), the type `Generator` with the field `outputs` (`asset-list`, `requires` `Image`), and the two PNG images `RING` (`H1`) and `RING2` (`H2`) of `src/test/start-bytes-guide.ts`.
- The Playwright fixture: a new e2e mode `--asset-list` (port 4202, flag group `withProduct` and not `withProductCode`; the folders, the `.gitignore` lines, and the modes test are in Task 4.3). Its workbench model is the base model with the fixture `tests/fixtures/asset-list/model`: the types above, an entity `Generator` whose `outputs` holds `first` and `second`, and three assets `first`, `second`, `third` with an `Image` component, whose bytes are asset files of the fixture.

## The test guide

All results are the results after the change. No run on `main` gives them: no test on `main` runs `startWorkbench` with a workbench asset through a restart, a rewind, or a hand edit. The automated tests are `workbench-app/src/start.workbench-assets.guide.test.ts` (steps 1 to 7, `startWorkbench` with a copy of the base workbench model and of the sample product in a temporary folder, a client of the tool server, and a link client; Node.js 26) and `workbench-app/tests/asset-list.guide.spec.ts` (steps 8 to 11, the e2e mode `--asset-list`). Limits (expected time in brackets): a start 15 s (3 s); a tool call 5 s (0.5 s); a wait for a file 5 s (0.5 s); a rewind 5 s (0.5 s); a close 10 s (2 s); a Playwright step 10 s (1 s). The timeout of each test is the sum of its waits plus 20 %. Each rewind targets the sequence number before the input to undo.

1. Copy the model folder of the base workbench and the sample product to a temporary folder. Start the workbench with them. With a client of the tool server, call `addComponentType` for the target `workbench` with the type `Image` (a `bytes` field `image`, `accept: ["image/png"]`), then `putImage` for the target `workbench` with the pixels of a ring, then `addAsset` for the target `workbench` with an `Image` component that holds the hash. Result: `state.json` of the workbench model holds the asset; `assets/` of the workbench model holds one file with the bytes; `asset-files.json` names it; `.wishem/blobs/<hash>` holds the bytes; the product folder has no new file.
2. Call `addComponentType` for the target `workbench` with the type `Generator` and the field `outputs` (`asset-list`, `requires` the ID of `Image`), add a second image asset `second` with a second hash, and call `addEntity` with a `Generator` component whose `outputs` is `[first]`. Then send `store/add-reference` of `second` through the link client. Result: the part `store` and `state.json` hold `outputs` `[first, second]`.
3. Send `store/add-reference` of `second` again, `store/add-reference` with the ID of the entity, and `store/add-reference` with the ID of an asset of the product. Result: the first is accepted and the part is the same; the second and the third are refused with `No asset has the ID "<ID>"` at `payload.reference`; `state.json` does not change.
4. Call `removeAsset` for `first`. Result: an error result whose problem names the entity, `outputs`, the index `0`, and the ID of `first`; the record has no new input. Send `store/remove-reference` of `first`. Result: `outputs` is `[second]` in the part and in `state.json`; the asset `first` is still in `state.json`, and its asset file is still in `assets/`.
5. Send `hub/rewind` to the sequence number before the `store/remove-reference` of step 4. Result: `outputs` is `[first, second]` again in the part and in `state.json` (the value before the rewind was `[second]`). Send `hub/rewind` to the sequence number before the `addAsset` of step 1. Result: the part `store` has no asset, no `Generator` entity, and no `Generator` type (step 2 added it after that input); the type `Image` stays; the asset files of the two assets are removed; `.wishem/blobs/` still holds the two hashes.
6. Copy the two folders again to a new temporary folder (the first copy holds the result of step 5), and do steps 1 and 2 on the new copy. Stop the workbench. Start it again with the same folders. Result: the part `store` holds the two assets and `outputs` `[first, second]`; the part `bytes` holds the entries of the two hashes; `GET /bytes/<hash>` at the address of the page gives the bytes of `first`. Save the asset file of `first` with the bytes of `RING2`. Result: the hub records one `store/set-field` with the new hash, and the part `bytes` holds its entry.
7. Copy only the model folder of the base workbench to a new temporary folder, and start the workbench with no product folder. Call `addComponentType` (`Image`), `putImage`, and `addAsset` for the target `workbench` as in step 1. Result: `state.json`, `assets/`, `asset-files.json`, and `.wishem/blobs/<hash>` hold the asset and its bytes as in step 1, and the workbench makes no product folder. Stop and start the workbench again with no product. Result: the part `store` holds the asset, and `GET /bytes/<hash>` gives the bytes.
8. Open the page of the e2e mode `--asset-list`. Select `Workbench` in the select `Model`, and select the entity `Generator`. Result: the row `outputs` shows the type `ASSET-LIST`, the items `first` and `second` with a thumbnail each that shows the image, and a select with the one option `third`. The assets section shows `first` and `second` with `1 use`, and `third` with `0 uses`.
9. Activate `Add`. Result: one `store/add-reference` with the ID of `third` whose source is `page-<hex>-input`; the row shows three items with `third` last; `state.json` of the workbench model holds the three IDs in that order; the select and `Add` are disabled; the focus is on the `Remove` of `third`.
10. Activate `Remove` of `first`. Result: one `store/remove-reference`; the row shows `second` and `third`; the focus is on the `Remove` of `second`. A link client sends `hub/rewind` to the sequence number before the removal. Result: the row shows `first`, `second`, and `third` with no reload.
11. A link client sends `store/remove-asset` for `third`. Result: the hub refuses it, and the row still shows `third`. Resize the page to 320 pixels wide. Result: the row needs no horizontal scroll, and each `Remove` is in view.

## Open work in the same files

- #969 (`969-package-inputs`, final review) changes files that this change also changes: `e2e-server.ts`, `playwright.config.ts` (port 4199), `.gitignore`, `e2e-server.modes.test.ts`, the READMEs of `workbench-app`, `core`, `agent`, and `host-nodejs`, `glossary.md`, `render.mjs`, and the architecture README. The full list is in `design-record.md` "Overlap with #969". #969 adds the screenshots `components-packages-{light,dark}.png`, adds `packages` to `groups` in `style-guide.spec.ts`, and edits `Components.tsx`. This change edits none of the three, and its screenshots are `components-product-{light,dark}.png`. The second change to merge rebases, keeps the port 4202 of `--asset-list` apart from 4199, takes the screenshots again, and runs `render.mjs --check`.
- #973 (a list of images, later) builds on `asset-list`. This change keeps the list branch of `FieldRow` and `locateList` open for a third list type (a kind, not a two-way `if`), and does not decide the form of a list of images. The items of #973 hold "a reference to the candidate that it comes from (an asset reference)". A reference from one model to an asset of the other model is not valid for `asset` or `asset-list`. #973 decides if its item reference needs it.

Open bugs that touch the same files or behavior:

- #1227 (the scan in `validate-model.ts`): fixed in Task 1 (D2). The pull request closes it.
- #1213 (asset files lose a save between a read and a write) and #1183 (a flaky test of the asset watch): no change. Step 6 does not race a save, and the new tests wait for the `onAssetWrite` call whose paths hold the file of the test.
- #1063 (a cut of `test:ui` leaves the e2e server on its port), #1039 (a timed-out browser run leaves its servers), and #1222 (a full test run of `workbench-app` fails on the Vite cache): no change. They apply to the server `--asset-list` (port 4202) and to 4.2 and 4.4. The implementer stops a server on 4202 by its process group, runs a test that the cache fails alone again, and reports each case.
- #1007 (a component field shows a component that nobody selected) is in the select branch of `FieldRow`, and #1058 (a list value with `toJSON` or a Proxy from a handler ends the process) applies to each list value. No change for either.
