# Design

## Context

See proposal.md for the motivation. The facts that shape the design:

- The store of `core` has `add-component-type`, `remove-component-type`, `add-field`, `remove-field`, and `replace-definitions` (`core/src/store.ts`). `remove-component-type` refuses a type that a component has, and names each component. `add-field` refuses a `bytes` field with no `accept`.
- `replace-definitions` keeps a value when its field keeps `type`, `accept`, and `requires`. So it can change a label, but it takes the whole list of definitions.
- The model folder storage of `host-nodejs` writes `definitions/<id>.json` for a new type, and removes the file of a removed type. A file name has no meaning, so a new label keeps the file.
- `productChanges` of `construct-manager` takes each change of the definitions of the product to the construct `play` while the product runs.
- A prop map of a script maps a prop name to a field ID. A script whose prop map names a field that its type does not have waits (#1581). The entity list marks its entities (`scriptWaits`).
- Two labels of component types that are the same give only a warning of the validation. A label of a field is the prop name for the `requires` of a `component` field: it matches the first field with that label.
- The component type panel (`ComponentTypePanel`, `ComponentTypeTool`) opens only from the label of a component in the inspector. `Page` keeps `OpenType { target, type, component }`, and the close moves the focus to the button of that component.
- `RemoveSecretCheck` is the look of a remove check: a warning callout, `Cancel`, and a danger button `Remove`.

## Goals / Non-Goals

**Goals:**

- Each control sends one store input of the model of the panel. The page writes no file.
- A label change keeps each value and each prop map.

**Non-Goals:**

- A change of the type of a field.
- An editor for the `requires` list of a `component` field. The list is optional in the model.
- The order of the fields, and the order of the types.
- A change of the script or of the views of a removed type.

## Decisions

### D1. The input `set-label`

`core` gets the store input `set-label` `{ componentType, field?, label }`. It sets one label and keeps each other key and each value. The handler uses `requireType`, finds the field (or refuses with the text of `remove-field`), and checks the model with `withDefinitions`. A label that is the same as before gives the same part object.

Alternative: `replace-definitions` from the page. Rejected: the page sends the whole list that it last read. A write of the agent or a hand edit between the read and the send is lost, and a stale `accept` or `requires` removes values.

`productChanges` needs no change: it compares the definitions and sends `replace-definitions` to `play` when they differ.

### D2. The page makes the IDs

The page makes `ct_${crypto.randomUUID()}` and `fld_${crypto.randomUUID()}`. `crypto.randomUUID()` gives a UUID in lowercase. One helper, `newId(prefix)`, in `workbench-app/src/components/new-id.ts`.

### D3. The control `New component type`

`ProductPanel` shows `NewComponentTypeForm` below the select `Model`, in the same bordered block. The closed state is a quiet button `New component type` (`data-new-type`). The open state is `Field` `Label` with a `TextInput`, and the buttons `Make` (primary) and `Cancel`. The form trims the label. It refuses an empty label (the button is disabled) and a label that a type of the model has. `ProductTool` sends `${store}/add-component-type` with `{ componentType: { id, label, fields: [] } }`. On `ok`, it calls `onOpenType({ target: source, type: id })` and the form closes. On a refusal, the form shows `outcomeText(outcome, 'the component type')`.

### D4. `OpenType` with no component

`OpenType.component` becomes optional. When the open panel has no component, the close moves the focus to `[data-new-type]`. `ComponentTypeTool` gets `onRemoved`, which `Page` handles like `onBack` with the focus on `[data-new-type]`.

### D5. The field form

`FieldForm` is one component for `Add field`. It has `Field` `Label`, `Select` `Type` (the values of `FIELD_TYPES`, with the type name as the text), and the extra control of the type:

| Type                  | Extra control                                                             | Payload key                                              |
| --------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------- |
| `bytes`               | `TextInput` `Media types`, value `image/*`                                | `accept`: the items split at `,`, trimmed, no empty item |
| `asset`, `asset-list` | `Select` `Required type`: `Any`, then the label of each type of the model | `requires`: the type ID, or no key for `Any`             |
| each other type       | none                                                                      | none                                                     |

The form checks only the label. The store checks the media types, and the form shows the refusal text of the store. A `reference` and a `reference-list` field have no target in the model: they refer to any entity.

### D6. The label form

`LabelForm` replaces the label of the heading or of a field row while it is open: `Field` `Label` with a `TextInput` that holds the label and has the focus, `Save`, and `Cancel`. Enter saves and Escape cancels. The caller gives the labels that are taken (the other types, or the other fields of the type) and the refusal text. A label that is the same as before closes the form with no input.

### D7. The remove checks and the count

`typeUse(model, type)` and `fieldUse(model, type, field)` (`remove-count.ts`) count the entities and the assets of the model of the target with a component of the type, or with a value for the field. `countText` gives `1 entity has`, `2 entities have`, `1 asset has`, `2 entities and 1 asset have`. `RemoveFieldCheck` follows `RemoveSecretCheck`. With a count of 0, `Remove` of a field sends the input at once. `RemoveTypeControl` is the button `Remove component type` and, after a press, either the warning callout of the refusal (count above 0) or the check (count 0). The callout of the refusal has `Close`.

### D8. The tool sends the inputs

`ComponentTypeTool` reads the model of its target, and gives the panel the callbacks `onAddField`, `onRename`, `onRemoveField`, and `onRemoveType`. Each returns `Promise<ChangeOutcome>` (`FieldRow.ts`). Each sends one input with `sendInput` to `${store}/<operation>`, where `store` is `product` or `store`. Each form keeps its text on a refusal. The panel gets `fields` with the ID and the value count of each field, and `typeLabels`, the labels of the other types.

### D9. The controls of the workbench model

The controls work for the target `workbench` also. The select `Model` already shows the callout of the workbench model. One rule for both models is simpler than a target check in each control.

### D10. A removed field and a running script

The panel does nothing extra. The store removes the field and its values; `productChanges` sends the definitions to `play`; the update subsystem marks the script as waiting (#1581). The test guide and the Playwright spec check the chain.

## Interfaces

`core` (`src/store.ts`, exported from the root entry):

```ts
export interface SetLabelPayload {
  componentType: Id
  field?: Id
  label: string
}

export interface StoreInputs {
  // ...each existing builder
  setLabel(payload: SetLabelPayload): Input // `${id}/set-label`
}
```

`workbench-app` (`src/components/`):

```ts
// new-id.ts
export const newId: (prefix: 'ct' | 'fld') => Id

// remove-count.ts
export interface OwnerCount {
  entities: number
  assets: number
}
export const typeUse: (model: Model, type: Id) => OwnerCount
export const fieldUse: (model: Model, type: Id, field: Id) => OwnerCount
export const countText: (count: OwnerCount) => string // '2 entities have'

// NewComponentTypeForm.tsx
export interface NewComponentTypeFormProps {
  takenLabels: readonly string[]
  disabled: boolean
  onMake: (label: string) => Promise<ChangeOutcome>
}

// FieldForm.tsx
export interface NewField {
  label: string
  type: FieldType
  accept?: string[]
  requires?: Id
}
export interface FieldFormProps {
  takenLabels: readonly string[]
  types: readonly { id: Id; label: string }[]
  onAdd: (field: NewField) => Promise<ChangeOutcome>
  onCancel: () => void
}

// LabelForm.tsx
export interface LabelFormProps {
  label: string
  takenLabels: readonly string[]
  takenText: (label: string) => string
  onSave: (label: string) => Promise<ChangeOutcome>
  onCancel: () => void
}

// RemoveFieldCheck.tsx
export interface RemoveFieldCheckProps {
  label: string
  count: OwnerCount
  removing?: boolean
  error?: string
  onCancel: () => void
  onRemove: () => void
}

// RemoveTypeControl.tsx
export interface RemoveTypeControlProps {
  label: string
  count: OwnerCount
  disabled: boolean
  onRemove: () => Promise<ChangeOutcome>
}

// ComponentTypePanel.tsx: the new and changed props
export interface ComponentTypePanelProps {
  // ...each existing prop, except `fields`
  fields: readonly { id: Id; label: string; type: string; count: OwnerCount }[]
  typeLabels: readonly string[] // the labels of the other types of the model
  types: readonly { id: Id; label: string }[] // each type of the model, for `Required type`
  typeCount: OwnerCount
  /** With no value, each control of the definition is disabled. */
  edit?: {
    onAddField: (field: NewField) => Promise<ChangeOutcome>
    onRename: (label: string, field?: Id) => Promise<ChangeOutcome>
    onRemoveField: (field: Id) => Promise<ChangeOutcome>
    onRemoveType: () => Promise<ChangeOutcome>
  }
}
```

`ProductPanel` gets `onMakeType?: (label: string) => Promise<ChangeOutcome>`. `ProductTool` gets `onOpenType` with `component?: Id`. `ComponentTypeTool` gets `onRemoved: () => void`.

## Data Model

No persisted schema changes. The definition file of a type keeps its form. The change adds one payload type.

```mermaid
classDiagram
  class ComponentTypeDefinition { id; label; fields }
  class FieldDefinition { id; label; type; accept?; requires? }
  class SetLabelPayload { componentType; field?; label }
  ComponentTypeDefinition "1" *-- "*" FieldDefinition
  SetLabelPayload ..> ComponentTypeDefinition : label of
  SetLabelPayload ..> FieldDefinition : label of (with field)
```

New: `SetLabelPayload`. Not changed: each other type.

## Sequence

```mermaid
sequenceDiagram
  participant P as Page (ComponentTypeTool)
  participant H as Hub (workbench)
  participant S as Store product
  participant M as Model folder storage
  participant C as Construct play
  P->>H: product/remove-field {componentType, field}
  H->>S: apply
  alt accepted
    S-->>H: new part product
    H-->>P: ok, part product
    H->>M: part product changed
    M->>M: write definitions/<id>.json, then state.json
    H->>C: productChanges: replace-definitions
    C-->>H: part update: waiting script
    H-->>P: part update (entity list marks waiting)
  else refused
    S-->>H: InputRefusedError
    H-->>P: refused, problems
    P->>P: show the refusal text, keep the form
  end
```

## C4 diagrams

No change of the C4 context or container level. No package and no dependency between packages is added or removed.

## UI

The look follows the remove check of a secret and the forms of the settings panel. The lead agent chose this look alone (autonomous flow): it reuses `Field`, `TextInput`, `Select`, `Button`, and `Callout`, and adds no token.

Product panel, left column, top block:

```text
┌ Model ──────────────────────┐
│ [ Product            v ]    │
│ [ New component type ]      │   quiet button
└─────────────────────────────┘
open:
│ Label                       │
│ [ Player               ]    │
│ A component type has the    │   text-danger-text, only on a refusal
│ label "Player".             │
│            [Cancel] [Make]  │
```

Component type panel:

```text
‹ Back to the product panel
Player  [Rename]                         [Component type]
FIELDS   x · number          [Rename] [Remove]
         title · string      [Rename] [Remove]
         [Add field]
         ┌ Label [ score       ]  Type [ number v ]
         │ (bytes)  Media types [ image/*  ]
         │ (asset)  Required type [ Any v ]
         └                       [Cancel] [Add]
SCRIPT   No script
SECRETS  None
VIEWS    No views
USED BY  2 entities
┌ warning ────────────────────────────────────────────┐
│ Remove the field x? 2 entities have a value.        │
│ The values are lost.               [Cancel][Remove] │
└─────────────────────────────────────────────────────┘
[ Wish | Code ] ...
[Remove component type]                                    quiet danger text
┌ warning ────────────────────────────────────────────┐
│ Player cannot be removed. 2 entities have a          │
│ component of this type. Remove the components first. │
│                                              [Close] │
└─────────────────────────────────────────────────────┘
```

The remove check of a field shows under the row of its field. `Rename` and `Remove` of a field are quiet buttons with the accessible names `Rename the field <label>` and `Remove the field <label>`. `Rename` of the heading has the name `Rename the component type <label>`. `Remove component type` is a `Button` with the variant `danger`.

States of each new component:

| Component              | States                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `NewComponentTypeForm` | closed, open empty (`Make` disabled), open with text, label exists, refused, saving (`Make` loading), disabled (no input port) |
| `FieldForm`            | each type with no extra control, `bytes`, `asset`, label exists, refused, saving                                               |
| `LabelForm`            | open, label exists, refused, saving                                                                                            |
| `RemoveFieldCheck`     | check, removing, refused                                                                                                       |
| `RemoveTypeControl`    | button, used (callout), check, removing, refused, disabled                                                                     |
| `ComponentTypePanel`   | fields with controls, no fields, disabled controls (no input port), narrow                                                     |

Each state shows in light mode and in dark mode. Loading uses the `loading` prop of `Button`. Errors use `text-danger-text` with `role='alert'`.

Narrow viewport: below 30rem the row `Fields` shows the name above the value, as now. Each field line wraps: the label and the type first, the buttons on the next line. The forms are one column. No horizontal scroll.

Keyboard and focus: the order is in the spec "The panel with a keyboard". A form takes the focus to its first text field when it opens. Escape in a form or a check cancels it. After a cancel or a save, the focus goes back to the button that opened it. After `Remove` of a field, the focus goes to `Add field`. After the panel closes on a remove of the type, the focus goes to `New component type`.

## Examples

A new type, accepted:

```json
{
  "type": "product/add-component-type",
  "payload": { "componentType": { "id": "ct_3f2b8e1a-6c4d-4f7e-9a21-5d0c8b7e6f13", "label": "Player", "fields": [] } }
}
```

A new `bytes` field with a media type that is not correct, refused. The form shows the text of the problem:

```json
{
  "type": "product/add-field",
  "payload": {
    "componentType": "ct_3f2b8e1a-6c4d-4f7e-9a21-5d0c8b7e6f13",
    "field": {
      "id": "fld_9a0c2d4e-1b3f-4a5c-8d7e-6f1a2b3c4d5e",
      "label": "picture",
      "type": "bytes",
      "accept": ["pictures"]
    }
  }
}
```

A new label:

```json
{
  "type": "product/set-label",
  "payload": { "componentType": "ct_3f2b8e1a-6c4d-4f7e-9a21-5d0c8b7e6f13", "label": "Hero" }
}
```

A removal of a used type, refused by the panel before the send:

```text
Player cannot be removed. 2 entities have a component of this type. Remove the components first.
```

## Failure Modes

| Failure                                                  | Result                                                                                               | Recovery                          |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------- |
| The hub is not connected                                 | The controls are disabled                                                                            | The page connects again           |
| The store refuses an input                               | The form or the check shows the refusal text and keeps its values                                    | The person corrects the value     |
| A component gets the type between the count and the send | The store refuses `remove-component-type` with the names of the components; the check shows the text | The person removes the components |
| Two sends of one form                                    | The button is in its loading state and ignores a second press                                        | None needed                       |
| The write of the definition file fails                   | The existing report of the model folder storage                                                      | As now                            |

Each input is one step of the store. A repeated `add-component-type` with the same ID is refused, so a duplicate send makes no second type. `set-label` is idempotent. `remove-field` and `remove-component-type` refuse a second send because the field or the type is gone.

## Migration Plan

None. The new input is additive.

## Risks / Trade-offs

- [A removed type whose script stays] The script and its views stay in the folders. → The checks of the scripts report it as now. Reported as work outside the scope.
- [A field label is the prop name of a `requires` match] A rename can make a `component` field of another type stop matching. → The store and the inspector show the existing problems. No extra rule.
- [Two people make the same label at one time] The form checks the labels it has; the store accepts two equal labels with a warning. → Accepted.

## Package Impact

| Package                                | Published | Bump  | Why                                               |
| -------------------------------------- | --------- | ----- | ------------------------------------------------- |
| `@thrashplay/wishem-core`              | private   | minor | The store input `set-label` and `SetLabelPayload` |
| `@thrashplay/wishem-workbench-app`     | private   | minor | The controls of a component type and a field      |
| `@thrashplay/wishem-workbench-archive` | private   | patch | It holds `core` and `workbench-app`               |
| Each other dependent of `core`         | private   | patch | The new version of `core`                         |

The gate runner names each dependent of `core` from `pnpm ls --filter ...@thrashplay/wishem-core`.

## The test guide

The steps are the result after the change. Run each command from the root of the repository. Port 4798 is an example; use a free port that is not in `nodejs/wishem/docs/flow/ports.md`.

1. Build, and make a new project:

   ```bash
   pnpm install
   pnpm exec turbo run build --filter './nodejs/wishem/*'
   D=$(mktemp -d)
   mkdir -p "$D/model" "$D/scripts"
   echo '{ "entities": [] }' > "$D/model/state.json"
   cp -r nodejs/wishem/workbench/model "$D/wb-model"
   cp -r nodejs/wishem/workbench/scripts "$D/wb-scripts"
   node nodejs/wishem/workbench-app/scripts/start.ts --model "$D/wb-model" --scripts "$D/wb-scripts" \
     --product "$D/model" --product-scripts "$D/scripts" --no-view-types --port 4798 --hub-port 0
   ```

   Result: a line is `wishem: workbench at http://127.0.0.1:4798/`.

2. Open the address. Press `New component type`, type `Player`, and press `Make`. Result: the panel `Player` shows with `No fields`. In a second terminal, `ls "$D/model/definitions"` shows one file `ct_<UUID>.json` with the label `Player`.

3. Press `Add field`, type `x`, select `number`, and press `Add`. Add `title` of the type `string`. Result: the panel shows `x · number` and `title · string`, and the definition file holds the two fields.

4. In the second terminal, give two entities a `Player` component with a value of `x`:

   ```bash
   node -e '
   const fs = require("fs"), d = process.argv[1] + "/model"
   const t = JSON.parse(fs.readFileSync(d + "/definitions/" + fs.readdirSync(d + "/definitions")[0], "utf8"))
   const x = t.fields.find((f) => f.label === "x").id, u = () => crypto.randomUUID()
   const e = (n) => ({ id: "e_" + u(), components: [{ id: "c_" + u(), type: t.id, fields: { [x]: n } }] })
   fs.writeFileSync(d + "/state.json", JSON.stringify({ entities: [e(1), e(2)] }, null, 2))' "$D"
   ```

   Result: the entity list shows two `Player` entities. Select one. Result: the inspector shows the rows `x` and `title`.

5. Press `Player` in the inspector, then `Add field`. Add `target` of the type `reference`, and `sprite` of the type `asset` with `Required type` `Any`. Result: the inspector shows `target` with the select of the entities, and `sprite` with the select of the assets.

6. Press `Remove` of `x`. Result: the check shows `Remove the field x? 2 entities have a value. The values are lost.` Press the danger button `Remove`. Result: `x` is gone from the panel and the inspector, and `grep -c '"x"' "$D"/model/definitions/*.json` prints `0`.

7. Press `Rename` of the heading, type `Hero`, and press Enter. Result: the heading, the entity list, and the inspector show `Hero`.

8. Press `Remove component type`. Result: `Hero cannot be removed. 2 entities have a component of this type. Remove the components first.` Write `{ "entities": [] }` to `$D/model/state.json`. Press `Remove component type` again, then `Remove`. Result: the product panel shows with the focus on `New component type`, and `ls "$D/model/definitions"` prints nothing.

9. Stop the workbench with Ctrl+C. Start it again with a copy of the sample product: `cp -r nodejs/wishem/sample-product/model "$D/sp"` and `cp -r nodejs/wishem/sample-product/scripts "$D/sps"`, and the options `--product "$D/sp" --product-scripts "$D/sps"`. Press `Run`. Open the panel `Counter` from the inspector of the sample entity, and press `Remove` of `count`, then `Remove` in the check. Result: the run continues, the entity list marks the sample entity as waiting, and the page shows no error.

10. Run the automated form: `pnpm --dir nodejs/wishem/workbench-app run test:ui --project=type-edit`. Result: each test passes.

## Other work and open bugs

- #713 (add an entity or a component in the product panel) is open. Until it merges, the test guide and the tests give a component to an entity through the model files or the link.
- The issue names "the target of a reference". A `reference` field has no target in the model (D5).
- A removed type keeps its script and its views (Risks).
- #1591 (Bug) is open: a change of these controls has no undo control. This change does not fix it. The check of `Remove` names the values that are lost.
- #1647 (Bug) is open: at step 9, Ctrl+C prints a restart message. Ignore it; it is not a result of this change.
- #1731 and #1738 (Bug) are open: the selects of the new `reference` and `asset` fields in the inspector have the same faults. This change does not fix them.
