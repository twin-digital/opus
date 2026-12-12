# Design

## Context

See proposal.md, "Why". The facts of `main` at the time of the plan:

- `core/src/store.ts` applies `add-component-type`, `remove-component-type`, `add-field`, `remove-field`, and `replace-definitions`. `remove-component-type` refuses a type that a component of an entity or of an asset has. `remove-field` removes the values in the same step. No input changes a label.
- `validate-model.ts` refuses an empty label and warns on two component types with the same label. Two fields of one type can have the same label. A `bytes` field needs `accept`. `requires` is optional on `asset`, `asset-list`, and `component`.
- The model folder storage (`host-nodejs/src/model-folder-storage.ts`) writes `definitions/<ID>.json` for a new or changed definition and removes the file of a removed definition. A rename keeps the file name.
- `construct-manager/src/product-changes.ts` sends each change of the product model to a running product construct (`replace-definitions` and the value inputs). A new input of the store needs no change there.
- The update subsystem makes a script wait while its prop map names a field that its type does not have (#1581).
- `ComponentTypePanel.tsx` shows the fields as a read-only list. `ComponentTypeTool.tsx` reads the model of the target and sends only wishes. `ProductTool.tsx` sends `<store>/<operation>` through `sendInput`. `Page.tsx` keeps the open panel as `OpenType { target, type, component }`, and moves the focus to the button of `component` after a close.
- The page makes IDs with `crypto.randomUUID()` (see the wish ID of `ComponentTypeTool`).

## Goals / Non-Goals

Goals: the controls of acceptance criteria 1 to 10 of #1649, with no file and no ID that the person writes.

Non-Goals:

- A change of the type of a field. The person removes the field and adds it again.
- The requirement list of a `component` field. The form adds a `component` field with no `requires`, which accepts each component (see "Follow-up").
- The order of the fields, and a list of the component types (#1661).
- An undo of a change of the structure. The rewind of the workbench and #1591 and #1655 cover undo.

## Decisions

### D1: Two store inputs for a label

`set-component-type-label { componentType, label }` and `set-field-label { componentType, field, label }` in `core`. Each checks the model after it with the validation, as `add-field` does. A rename that leaves a `requires` of a `component` field unmet is no refusal: the validation gives a warning, as for `remove-field`. An equal label keeps the part. Reason: `replace-definitions` sends the whole list as the page last saw it, and loses a change that came between the read and the send. The full alternatives are in design-record.md.

### D2: The page checks a label before the send

The page trims the label. It refuses an empty label (`Type a label.`), a type label that another type of the model has (`A component type has the label <label>.`), and a field label that another field of the same type has (`The type <type> has a field with the label <label>.`). The store refuses an empty label, and the validation warns on a type label that another type has; the page check gives the message at once and in the field. The store does not refuse two equal field labels; the page refuses them because a prop of a `component` requirement matches the first field with the label.

### D3: The page makes the IDs

`newId(prefix)` in `workbench-app/src/tools/new-id.ts` gives `<prefix>_<crypto.randomUUID()>`, for the prefixes `ct` and `fld` (the type allows `e` and `c` for #713). A clash of two random UUIDs does not occur in practice; the store refuses one if it does.

### D4: The form of a new field

The form has `Label`, `Type`, and the values of D5. The select `Type` shows the names of the field types as the panel shows them (`<label> · <type>`), so the name in the form is the name in the row. Default: `string`.

### D5: The values that a field type needs

| Type                  | Extra control                                                           | Payload                                                                                                                                                      |
| --------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `bytes`               | `Accepted media types`, a text input, default `image/*`                 | `accept`: the items split at commas, trimmed, no empty item. An empty list gives `Type one media type or more.` and no input. The store checks each pattern. |
| `asset`, `asset-list` | `Asset type`, a select: `Any asset` and each type of the model by label | `requires`: the ID of the selected type, absent for `Any asset`                                                                                              |
| each other type       | none                                                                    | none                                                                                                                                                         |

### D6: The checks before a removal

`Remove` of a field counts the owners (entities, then assets) of the model of the target with a component of the type that holds a value for the field. Zero: the input goes at once. Else a warning check (D9). `Remove component type` counts the owners with a component of the type. One or more: a danger callout and no input. Zero: a warning check. The counts come from the model that the page holds. When the model changed on the hub in between, the store refuses the input or removes more values; the refusal text shows (see "Failure modes").

### D7: New component type in the product panel

A new section `Component types` in the left column of `ProductPanel`, below the entity list and above `Assets`. It holds the button `New component type` and its form. The type goes to the store of the select `Model`. #1661 adds the list of the types to this section. After a success, `ProductTool` calls `onOpenType` with the origin `new` and no component. `Page` keeps the origin. After the close of such a panel, the focus goes to `New component type` (`data-new-type`).

### D8: The tool sends, the panel draws

`ComponentTypePanel` gets the edit props of "Interfaces" and keeps the state of its forms (the open form, the draft, the error). `ComponentTypeTool` sends each input with `sendInput` and `storeInputs(store)`, and turns a refused outcome into text with `outcomeText`. The panel takes the callbacks as promises of `EditOutcome`. One send runs at a time: while a send runs, each edit control is disabled, and the button of the send shows `loading`.

### D9: The checks are inline

A check is a warning `Callout` in the place of the row or of the heading, with `Cancel` and `Remove` (variant `danger`), as `RemovePackageCheck` does. The workbench has no modal dialog.

### D10: After a removal of the type

On a success of `remove-component-type`, the tool calls `onBack`. The panel never shows its gone state for a removal that it made. When the origin is `component` and the button of that component is gone, the focus goes to the entity list (`nav`), as on `main`.

### D11: A running product

The controls send to the store of the workbench hub. `product-changes.ts` gives the running product the new definitions, and #1581 makes a script wait for a removed field. No new code is needed for criteria 7 and 8. The test guide checks them.

## Interfaces

`core` (`src/store.ts`, exported from `src/index.ts`):

```ts
export interface SetComponentTypeLabelPayload {
  componentType: Id
  label: string
}
export interface SetFieldLabelPayload {
  componentType: Id
  field: Id
  label: string
}
export interface StoreInputs {
  // ... the inputs of main
  setComponentTypeLabel(payload: SetComponentTypeLabelPayload): Input // `${id}/set-component-type-label`
  setFieldLabel(payload: SetFieldLabelPayload): Input // `${id}/set-field-label`
}
```

`workbench-app` (internal):

```ts
// src/tools/new-id.ts
export type IdPrefix = 'ct' | 'fld' | 'e' | 'c'
export const newId: (prefix: IdPrefix) => string

// src/components/type-edit.ts
export interface FieldDraft {
  label: string
  type: FieldType
  accept: string // the text of `Accepted media types`
  assetType: Id | '' // '' is `Any asset`
}
export type DraftResult = { ok: true; field: FieldDefinition } | { ok: false; error: string; on: 'label' | 'accept' }
export const fieldFromDraft: (draft: FieldDraft, type: ComponentTypeDefinition, id: Id) => DraftResult
export const typeLabelError: (label: string, model: Model, self?: Id) => string | undefined
export const fieldLabelError: (label: string, type: ComponentTypeDefinition, self?: Id) => string | undefined
export interface OwnerCount {
  entities: number
  assets: number
}
export const valueCount: (model: Model, type: Id, field: Id) => OwnerCount
export const useCount: (model: Model, type: Id) => OwnerCount
export const countText: (count: OwnerCount) => string // '2 entities', '1 entity and 1 asset'

// src/components/ComponentTypePanel.tsx: new props
export type EditOutcome = { ok: true } | { ok: false; reason: string }
export interface TypeEditProps {
  fields: readonly { id: Id; label: string; type: FieldType }[]
  assetTypes: readonly { id: Id; label: string }[]
  /** Undefined: each edit control is disabled. */
  edit?: {
    rename: (label: string) => Promise<EditOutcome>
    remove: () => Promise<EditOutcome>
    addField: (draft: FieldDraft) => Promise<EditOutcome>
    renameField: (field: Id, label: string) => Promise<EditOutcome>
    removeField: (field: Id) => Promise<EditOutcome>
    /** The checks of D2 and D6, from the model of the target. */
    labelError: (label: string) => string | undefined
    fieldLabelError: (label: string, self?: Id) => string | undefined
    values: (field: Id) => OwnerCount
    uses: OwnerCount
  }
}

// src/components/ProductPanel.tsx: new prop
newType?: { create: (label: string) => Promise<EditOutcome>; labelError: (label: string) => string | undefined }

// src/tools/ProductTool.tsx: onOpenType gets `component?: Id` and `origin: 'component' | 'new'`
```

## Data model

No new entity, and no change of a persisted schema. The new inputs change only `label` of these types:

```mermaid
classDiagram
  class ComponentTypeDefinition {
    id: Id
    label: string
  }
  class FieldDefinition {
    id: Id
    label: string
    type: FieldType
    accept?: string[]
    requires?: Id
  }
  ComponentTypeDefinition "1" --> "*" FieldDefinition : fields
```

## The flow

```mermaid
sequenceDiagram
  participant P as Page (ComponentTypeTool)
  participant H as Workbench hub (store product)
  participant S as Model folder storage
  participant C as Product construct (when it runs)
  P->>H: product/add-field (link submit)
  alt refused
    H-->>P: refused, problems
    P->>P: the form shows the text, stays open
  else applied
    H-->>P: part product
    H->>S: new model
    S->>S: write definitions/<ID>.json
    H->>C: replace-definitions (product-changes)
  end
```

## Failure modes

| Failure                                                                                         | Result                                                                                                                                | Recovery                                                        |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| The link is closed                                                                              | `sendInput` gives a failed outcome. The form shows `outcomeText`, for example `The hub is not connected.`                             | Send again after the reconnect.                                 |
| The store refuses (bad media type, label clash from another writer, type in use after a change) | The form or the check stays open with the text of the refusal.                                                                        | Correct the value, or cancel.                                   |
| The model changed between the count and the removal                                             | `remove-field` removes each value of the field, also a new one. `remove-component-type` is refused when a new component has the type. | The refusal shows. The rewind of the workbench restores values. |
| The write of the definition file fails                                                          | The model folder storage prints its line and the problem, as for each change of the store.                                            | The rules of the model folder storage.                          |
| A double press                                                                                  | One send runs at a time (D8). Each input is not idempotent (`add-field` with a new ID), so the second press does nothing.             | None needed.                                                    |

## Examples

The input of `Add field` for `x` of the type `number`:

```json
{
  "type": "product/add-field",
  "payload": {
    "componentType": "ct_8b0f3c52-6a1e-4d27-9c3a-2f5e7d9b1a40",
    "field": { "id": "fld_3e9a7c11-52d4-4f0b-8a66-1c2b3d4e5f60", "label": "x", "type": "number" }
  }
}
```

A refused rename, and the line in the form:

```json
{ "type": "product/set-component-type-label", "payload": { "componentType": "ct_8b0f...", "label": "Color" } }
```

The page check stops it first: `A component type has the label Color.`

The definition file after the steps 1 and 2 of the test guide (`definitions/ct_8b0f3c52-6a1e-4d27-9c3a-2f5e7d9b1a40.json`):

```json
{
  "id": "ct_8b0f3c52-6a1e-4d27-9c3a-2f5e7d9b1a40",
  "label": "Player",
  "fields": [
    { "id": "fld_3e9a7c11-52d4-4f0b-8a66-1c2b3d4e5f60", "label": "x", "type": "number" },
    { "id": "fld_9d1e2f30-4a5b-4c6d-8e7f-0a1b2c3d4e5f", "label": "title", "type": "string" }
  ]
}
```

## UI

The option: inline forms and inline checks in the panel, built from the catalog. Reason: the panel already has inline forms (`SecretKeyForm`) and the package panel has an inline check. No new component and no new token.

The component type panel:

```text
‹ Back to the product panel
Player                                   [Component type]
[Rename] [Remove component type]
FIELDS    x · number                     [Rename] [Remove]
          title · string                 [Rename] [Remove]
          [Add field]
SCRIPT    [No script]
...
```

`Add field` open (the form takes the place of the button):

```text
FIELDS    x · number                     [Rename] [Remove]
          Label [__________]  Type [bytes      v]
          Accepted media types [image/*______]
          [Cancel] [Add]
```

A remove check (in the place of the row):

```text
| ! Remove the field x?                                     |
|   2 entities have a value for x. The values are removed  |
|   with the field.                     [Cancel] [Remove]  |
```

The product panel, left column:

```text
[Model: Product v]
Entities ...
COMPONENT TYPES
[New component type]
  -> Label [__________] [Cancel] [Create]
ASSETS ...
```

- Roles: `Add field`, `Add`, `Create`, `New component type`, `Save` use `maker`; `Rename` and `Cancel` use `neutral` (`Rename` in a row is `quiet`); `Remove` of a row is `quiet`; `Remove` of a check is `danger`; `Remove component type` is `neutral`. A check is a `Callout` `warning`; a refused type removal is a `Callout` `danger`.
- States of each control: idle, form open, error (on the field, with `invalid`), saving (`loading` on the button, other edit controls disabled), refused (the text in the form), disabled (no input port).
- Narrow: below 30rem the row shows the name above the value (as now); the field row wraps its buttons below the label; the form fields stack. No horizontal scroll at 320 pixels.
- Keyboard: the focus order of the spec. Enter submits a form, Escape cancels it. An opened form puts the focus on its first text input. After a close, the focus goes back to the button that opened it, or to the target of the spec.

## Package Impact

| Package                                                                                                                                                                                                                                                                                                       | Published | Bump  | Why                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ----- | ------------------------------------------------ |
| `@thrashplay/wishem-core`                                                                                                                                                                                                                                                                                     | private   | minor | two store inputs and their payload types         |
| `@thrashplay/wishem-workbench-app`                                                                                                                                                                                                                                                                            | private   | minor | the edit controls, the style guide, the e2e mode |
| each other dependent of `core` (`agent`, `bench`, `clock`, `command`, `construct-manager`, `docs-check`, `host-nodejs`, `pixi-page`, `product-build`, `renderer-godot`, `renderer-pixi`, `renderer-react`, `sample-product`, `scripts`, `three-renderers`, `ui`, `update`, `workbench`, `@thrashplay/wishem`) | private   | patch | a dependency changed                             |

The gate runner checks the list against `check-change.mjs`. No breaking change.

## Rules of the tests

- Write each test first, and show the failing run.
- The Playwright guide test (Step 2) uses real processes. Each wait has its own limit, at least 3 times the expected time, and below the test limit. The server removes its folders when it stops. The test leaves no process.
- Five runs of the guide test before the review: 3 plain runs and 2 with `under-load.mjs`. The report gives each result line.
- The rewind test of Step 1 uses a history where the restored label differs from the current label.
- A test of a removal uses values that differ for each entity (`x` 10 and 20), so a test can see which values went.

## The test guide

The expected results are the results after the change.

### Step 1: the label inputs in one process

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-core exec vitest run src/store.hub.test.ts -t "label"`

Result: the tests "a rewind restores the label of a component type", "a rewind restores the label of a field", and "a replay gives the same part for each label input" pass. Automated in `core/src/store.hub.test.ts`.

### Step 2: the controls in the browser

Setup for a person (run from the root of the repository):

```bash
D=$(mktemp -d) && cp -r nodejs/wishem/sample-product/{model,scripts,views} "$D"/
pnpm --filter @thrashplay/wishem-workbench-app start --product "$D/model" --product-scripts "$D/scripts" --product-views "$D/views"
```

Open the page address that the command prints. The automated test is `workbench-app/tests/type-edit.guide.spec.ts` (the project `type-edit`, the server mode `--type-edit`), with a part for each action. The command for the automated test is `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/workbench-app run test:ui --project=type-edit -- tests/type-edit.guide.spec.ts`. Result: `10 passed`.

1. Press `New component type`, type `Player`, press `Create`. Result: the panel of `Player` shows `No fields` and `No entity`. `ls "$D/model/definitions"` shows a fifth file, and it holds `"label": "Player"`.
2. Press `Add field`, type `x`, select `number`, press `Add`. Add `title` of the type `string`. Result: the rows `x · number` and `title · string`; the definition file holds both fields.
3. Add `target` of the type `reference`, and `sprite` of the type `asset` with the asset type `Image`. Result: two more rows.
4. Add two entities with a `Player` component and the values `x` 10 and 20. A person runs this command (when #713 merged first, use `Create entity` and `Add component`):

   ```bash
   node -e "const fs=require('fs'),p=process.argv[1],t=fs.readdirSync(p+'/definitions').map(f=>JSON.parse(fs.readFileSync(p+'/definitions/'+f,'utf8'))).find(d=>d.label==='Player'),x=t.fields.find(f=>f.label==='x').id,s=JSON.parse(fs.readFileSync(p+'/state.json','utf8'));for(const n of [1,2])s.entities.push({id:'e_0000000'+n+'-0000-4000-8000-000000000000',enabled:true,components:[{id:'c_0000000'+n+'-0000-4000-8000-000000000000',type:t.id,enabled:true,fields:{[x]:n*10}}]});fs.writeFileSync(p+'/state.json',JSON.stringify(s,null,2))" "$D/model"
   ```

   The test sends the same `product/add-entity` inputs through the link. Result: the entity list has two `Player` entities. Select one: the inspector shows `x` (10), `title`, `target` (a select of the entities), and `sprite` (a select of the image assets only).

5. Back in the panel of `Player` (press `Player` in the inspector), press `Remove field x`. Result: the check says `2 entities have a value for x. The values are removed with the field.` Press `Remove`. Result: no row `x` in the panel or in the inspector; the definition file and `state.json` have no `x`.
6. Press `Rename component type Player`, type `Hero`, press Enter. Result: the heading, the entity list, and the inspector show `Hero`. The file name of the definition does not change.
7. Press `Remove component type Hero`. Result: `Hero cannot be removed. 2 entities have a Hero component. Remove these components first.` The definition file stays.
8. Press Run. Open the panel of `Color`. Press `Remove field color`, then `Remove` of the check. Result: the run state stays `Running`; the entity of `Color` shows the badge `Script waits`; the page stays usable (the product panel and `Back to the product panel` respond).
9. While the product runs, make the type `Enemy`, add the field `speed` of the type `number`, then `Remove component type Enemy` and `Remove`. Result: the run state stays `Running`; the panel closes, the focus is on `New component type`, and the definition file of `Enemy` is gone.
10. Make a type with the label `Color2` while `Color` exists, then try to rename it to `Sprite`. Result: `A component type has the label Sprite.` and no change of the file.

### Step 3: the style guide

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=style-guide -- --grep "type-panel|product"`

Result: `8 passed`: the axe checks of the groups `type-panel` and `product` in light and dark pass, and 4 other tests of the groups pass. A run with no `CI` variable compares no screenshot; the pull request checks compare the screenshots of both groups against the baselines. A person runs `pnpm --filter @thrashplay/wishem-workbench-app style-guide` and sees the specimens of the catalog spec.

## Risks / Trade-offs

- [The counts come from the page model] → The store applies the removal on its own model; a refusal shows its text (D6).
- [Two equal field labels from a wish or a hand edit] → The page refuses only its own new label; the panel still shows both rows.
- [The new section changes `product-*.png` baselines] → Task 5 updates them; a merge with #713 or #1636 updates them again (design-record.md).

## Migration Plan

None. No file format changes. A rollback removes the controls; the two inputs stay harmless in a record.

## Follow-up

The finisher creates one `Feature` issue in the milestone `[WSH] Manual game creation R1`: "The form of a `component` field sets its requirement list" (D5).
