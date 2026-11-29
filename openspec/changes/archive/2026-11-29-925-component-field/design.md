# Design

## Context

See `proposal.md` for the reason. The marker issue #924 gives the decisions of the owner (**Agreed**), the **Proposed** items, and two open questions. The issue #925 gives the scope of this change. The issue #926 (reads and writes through a reference in a script) builds on this change. This change gives #926 the field type, the requirement, the check of a reference, and the lookup of a target, and builds none of the parts of #926.

`main` (4e250c6e) has #895, #843, #844, and #874. The current state:

- `core/src/model.ts`: `FieldType` has seven types. `FieldDefinition` is `{ id, label, type, accept?, requires? }`, and `requires` is the ID of a component type (only on an `asset` field). `Problem` has `severity: 'error' | 'warning'`, and `ValidationResult` has `warnings`.
- `core/src/validate-model.ts`: `validateModel(data)` reads one model. It gives one kind of warning now: two component types with the same label. An `asset` value that names no asset is an error.
- `core/src/store.ts`: each input calls `validateModel` on the next model and refuses only on errors (`toInputProblems` drops each warning). The store reads no other part of the joined state.
- `host-nodejs/src/start-construct.ts`: the workbench construct holds the store `store` (the workbench model) first and the store `product` second. `readValid` reads the two folders at the same time and prints the warnings of each. `model-folder-storage.ts` calls `validateModel(result.data)` at each read and prints its warnings after a change.
- `core/src/prop-names.ts`: `isPropName(name)` accepts a letter, then letters and digits, and `PropMap` maps each name of a prop to the ID of a field.
- `core/src/media-types.ts`: `isMediaTypePattern` and `acceptsMediaType(accept, mediaType)` (a concrete media type only).
- `workbench-app`: `ProductTool` reads only the part `product`, and sends `product/<operation>`. `FieldRow` gives a `reference` field a native `<select>`, and each other type that it does not know the text field. No page tool shows the part `store`: the workbench model shows only through its views (the app bar).
- `agent/src/tools/schemas.ts`: `requires` of a new field is a string. `query` copies `requires` of each field.
- `renderer-react/src/view-types.ts` and `scripts/src/script-types.ts` give a field type that they do not know its own name as the TypeScript type, so a `component` field gives the type `component`, which does not compile.
- `construct-manager/src/product-changes.ts`: `namedBy` gives no named thing for a field type that it does not know, so a `component` value waits for no other input.

A real run of the validation of `main` on 2026-11-29 (`.superpowers/main-run/run.ts`, bundled with esbuild and the `source` condition) gave these problems:

- a field of the type `component`: `Field "target" of Component type "Generator" has the type "component", but the types are "string", "number", "boolean", "reference", "reference-list", "bytes", "asset"`, with the path `["definitions", 0, "fields", 0, "type"]`;
- a `string` field with `requires`: `Field "target" of Component type "Generator" has \`requires\`, but only a field of the type "asset" has it`;
- an `asset` field with a list in `requires`: `Field "target" of Component type "Generator" requires the component type [{"name":"image","type":"bytes"}], which is not defined`.

## Goals / Non-Goals

**Goals:**

- Each **Agreed** item of #924 that #925 covers is a requirement (the table below).
- Results 1 and 3 of #924, and the error state of result 4, work in the workbench page with real processes.
- #926 can read and write through a reference with the functions of this change and no change to them.
- Each task leaves the branch green.

**Non-Goals:**

- Reads and writes through a reference in a script, the refusal of a write through a reference that is not valid, and the questions 1 and 2 of #924 (#926).
- A change to references to entities. A list of references to components. Interfaces of component types. The same requirement for the field type `asset`.
- A warning in the terminal for a workbench reference when the product changes (D9).
- A select of the components of the assets in a list of the panel. The panel lists entities only (#900 adds the assets section).

## What the Agreed items give

| **Agreed** item of #924                                                                                      | Where                                                                                                      |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| A new field type `component`, its value `c_<UUID>`, of an entity or of an asset                              | `wishem/core/model` "A value of a component field is the ID of a component", D1                            |
| A requirement: a list of fields with a name and a type; `accept` for a `bytes` field; the example            | "A component field can require fields of its target", "An item of the type bytes can have accept", D2, D3  |
| A requirement matches the name of a field of the target and its type                                         | "A component meets a requirement by the names and the types of its fields", D4                             |
| A reference from the workbench store can go to a component of the product store                              | "The validation can check a reference against other models", D7; `wishem/host-nodejs/model-folder`; D10    |
| The product does not refer to the workbench                                                                  | D7: the product gets no `targets`; scenario "A product reference to the workbench"                         |
| References to entities do not change                                                                         | D1: `reference` and `reference-list` keep their rules                                                      |
| Not valid: no target, or the target does not meet the requirement (for example after a rename of a field)    | "A reference that is not valid is a warning", D6                                                           |
| A reference that is not valid keeps its value; a warning, not an error; the model loads                      | the same requirement; `wishem/core/store` "The store accepts a reference that is not valid", "A removal …" |
| The workbench shows the field in an error state; a person repairs it                                         | `wishem/workbench/product-panel` "A reference that is not valid shows in an error state", D12              |
| A read through a reference that is not valid gives no component, and a problem "reference not valid"         | #926; this change gives `checkComponentReference` with the reason (D8)                                     |
| A write through a reference that is not valid is refused; a handler can write only to its own and its target | #926                                                                                                       |

## Approaches

1. **The store checks each reference, and refuses a reference that is not valid.** It is the rule of `asset` and `reference`. It breaks the **Agreed** items: a reference that is not valid keeps its value, and the model loads. Rejected.
2. **A separate check subsystem that holds the state of each reference.** A part of the joined state that the hub keeps after each input of `store` or `product`. It adds a model subsystem and an order rule for one derived value that each reader can calculate from the two parts. Rejected.
3. **A warning of the validation, and a pure check in `core` (selected).** The validation gives a warning, so the store accepts the input and the folder loads. `core` gives one check function. The host, the panel, the tool server, and #926 call it with the models that they read. The rule is in one place, and no new subsystem is necessary.

## Decisions

Each decision here is a decision of the lead agent, not of the owner. Each one obeys the **Agreed** items of #924.

### D1. The field type component and its value

- `FIELD_TYPES` gets `component` as the eighth type, after `asset`.
- The value is a string `c_` and a UUID in lowercase. A value of a different form is an error, with the text of the other IDs (`checkId` with the prefix `c`). Reason: a value of the wrong form can never become valid, and the store must not hold it.
- The value can name a component of an entity or of an asset, and the component that holds it (as a `reference` can name its own entity).
- `reference` and `reference-list` do not change (**Agreed**).

### D2. requires of a component field is a list, with the key of the asset field

The **Agreed** example uses the key `requires` for a `component` field. The key `requires` of an `asset` field is the ID of a component type (#895). The two forms differ by the field type: the validation reads `requires` as an ID for `asset` and as a list for `component`. The TypeScript type is `requires?: Id | FieldRequirement[]`, and `isFieldRequirementList(value)` narrows it.

- An item is `{ name, type, accept? }`. The `name` is a prop name (`isPropName`), so that each name can be a key of the map `props` of D8 and an identifier in a script. No name is in one list two times. The `type` is one of `FIELD_TYPES`, also `component`. An empty list is correct, and each component meets it.
- The problem texts are in "Examples". The paths end with `requires`, the index of the item, and the key.

Rejected: a different key, such as `fields`. It differs from the **Agreed** example. Rejected: a discriminated union of `FieldDefinition` by `type`. Each consumer of `FieldDefinition` then changes, and the benefit is one narrowing in two places.

### D3. accept of an item is one media type

The **Agreed** example gives `"accept": "image/*"`, a string. The `accept` of a `bytes` field is a list. This change keeps the form of the example: one pattern of `isMediaTypePattern`. Only an item of the type `bytes` can have it. Reason: the **Agreed** example is the contract. A list form can come later as a second accepted form with no break.

### D4. A requirement matches by the exact label

An item matches the first field of the target whose `label` is equal to the `name` of the item, character for character, and whose `type` is the `type` of the item. This is the **Agreed** text of #924: "a requirement matches the name of a field of the target and its type", and on `main` the name of a field is its label. A label `Image` does not meet the name `image`. A rename of the label `image` to `picture` makes the reference not valid (result 3 of #924). A label that is not a prop name, such as `main image`, cannot be required, because each name is a prop name (D2).

The interface that #926 uses: `meetsRequirement` and `checkComponentReference` give `props`, a map from each `name` of the requirement to the ID of the field of the target. #926 reads the value of each field of the target through `props[name]`, and makes each write input with the field ID of `props[name]`. The names in the map are the names of the requirement, and the keys of a script are these names. Thus #926 reads and writes through `props` with this rule, and needs no other comparison.

### D5. accept: the target accepts each media type of the item

An item with `accept` matches a `bytes` field only when one item of the `accept` of the field covers the pattern of the item: `*/*` covers each pattern, `<type>/*` covers `<type>/*` and `<type>/<subtype>`, and `<type>/<subtype>` covers only itself. `core` gives `coversMediaType(accept, pattern)` in `media-types.ts`. Reason: #926 writes bytes through the reference, and the gate of #896 refuses a hash whose media type the field does not accept. With this rule, each media type that the requirement accepts is one that the target accepts, so a write that obeys the requirement passes the gate.

Rejected: the field accepts only media types of the item (the other direction). A reader then gets only images, but a writer of a PNG can get a refusal from a field that accepts only `image/jpeg`.

### D6. A reference that is not valid is a warning, and the store refuses no removal for it

- The validation gives one warning for each `component` value whose target is not in the model or in its targets, or does not meet the requirement. The warning names the first item that the target does not meet. The validated model holds the value. The warning texts are in "Examples".
- The store does not change: it drops the warnings (`toInputProblems`), so it accepts each such input. `remove-component`, `remove-entity`, `remove-asset`, `remove-field`, and `remove-component-type` do not check `component` values. The rule of `asset` (a removal of a used asset is refused) does not change.
- The check does not read the flag `enabled` (as D2 of #895). #926 decides what a read of a disabled target gives.
- The warnings of the label check of `main` come after the errors. The reference warnings come before the label warnings, in the order of the values.

### D7. The targets of the validation: the workbench names the product, the product names only itself

`validateModel(data, { targets })` gets the other models that a `component` value can name. A value finds its target in the model first, and then in each model of `targets` in their order. The callers obey the **Agreed** rule: the model of the store `store` of the workbench construct gets the product model in `targets`, and each product model gets no `targets`. A product value that names a component of the workbench is a reference that is not valid.

The store of `core` stays a store of one model and reads no other part. Reason: the store `store` is earlier than the store `product` in the order of the hub, so it cannot read the new product part of the same input, and the store needs no reference check, because it refuses no reference (D6). The **Proposed** item of `concepts.md` "the store `product` validates the product model alone, and the product model refers to nothing of the workbench" stays true.

Rejected: `ApplyContext.read()` in the store `store`. The part `product` is later in the order, and the result has no use in the store.

### D8. The lookup of a target in core

A new file `core/src/references.ts` gives four functions (Interfaces):

- `meetsRequirement(definition, requires)`: the map from each name of the requirement to the ID of the field of the target (a `PropMap`), or the first item that the definition does not meet.
- `findComponent(scope, id)`: the target in the first model of the scope that has the ID: the name of its store, its owner (an entity or an asset), the kind of the owner, its component, and its definition.
- `checkComponentReference(scope, field, value)`: `{ ok: true, target, props }`, or `{ ok: false, reason: 'no-target' }`, or `{ ok: false, reason: 'requirement', target, unmet }`.
- `componentTargets(scope, field)`: each component of the scope that meets the requirement, in the order of the scope, then of the entities, the assets, and the components.

A scope is a list of `{ store, model }`, and the own model is first. `validateModel` uses `meetsRequirement` and `findComponent` with the scope `[{ store: '', model }, ...targets]`, so the rule is in one place. #926 calls `checkComponentReference` with the scope of its construct, and uses `target.store` and `props` to make the write input and the read. `describeRequirementItem(item)` gives the text `"image" of the type "bytes" that accepts "image/*"`, which the warning and the panel share.

### D9. The host prints the warnings of the workbench with the product model

- `startConstruct` reads the product folder first, and then validates the workbench folder with `targets: [productModel]`. The two reads stay one after the other only when a product is given. Reason: the warnings of the start must not name a valid reference into the product.
- `attachModelFolderStorage` gets the option `targets?: () => readonly Model[]`. `startConstruct` gives the storage of the store `store` the function `() => [hub.read()[PRODUCT_ID]]` when a product is mounted, and gives the storage of the product no option. Each read of the workbench folder uses it, and prints the warnings of that read as on `main`.
- `workbench-app/scripts/generate.ts` (`pnpm generate`) validates a workbench model folder with no product, so it gives no `targets`. It prints a warning for each reference into the product, also for a valid one. This warning is expected: `generate` writes the types of the props and reads no product.
- A change of the product does not print a warning for the workbench. Reason: the storage of the workbench does not read its folder for a change of the product, and a line for each reference after each product input is noise. The panel shows the state at once (D12), and `query` gives it to the agent (D14).

### D10. The select Model of the product panel (a Proposed item of #924, settled)

The **Proposed** item says that the panel edits a `component` field "in the workbench and in the product". The page has no tool for the workbench model now. Results 1 and 3 of #924 put the reference in a workbench component, so the panel must show it. The panel gets the catalog select `Model` with `Product` (the first value) and `Workbench`, above the entity list. With `Workbench`, the list and the inspector show the part `store`, each change goes to `store/<operation>`, and the fault callout of `play` does not show. A change of the select clears the selection. The delta of `wishem/workbench/product-panel` calls the part that the select gives "the model of the panel", and its store "the store of the panel", and each requirement of the panel of `main` that names only the part `product` names them. The select is state of the page only, as the selection is (#710 keeps the selection in the workbench model later).

Rejected: one list with the entities of the two models under two headings. The names of two models in one list are easy to confuse, and each row then needs its model. Rejected: a second panel for the workbench. It doubles the layout of the page for one select.

D10 is a decision of the lead agent. The lead agent puts it in the review issue of the milestone with this line:

```text
Ruling: the product panel gets the select Model (Product | Workbench), because results 1 and 3 of #924 put the reference in a workbench component. Cost if wrong: one select and its baselines.
```

### D11. The select of a component field

- `FieldRow` gives a `component` field a native `<select>` with the classes of the select of a `reference` field. A field of the workbench groups the options in `<optgroup label="Workbench">` and `<optgroup label="Product">`. A group with no option does not show. Reason: the `reference` row uses a native select, and the catalog `Select` has no groups. #822 moves the panels onto the catalog components later, for each select of the row together.
- The options are `componentTargets` of the scope of the model of the panel: `[store, product]` for `Workbench`, `[product]` for `Product`. An option text is `<type label> · <short ID of the component> in asset <short ID>` or `in <entity name> · <short ID>`, with the `entityName` and `shortId` of `entity-name.ts`.
- A field with no value shows the disabled option `No value`, as a `reference` field.
- A change commits, as for a `reference` field.

### D12. The error state of a reference that is not valid

- The row calls `checkComponentReference` with the scope of D11 at each render, so it follows each change of the two parts with no event of its own. Reason: a rename of a field of the product changes the part `product`, and the panel reads it with `usePart`.
- With `ok: false`, the select shows the value as a selected disabled option: the option text and `(not valid)` when the target exists, or the short ID and `(not valid)` when it does not. The select gets `aria-invalid="true"`, the border `danger-text` (`aria-invalid:border-danger-text`, as `controlStateClass`), and `aria-describedby` with the ID of the reason line.
- The reason line is UI text in `danger-text` below the control, with no role `alert`. Reason: an `alert` is for the outcome of an action of the person, and this line is a state that can be there when the page opens. An `alert` line of a rejected change shows below it.
- The texts: `The reference is not valid: no component has the ID <ID>. Select a different component.`, and `The reference is not valid: <type label> · <short ID> has no field <item>. Select a different component.`, where `<item>` is the text of `describeRequirementItem`.
- No new token and no new component. The catalog gets the states of the row (UI).

### D13. The view types, the script types, and the renderers

`view-types.ts` gives a `component` field `string | undefined` in `Props` and `string` in `Values`. `script-types.ts` gives `string | undefined`. The React renderer holds no entity for a `component` field (`hold.ts` reads only `reference` and `reference-list`). The PixiJS renderer and the Godot renderer give the value as a string with no code change; a test of each shows it.

### D14. The tool server of the agent

- `schemas.ts`: `requires` is `z.union([z.string(), z.array(requirementSchema)])`, with a description for each form. `toField` copies it.
- `query` adds one line to `warnings` for each reference that is not valid, with the text of the warning of the validation: `validateModel(model, { targets })` with the part `product` for the target `workbench`, and no `targets` for `product`. The lines of the sidecars stay first. With the option `componentType`, `warnings` holds only the reference lines of the components of that type.
- `guide/model-contract.md`: eight field types, the form of `requires` with the example of #924, the rule of D4 and D5, and a reference that is not valid. Its code examples pass the check of the guide.

### D15. productChanges sends a component value with no wait

The store accepts each `component` value of the right form (D6), so a value that names a component that the product construct does not have yet needs no wait. `namedBy` gives nothing for a `component` field now. A test shows it: a new entity with a `component` value that names a component of a new asset gives part inputs, and the store of the product construct accepts each one.

### D16. The questions of #924

The questions 1 (the order of the writes) and 2 (a `changed` event on the target) belong to #926. This change gives no write through a reference.

## Interfaces

All in `@thrashplay/wishem-core` (`core`) unless named.

```ts
// core/src/model.ts
export type FieldType =
  'string' | 'number' | 'boolean' | 'reference' | 'reference-list' | 'bytes' | 'asset' | 'component'

/** The field types, in the order of the specification. */
export const FIELD_TYPES: readonly FieldType[] // [..., 'asset', 'component']

/** One item of the `requires` of a `component` field. */
export interface FieldRequirement {
  /** A prop name. It matches the first field whose label is this name exactly. */
  name: string
  type: FieldType
  /** Only for the type `bytes`: one media type that the field of the target must accept. */
  accept?: string
}

export interface FieldDefinition {
  id: Id
  label: string
  type: FieldType
  accept?: string[]
  /** On an `asset` field: the ID of a component type. On a `component` field: the fields that the target must have. */
  requires?: Id | FieldRequirement[]
}
```

```ts
// core/src/validate-model.ts
export interface ValidateOptions {
  /** The other models that a `component` value can name, after the model itself. Default: none. */
  targets?: readonly Model[]
}
export const validateModel: (data: unknown, options?: ValidateOptions) => ValidationResult
```

```ts
// core/src/media-types.ts
/** True when one item of `accept` covers each media type of `pattern`. */
export const coversMediaType: (accept: readonly string[], pattern: string) => boolean
```

```ts
// core/src/references.ts (new)
import type { PropMap } from './prop-names.js'

/** A model and the name of its store. The model of the field is first. */
export interface ScopeModel {
  store: string
  model: Model
}
export type ReferenceScope = readonly ScopeModel[]

export interface ComponentTarget {
  store: string
  ownerKind: 'entity' | 'asset'
  owner: ComponentOwner
  component: Component
  definition: ComponentTypeDefinition
}

export type RequirementResult = { ok: true; props: PropMap } | { ok: false; unmet: FieldRequirement }

export type ReferenceCheck =
  | { ok: true; target: ComponentTarget; props: PropMap }
  | { ok: false; reason: 'no-target' }
  | { ok: false; reason: 'requirement'; target: ComponentTarget; unmet: FieldRequirement }

export const isFieldRequirementList: (value: FieldDefinition['requires']) => value is FieldRequirement[]
export const meetsRequirement: (
  definition: ComponentTypeDefinition,
  requires: readonly FieldRequirement[],
) => RequirementResult
export const findComponent: (scope: ReferenceScope, id: Id) => ComponentTarget | undefined
/** `field` is a `component` field. No `requires` is the empty requirement. */
export const checkComponentReference: (scope: ReferenceScope, field: FieldDefinition, value: Id) => ReferenceCheck
export const componentTargets: (scope: ReferenceScope, field: FieldDefinition) => ComponentTarget[]
/** For example `"image" of the type "bytes" that accepts "image/*"`. */
export const describeRequirementItem: (item: FieldRequirement) => string
```

```ts
// host-nodejs/src/model-folder-storage.ts
export interface ModelFolderStorageOptions {
  // ... the options of main
  /** The other models of the validation of each read. Default: none. */
  targets?: () => readonly Model[]
}
```

```ts
// agent/src/tools/schemas.ts
const requirementSchema: z.ZodObject<{ name: z.ZodString; type: z.ZodEnum; accept: z.ZodOptional<z.ZodString> }>
// newFieldShape.requires: z.union([z.string(), z.array(requirementSchema)]).optional()
```

```ts
// workbench-app/src/components/FieldRow.tsx
export interface ComponentOption {
  id: Id
  /** For example `Sprite · c_9d8c7b6a in asset a_5f0e1d2c`. */
  text: string
}
export interface ComponentOptionGroup {
  /** No label for a field of the product. */
  label?: 'Workbench' | 'Product'
  options: readonly ComponentOption[]
}
/** The state of the value of a `component` field. */
export interface ReferenceState {
  /** The text of the selected option, for example `Sprite · c_9d8c7b6a in asset a_5f0e1d2c`. */
  text: string
  /** The reason line. No value: the reference is valid. */
  problem?: string
}
export interface FieldRowProps {
  // ... the props of main
  /** The options of a `component` field. */
  groups?: readonly ComponentOptionGroup[]
  /** The state of the value of a `component` field. */
  reference?: ReferenceState
}

// workbench-app/src/components/component-field.ts (new)
export const componentFieldView: (
  scope: ReferenceScope,
  field: FieldDefinition,
  value: FieldValue | undefined,
) => { groups: ComponentOptionGroup[]; reference?: ReferenceState }

// workbench-app/src/components/ProductPanel.tsx
export type PanelModel = 'product' | 'workbench'
export interface ProductPanelProps {
  model: Model
  /** The models that the `component` fields of `model` can name, `model` first. */
  scope: ReferenceScope
  /** The value of the select Model. */
  source: PanelModel
  onSource: (source: PanelModel) => void
  // ... the props of main
}

// workbench-app/src/components/EntityInspector.tsx
export interface InspectedComponent {
  // ... the keys of main
  /** The options and the state of each `component` field, by field ID. */
  componentFields?: Readonly<Record<Id, { groups: readonly ComponentOptionGroup[]; reference?: ReferenceState }>>
}
```

`ProductTool` reads the parts `product` and `store`, holds the value of the select `Model`, and sends `${store}/${operation}` with the store `product` or `store`.

## Data Model

The model folder is the store of persisted data. No file and no key of a file is new. New: the relationship "Names" from `FieldValue` to `Component`, and `FieldRequirement` in a `FieldDefinition`. Modified: `FieldDefinition.requires` has two forms.

```mermaid
erDiagram
  ComponentTypeDefinition ||--o{ FieldDefinition : "has"
  ComponentTypeDefinition ||--o{ Component : "types"
  Entity |o--o{ Component : "holds"
  Asset |o--o{ Component : "holds"
  Component ||--o{ FieldValue : "has"
  FieldDefinition ||--o{ FieldValue : "types"
  FieldValue }o--o{ Entity : "refers to"
  FieldValue }o--o| Asset : "uses"
  FieldValue }o--o| Component : "names"
  Component {
    string id PK
    string type FK
  }
  FieldDefinition {
    string id PK
    string type
    json requires "asset: a type ID; component: a list of items"
  }
```

A `FieldValue` of the type `component` names zero or one `Component`: none when the reference is not valid. In the workbench folder, the component can be in the product folder. The diagram of the architecture document applies to each model folder and shows the line in one folder; its text gives the rule of the two folders.

```mermaid
classDiagram
  class FieldDefinition {
    id: Id
    label: string
    type: FieldType
    accept?: string[]
    requires?: Id | FieldRequirement[]
  }
  class FieldRequirement {
    name: string
    type: FieldType
    accept?: string
  }
  class ScopeModel {
    store: string
    model: Model
  }
  class ComponentTarget {
    store: string
    ownerKind: entity | asset
    owner: ComponentOwner
    component: Component
    definition: ComponentTypeDefinition
  }
  class ReferenceCheck {
    ok: boolean
    reason?: no-target | requirement
    props?: PropMap
    unmet?: FieldRequirement
  }
  FieldDefinition o-- FieldRequirement : requires (component)
  ReferenceCheck --> ComponentTarget
  ComponentTarget ..> ScopeModel : found in
```

The validity of a reference changes with the model, not with an input to the reference:

```mermaid
stateDiagram-v2
  [*] --> NoValue
  NoValue --> Valid: set-field with a target that meets the requirement
  NoValue --> NotValid: set-field with an ID that has no target, or a target that does not meet it
  Valid --> NotValid: the target is removed, or a required field is renamed, removed, or changed
  NotValid --> Valid: a different target is selected, or the target is repaired, or a rewind
  Valid --> NoValue: clear-field
  NotValid --> NoValue: clear-field
```

## The path of a rename of a required field

Each participant exists on `main`. The new steps are the check with the product model and the error state.

```mermaid
sequenceDiagram
  participant P as Person (editor)
  participant F as Storage product-files
  participant H as Workbench hub
  participant S as Store product
  participant G as Page (ProductTool)
  P->>F: write definitions/sprite.json (label "picture"), one rename
  F->>F: read, validateModel (no targets)
  F->>H: product/replace-model
  H->>S: apply
  S-->>H: new part (no error: no store refuses for a reference)
  H-->>G: applied (part product changed)
  G->>G: checkComponentReference([store, product], target, c_9d8c…)
  G-->>P: row "target" in the error state
  P->>F: write the label "image" again
  F->>H: product/replace-model
  H-->>G: applied
  G-->>P: row "target" valid
```

A refused `replace-model` follows `main`: the storage prints the problem and keeps the last correct model. A start of the workbench reads the product folder first and validates the workbench folder with `targets: [product]` (D9).

The C4 context level and the container level do not change. Reason: the workbench process reads and writes both model folders on `main`, and a reference is data in a folder, not an interaction of two runtime units. The entity diagram of the model folder changes (Task 2). The component diagram of the page changes (Task 7): the product panel reads the part of the model that the select `Model` gives (`product` or `store`), and sends its inputs to the store of that model (`product/<operation>` or `store/<operation>`).

## Examples

The fixture of the test guide (Task 8: `workbench-app/tests/fixtures/refs/`). It adds two component types and an asset to the sample product, and one component type and one entity to the base workbench.

```jsonc
// product/definitions/sprite.json
{ "id": "ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f", "label": "Sprite",
  "fields": [{ "id": "fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a", "label": "image", "type": "bytes", "accept": ["image/*"] }] }
// product/definitions/caption.json
{ "id": "ct_9e3a4b5c-6d7e-4f8a-9b0c-1d2e3f4a5b6c", "label": "Caption",
  "fields": [{ "id": "fld_0f4b5c6d-7e8f-4a9b-8c0d-2e3f4a5b6c7d", "label": "image", "type": "string" }] }
// product/state.json: the sample entity gets a Caption component; the asset has a Sprite component with no value
{
  "entities": [{ "id": "e_99969ed3-f499-4dbb-bf6d-958db4542884", "enabled": true, "components": [
    "... Counter and Color of the sample product ...",
    { "id": "c_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", "type": "ct_9e3a4b5c-6d7e-4f8a-9b0c-1d2e3f4a5b6c", "enabled": true,
      "fields": { "fld_0f4b5c6d-7e8f-4a9b-8c0d-2e3f4a5b6c7d": "hero" } }
  ] }],
  "assets": [{ "id": "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f", "enabled": true, "components": [
    { "id": "c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a", "type": "ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f", "enabled": true, "fields": {} }
  ] }]
}
// model/definitions/generator.json
{ "id": "ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e", "label": "Generator",
  "fields": [{ "id": "fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f", "label": "target", "type": "component",
               "requires": [{ "name": "image", "type": "bytes", "accept": "image/*" }] }] }
// model/state.json: the app bar entity of the base workbench, and the Generator entity
{
  "entities": [
    "... the AppBar entity e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2 of the base workbench ...",
    { "id": "e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b", "enabled": true, "components": [
      { "id": "c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a", "type": "ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e", "enabled": true,
        "fields": { "fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f": "c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a" } } ] }
  ]
}
```

The `Sprite` component has no value for `image`. Reason: with #896, a hash needs bytes in the byte index, and the requirement reads the definition, not the value.

A terminal session after this change (the folders are examples):

```
$ node nodejs/wishem/command/dist/cli.js start /tmp/925/model --product /tmp/925/product
wishem: model /tmp/925/model
wishem: product /tmp/925/product
wishem: 2 component types, 2 entities
wishem: product: 4 component types, 1 entity, 1 asset
wishem: link at ws://127.0.0.1:4747/link
```

An error case: the workbench folder names a component that does not exist. The construct starts:

```
wishem: model /tmp/925/model
wishem: product /tmp/925/product
wishem: warning in state.json: Entity e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b has the field "target" of "Generator", which refers to the component "c_00000000-0000-4000-8000-000000000000", and no component has that ID
wishem: 2 component types, 2 entities
wishem: product: 4 component types, 1 entity, 1 asset
wishem: link at ws://127.0.0.1:4747/link
```

An input through the link, and the refusal of a value of the wrong form:

```jsonc
// sent
{ "t": "submit", "request": 1, "subsystem": "raw-1234",
  "input": { "type": "store/set-field", "payload": { "component": "c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a",
    "field": "fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f", "value": "e_99969ed3-f499-4dbb-bf6d-958db4542884" } } }
// received
{ "t": "result", "request": 1, "result": { "ok": false, "reason": "invalid", "problems": [
  { "message": "Entity e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b has the field \"target\" of \"Generator\", which has the ID \"e_99969ed3-f499-4dbb-bf6d-958db4542884\" with the prefix \"e_\", but the prefix \"c_\" is necessary",
    "path": ["entities", 1, "components", 0, "fields", "fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f"] } ] } }
```

The same input with `c_00000000-0000-4000-8000-000000000000` gives `{ "ok": true, "seq": <n> }`.

The exact texts of the validation. Each text is in a code block, so that Prettier does not change it. `<Owner>` is `Entity <ID>` or `Asset <ID>`, and `<field thing>` is `Field "<label>" of Component type "<type>"`, in the form of `main`.

- A value of the wrong form (error; the texts of `checkId` of `main`). A value that is not an ID:

  ```text
  <Owner> has the field "<label>" of "<type>", which has the ID "<value>", which is not "c_" and a UUID in lowercase
  ```

  An ID with the prefix of a different kind (the text of the link example):

  ```text
  <Owner> has the field "<label>" of "<type>", which has the ID "<value>" with the prefix "<other>_", but the prefix "c_" is necessary
  ```

- No target (warning):

  ```text
  <Owner> has the field "<label>" of "<type>", which refers to the component "<ID>", and no component has that ID
  ```

- A target that does not meet the requirement (warning):

  ```text
  <Owner> has the field "<label>" of "<type>", which refers to the component "<ID>" of the type "<target type>", which has no field <item>
  ```

  `<item>` is `"image" of the type "bytes"`, and with `accept`, `"image" of the type "bytes" that accepts "image/*"`.

- `requires` on a different type (error; it replaces the text of `main`):

  ```text
  <field thing> has `requires`, but only a field of the type "asset" or "component" has it
  ```

- `requires` of a `component` field that is not a list:

  ```text
  <field thing> has the type "component" and `requires` that is not a list
  ```

- `requires` of an `asset` field that is not a string: the text of `main` (`requires the component type <value>, which is not defined`).

- An item that is not an object:

  ```text
  <field thing> has the item <index> of `requires`, which is not an object
  ```

- A name that is not a prop name:

  ```text
  <field thing> has the name <value> at the index <index> of `requires`, which is not a letter and then letters and digits
  ```

- A name two times:

  ```text
  <field thing> has the name "<name>" two times in `requires`
  ```

- A type that is not known:

  ```text
  <field thing> has the type <value> at the index <index> of `requires`, but the types are <the eight types>
  ```

- `accept` on an item that is not `bytes`:

  ```text
  <field thing> has `accept` at the index <index> of `requires`, but only an item of the type "bytes" has it
  ```

- A media type of the wrong form:

  ```text
  <field thing> has the media type <value> at the index <index> of `requires`, which is not "<type>/<subtype>", "<type>/*", or "*/*" in lowercase
  ```

The paths: a definition problem ends with `["requires"]`, `["requires", <index>]`, or `["requires", <index>, "name" | "type" | "accept"]`. A value problem and a warning end with `["fields", <field ID>]`.

## UI

The look and feel uses only the tokens and the components of the catalog. The lead agent decided it alone (`docs/autonomous-flow.md`, "How a change is made"). The options were three: (A) the catalog select `Model` above the list (selected), (B) two headings in one list, (C) a second panel. A keeps one list and one inspector, adds one control that the catalog has, and is narrow with no new layout. B and C are rejected in D10.

The product panel with the model `Workbench`, wide (768 pixels or more):

```text
┌──────────────────────────────┬─────────────────────────────────────────────────────────────┐
│ Model                        │ Generator                                                   │
│ [ Workbench             ▾ ]  │ E_5E6F7A8B-9C0D-4E1F-8A2B-4C5D6E7F8A9B                      │
│──────────────────────────────│ [x] Enabled                                                 │
│  AppBar          E_C0D5E6F1  │ Generator C_4D5E6F7A                                        │
│ ▌Generator       E_5E6F7A8B  │ [x] Enabled                                                 │
│                              │ target  COMPONENT [ Sprite · c_9d8c7b6a in asset … ▾ ] Clear│
└──────────────────────────────┴─────────────────────────────────────────────────────────────┘
```

The open select of `target`:

```text
  Product
    Sprite · c_9d8c7b6a in asset a_5f0e1d2c   ✓
```

The row in the error state after the rename of `image`:

```text
target  COMPONENT [ Sprite · c_9d8c7b6a in asset a_5f0e1d2c (not valid) ▾ ]  Clear
                  The reference is not valid: Sprite · c_9d8c7b6a has no field "image" of the
                  type "bytes" that accepts "image/*". Select a different component.
```

Narrow (below 768 pixels): the select `Model`, then the list, then the inspector, in one column. Each row shows its label above its control (the rule of `main`), and the reason line wraps below the control.

Additions to the style guide (`workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx`):

- "Field row, component": a valid reference of a field of the workbench, with the two groups.
- "Field row, component, no value".
- "Field row, component, not valid" (no target) and "Field row, component, requirement not met".
- "Field row, component, saving" and "Field row, component, not saved" (`initial`), and "Field row, component, no input port".
- "Product panel, workbench": the panel with the select `Model` at `Workbench`, in the wide and the narrow section (`Narrow.tsx`).

The states of the row: empty (`No value`), valid, not valid (two reasons), saving (disabled, `aria-busy`), not saved (the `alert` line below the reason line), disabled (no input port), light and dark. The select `Model` has the states of the catalog select: closed, open, and focus, in light and dark.

Keyboard and focus: the select `Model` is the first stop of the panel in the tab order, then the entity list, then the inspector. The native select of the row opens with Space, Alt+Down, or Enter, and a selection commits. The reason line is not focusable; the select names it with `aria-describedby`, so a screen reader reads it with the select. After a commit, the focus stays on the select.

## Failure Modes

| Failure                                                                   | Behavior                                                                                                    | Recovery                                            |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| A person renames or removes a required field, or removes the target       | The store accepts it. The row shows the error state at once. The terminal prints nothing for the workbench  | Rename back, select a different component, or clear |
| A hand edit of the workbench folder names a component that does not exist | The storage reads the model, prints one warning line that names `state.json`, and the store holds the value | Correct the value                                   |
| A value of the wrong form (an entity ID) in an input or a hand edit       | The store refuses the input; a hand edit prints the problem and keeps the last correct model (as on `main`) | Correct the value                                   |
| The product is not mounted                                                | The workbench validates with no targets; a workbench reference into the product gives a warning at the read | Mount the product                                   |
| Two stores hold one component ID                                          | The own model wins (D7). UUIDs make it rare                                                                 | None needed                                         |
| An agent writes a `requires` of the wrong form                            | `addField` gives the error result with the problem of the store                                             | Send a correct definition                           |

Each input of this change is a `set-field` or a `clear-field` of `main`, and is idempotent in the same way: the same value gives the same part.

## Package Impact

Each package is private. The version of each is `0.1.0`. A break before `1.0.0` is a `minor` bump.

| Package                                | Bump  | Why                                                                                                                     |
| -------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`              | minor | **Breaking** (type): `FieldDefinition.requires` is `Id \| FieldRequirement[]`. The field type, the warnings, the lookup |
| `@thrashplay/wishem-host-nodejs`       | minor | The warnings of the workbench model use the product model; the option `targets` of the storage                          |
| `@thrashplay/wishem-renderer-react`    | minor | The view types of a `component` field                                                                                   |
| `@thrashplay/wishem-scripts`           | minor | The script types of a `component` field                                                                                 |
| `@thrashplay/wishem-agent`             | minor | `addField` and `addComponentType` take a `component` field; `query` gives the reference warnings; the guide topic       |
| `@thrashplay/wishem-workbench-app`     | minor | The select `Model`, the workbench model in the panel, the select and the error state of a `component` field             |
| `@thrashplay/wishem-command`           | patch | `wishem start` reads a model with a `component` field and prints the warnings of the workbench references               |
| `@thrashplay/wishem-product-build`     | patch | A product build reads a product with a `component` field (the new `core`)                                               |
| `@thrashplay/wishem-construct-manager` | patch | `productChanges` and the product construct get a `component` value (the new `core`)                                     |
| `@thrashplay/wishem-update`            | patch | A handler gets the value of a `component` field (the new `core`)                                                        |
| `@thrashplay/wishem-renderer-pixi`     | patch | A view gets the value of a `component` field (the new `core`)                                                           |
| `@thrashplay/wishem-renderer-godot`    | patch | A view gets the value of a `component` field (the new `core`)                                                           |

The packages `construct-manager`, `update`, `renderer-pixi`, and `renderer-godot` change only tests and READMEs. Each of them reads a model or the props of a model with the new `core`, so it gets the patch of changeset 21. `docs-check`, `hub`, `clock`, and the others (`docs-check` has no changed file) read no `component` value, and get no bump.

The changesets, one for each distinct change:

1. `core` minor: the field type `component`, whose value is the ID of a component.
2. `core` minor: the `requires` of a `component` field, a list of the fields that the target must have (**breaking** for code that reads `requires` as an ID).
3. `core` minor: a reference that is not valid is a warning of the validation, not an error.
4. `core` minor: the option `targets` of `validateModel`.
5. `core` minor: `coversMediaType`.
6. `core` minor: `meetsRequirement`.
7. `core` minor: `findComponent`.
8. `core` minor: `checkComponentReference`.
9. `core` minor: `componentTargets`.
10. `core` minor: `describeRequirementItem`.
11. `host-nodejs` minor: the warnings of the workbench model use the product model.
12. `host-nodejs` minor: the option `targets` of `attachModelFolderStorage`.
13. `renderer-react` minor: the generated view types give a `component` field as a string.
14. `scripts` minor: the generated script types give a `component` field as a string.
15. `agent` minor: `addField` and `addComponentType` take a `component` field with `requires`.
16. `agent` minor: `query` gives the warnings of the component references of the target.
17. `agent` patch: the guide topic `model-contract` gives the field type `component`.
18. `workbench-app` minor: the select `Model` shows the workbench model in the product panel.
19. `workbench-app` minor: the product panel edits a `component` field with a select of the components that meet its requirement.
20. `workbench-app` minor: the product panel shows a reference that is not valid in an error state.
21. `command`, `product-build`, `construct-manager`, `update`, `renderer-pixi`, `renderer-godot` patch: these packages read a model or the props of a model with a `component` field.

The plan commit adds the empty changeset `925-component-field-plan.md`.

## Changes of the same files

Three planned changes are not on `main`. The change that merges second merges `main` first and reconciles with "What to reconcile".

| Change | Shared files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Shared requirements                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #896   | `core/src/index.ts`, `index.test.ts`, `store.test.ts`, `store.hub.test.ts`, `README.md` (this change does not change `store.ts`; #896 does); `host-nodejs/src/start-construct.ts` (#896 adds the byte indexes and the start of D9 of #896 at the place of `readValid`), `model-folder-storage.ts` (#896 adds `byteIndex`, `firstBytes`, `onAssetWrite`), `start-construct.test.ts`, `README.md`; `construct-manager/src/construct-manager.ts` and `inProcessLauncher` (#896 changes the options to `{ scripts, productScripts, onScriptsScan }`; Task 4.4 uses `inProcessLauncher` in `construct-manager.test.ts`); `scripts/README.md`; `agent/guide/model-contract.md`; `docs/glossary.md`; `docs/architecture/render.mjs` and `README.md` (the entity diagram of the model folder: #896 adds the asset files); `command/README.md`                                                                                                                                                                                                                                                                                                                                                                                                    | `wishem/architecture/diagrams` "The entity diagram of the model folder": both MODIFY it. `wishem/core/store`: #896 MODIFIES "The same inputs give the same model" and ADDS the gate "A store with a byte index refuses a media type that the field does not accept", which is the base of D5; this change only ADDS. `wishem/host-nodejs/model-folder`: #896 MODIFIES "The store follows the model files"; this change only ADDS. `wishem/scripts/script-contract`: both ADD. `wishem/agent/guide`: #896 changes the text of the topic, this change ADDS a requirement |
| #845   | `host-nodejs/src/start-construct.ts` (`wrapStore`, `onStart`), `model-folder-storage.ts` (`onIdle`), `README.md`; `scripts/src/script-types.ts`, `script-types.test.ts`, and `README.md`; `renderer-react/README.md` and `src/Renderer.test.tsx` (Task 4.1); `update/src/update.test.ts` (Task 4.2); `workbench-app/scripts/e2e-server.ts`, `playwright.config.ts`, `.gitignore`, `README.md`, `src/Page.tsx` (it shows the panel), `src/Page.test.tsx`, `src/style-guide/sections/components/Narrow.tsx`, `tests/product.spec.ts` with the baselines `product-light.png` and `product-dark.png` (#845 Task 13.4 and Task 7.3 of this change update them), `tests/style-guide.spec.ts` with the baselines `components-light.png` and `components-dark.png`; `docs/autonomous-flow.md` (the table of the ports: #845 adds 4189 and 4191, this change 4192); `docs/glossary.md` (this change: **Product panel** and the new entries); `docs/concepts.md`; `docs/architecture/render.mjs` and `README.md` (#845 changes the container diagram and the component diagram of the workbench process; this change changes the entity diagram and the product panel of the component diagram of the page); `docs-check/src/architecture.test.ts` | `wishem/scripts/script-contract`: #845 MODIFIES "The generator writes a type of the props of each script"; this change ADDS "The type of a component field in a script is a string". `wishem/design-system/component-catalog`: both ADD. `wishem/host-nodejs/model-folder`: both ADD. `wishem/architecture/diagrams`: different requirements (#845 MODIFIES the container diagram and the component diagram of the workbench process; this change MODIFIES the entity diagram and the component diagram of the page)                                                   |
| #550   | `docs/architecture/render.mjs` and `README.md` (#550 changes the package view and the container diagram; this change changes the entity diagram and the product panel of the component diagram of the page); `docs/concepts.md`; `docs/autonomous-flow.md` (#550 changes a different section; Task 8 changes the table of the ports); `workbench-app/README.md`; the build filter `"@thrashplay/wishem-*"` of "The test guide" (#550 changes the filter of the guides to `"@thrashplay/wishem*"`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `wishem/architecture/diagrams`: #550 MODIFIES "The container diagram of the runtime units" and "The package dependency view"; this change MODIFIES "The entity diagram of the model folder" and "The component diagram of the page". No package or dependency of this change changes the package view, which does not show `@thrashplay/wishem`                                                                                                                                                                                                                        |

A screenshot baseline is a binary file, and git cannot merge it as text. The second change to merge makes the shared baselines again.

## What to reconcile

The lead agent does each reconcile before the apply or before the merge. No task of this change does it.

For each of #896 and #845: the second change to merge makes the baselines `product-light.png`, `product-dark.png`, `components-light.png`, `components-dark.png`, and the baselines of the project `run` (`run-paused-light.png`, `run-paused-dark.png`, and `run-narrow-dark.png`, which show the select `Model`) again with `test:ui:update`, one project in each command, and looks at each one in light and dark.

### #896 (byte storage)

When #896 merges first, this change needs these edits:

- Task 3: `startConstruct` of #896 reads the folders and makes a byte index for each store. Put the order of D9 (the product first, then the workbench with `targets`) into the start of #896, and keep its byte indexes. The option `targets` of the storage joins the options of #896.
- Task 2: the delta of "The entity diagram of the model folder" copies the text and the scenarios of #896 (the asset files), and adds the scenario "A field value names a component". The diagram keeps the entities of #896 and adds the line "Names".
- Task 5: `model-contract.md` keeps the text of #896 on the refusal of a hash with no entry.
- Task 4.4: the test in `construct-manager.test.ts` uses the `inProcessLauncher` options of #896 (`{ scripts, productScripts, onScriptsScan }`).
- The test guide: the `Sprite` component stays with no value, so no byte is necessary.

When this change merges first, #896 needs these edits:

- The start of D9 of #896 keeps the order of D9 of this change and the option `targets`.
- The delta of "The entity diagram of the model folder" of #896 copies the scenario "A field value names a component".
- Each model literal of a new test of #896 can hold a `component` field with no change; no edit is necessary for a model with no such field.

### #845 (scripts in the workbench)

When #845 merges first, this change needs these edits:

- Task 3: `startConstruct` with `wrapStore`: the validation of the start is before the wrap, so the option `targets` is in `readValid` and does not touch `wrapStore`. `onIdle` of the storage stays.
- Task 4: `script-types.ts` of #845 has the custom handlers; add `component` to `propType` only.
- Task 8: the port table holds 4189 and 4191 of #845; add 4192. `e2e-server.ts` and `playwright.config.ts` hold the servers `--scripts` and `--stage-send`; add `--refs`.
- The workbench model with scripts can hold the `Generator` entity: the base workbench script `AppBar` acts only on `AppBar` components.

When this change merges first, #845 needs these edits:

- The port table and the two config files of the first list.
- The workbench scripts (#845) write the part `store`; the select `Model` at `Workbench` shows these writes with no change.

### #550 (the CI release)

When #550 merges first, this change needs these edits: the build filter of "The test guide" is `"@thrashplay/wishem*"`. Tasks 2 and 7 run the render script on the `render.mjs` of #550, which leaves the package view the same.

When this change merges first, #550 needs no edit: this change adds no package and no dependency, so the package view does not change.

## Issues of the same files

The issue #919, "The diagrams spec has two scenarios that disagree about the product scripts folder", is closed. Two open issues of the type `Bug` have the label `app:wishem` (checked on 2026-11-29). This change does not fix either one:

- #943: not done. It is about the label of the container diagram in `render.mjs`, a different diagram.
- #947: not done. It is a test of #845 in `workbench-app/src/start.scripts.child.test.ts`.

These open issues of other types touch the same files or behavior:

| Issue | What this change does                                                                                                                         |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| #926  | Not done. It uses `checkComponentReference`, `findComponent`, `ComponentTarget.store`, and `props` of this change.                            |
| #900  | Not done. The select of an `asset` field and the assets section stay with #900. The select `Model` and the component select are ready for it. |
| #822  | Not done. The component select is a native select with the classes of the `reference` row (D11). #822 moves each select of the row together.  |
| #715  | Not done. The component select commits on a change, as the `reference` select does.                                                           |
| #716  | Not done. The check of D12 runs at each render of a row; #716 can add the memo for each row.                                                  |
| #710  | Not done. The value of the select `Model` is state of the page, as the selection is.                                                          |
| #713  | Not done. The panel adds or removes no entity or component. The removal of a target is through the link or a hand edit in the test guide.     |
| #906  | Not done. `remove-component` of a component of an asset stays with #906; a removal of the target works through `remove-asset` here.           |
| #557  | Not done. The paths of the new problems follow the form of `main`.                                                                            |
| #886  | Not done. Its items are in `validate-model.ts`; an implementer does not fix them.                                                             |
| #918  | Not done. Its Minors are in `agent`; an implementer does not fix them.                                                                        |

## The test guide

The expected results are the results **after this change**, except the lines marked "on `main`", which come from the real run of the validation of `main` in "Context" and the line form of `formatProblem` of `main`. Run each command from the root of the repository. Terminal 1 runs the workbench or the command. Terminal 2 runs the other commands. The steps 1 to 6 are the terminal and the link; the steps 7 to 14 are the page (results 1 and 3 of #924, and the error state of result 4).

Setup:

```bash
pnpm install
pnpm build --filter "@thrashplay/wishem*"
G=$(mktemp -d)
cp -r nodejs/wishem/workbench/model "$G/model"
cp -r nodejs/wishem/sample-product/model "$G/product"
cp -r nodejs/wishem/workbench-app/tests/fixtures/refs/model/. "$G/model/"
cp -r nodejs/wishem/workbench-app/tests/fixtures/refs/product/. "$G/product/"
RAW=nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs
REWIND=nodejs/wishem/docs/milestones/a2-time/rewind-client.mjs
SET='{"type":"store/set-field","payload":{"component":"c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a","field":"fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f","value":"VALUE"}}'
TARGET='node -e "const s=JSON.parse(require(\"fs\").readFileSync(process.argv[1],\"utf8\"));console.log(s.entities[1].components[0].fields[\"fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f\"] ?? \"no value\")"'
```

1. On `main`, terminal 1: `node nodejs/wishem/command/dist/cli.js start "$G/model" --product "$G/product"`. Result on `main`: `wishem: problem in definitions/generator.json: Field "target" of Component type "Generator" has the type "component", but the types are "string", "number", "boolean", "reference", "reference-list", "bytes", "asset"`, then `wishem: problem in state.json: Entity e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b has a component of the type "Generator" with the key fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f, which is not a field of the type`, then `wishem: the model is not correct, so the hub did not start`, exit code 1.
2. After the change, the same command. Result: `wishem: model <G>/model`, `wishem: product <G>/product`, `wishem: 2 component types, 2 entities`, `wishem: product: 4 component types, 1 entity, 1 asset`, `wishem: link at ws://127.0.0.1:4747/link`, and no `warning` line: the reference into the product is valid.
3. Terminal 2: `node $RAW --once --send "${SET/VALUE/c_00000000-0000-4000-8000-000000000000}" | grep '"result"'`. Result: `"ok":true`. `eval $TARGET "$G/model/state.json"` prints `c_00000000-0000-4000-8000-000000000000`. Note the `seq` of the result as `S`.
4. Undo: `node $REWIND --seq <S-1>`. Result: `"ok":true`. `eval $TARGET "$G/model/state.json"` prints `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`: the restored value differs from the value of step 3.
5. A value of the wrong form: `node $RAW --once --send "${SET/VALUE/e_99969ed3-f499-4dbb-bf6d-958db4542884}" | grep '"result"'`. Result: `"ok":false`, `"reason":"invalid"`, and the problem of "Examples" with the prefix `c_`.
6. Stop terminal 1 with Ctrl+C. Write the value `c_00000000-0000-4000-8000-000000000000` into the `Generator` component of `$G/model/state.json` with a `node -e` command that reads, changes, and writes the file. Start again with the command of step 2. Result: after the lines `wishem: model <G>/model` and `wishem: product <G>/product`, the line `wishem: warning in state.json: Entity e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b has the field "target" of "Generator", which refers to the component "c_00000000-0000-4000-8000-000000000000", and no component has that ID`, and then the count lines and the link line of step 2. Stop terminal 1 with Ctrl+C, and copy `nodejs/wishem/workbench-app/tests/fixtures/refs/model/state.json` to `$G/model/state.json` again.
7. Terminal 1: `node nodejs/wishem/workbench-app/scripts/start.ts --model "$G/model" --product "$G/product"`. Open `http://127.0.0.1:5173/`. Result: the product panel shows the select `Model` at `Product`, and the list item `Counter, Color, Caption`.
8. Select `Workbench` in the select `Model`. Result: the list shows `AppBar` and `Generator`, and the inspector shows `Select an entity to change it.`. Select `Generator`. Result: the row `target` shows the mono label `COMPONENT` and the select `Sprite · c_9d8c7b6a in asset a_5f0e1d2c`, with no reason line.
9. Open the select of `target`. Result: one group `Product` with one option, `Sprite · c_9d8c7b6a in asset a_5f0e1d2c`. No option of `Caption` (its `image` is a `string`), `Counter`, `Color`, `AppBar`, or `Generator`, and no group `Workbench`. Close the select with Escape.
10. Terminal 2: rename the field of the target in one step: `node -e "const fs=require('fs');const f=process.argv[1];const d=JSON.parse(fs.readFileSync(f,'utf8'));d.fields[0].label='picture';fs.writeFileSync(f+'.tmp',JSON.stringify(d));fs.renameSync(f+'.tmp',f)" "$G/product/definitions/sprite.json"`. Result: the row `target` keeps its value, the select shows `Sprite · c_9d8c7b6a in asset a_5f0e1d2c (not valid)` with a border in the danger color, and the line `The reference is not valid: Sprite · c_9d8c7b6a has no field "image" of the type "bytes" that accepts "image/*". Select a different component.` shows below it. `eval $TARGET "$G/model/state.json"` prints `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`.
11. The same command with `'image'` in place of `'picture'`. Result: the reason line goes away, and the select shows `Sprite · c_9d8c7b6a in asset a_5f0e1d2c`.
12. Remove the asset of the target: `node $RAW --once --send '{"type":"product/remove-asset","payload":{"asset":"a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f"}}' | grep '"result"'`. Result: `"ok":true` (no `asset` field names the asset). Note the `seq` as `R`. The row shows `c_9d8c7b6a (not valid)` and the line `The reference is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a. Select a different component.`. The value in `$G/model/state.json` does not change. Then `node $REWIND --seq <R-1>`. Result: the asset is in `$G/product/state.json` again, and the row shows no reason line. Note the `seq` of the result of this rewind as `Q`.
13. Press `Clear` in the row `target`. Result: the row shows `no value` and no reason line, and `eval $TARGET "$G/model/state.json"` prints `no value`.
14. Undo of the clear, a change of the workbench model in the panel: `node $REWIND --seq <Q>`. Result: `"ok":true`. The row `target` shows `Sprite · c_9d8c7b6a in asset a_5f0e1d2c` with no reason line, and `eval $TARGET "$G/model/state.json"` prints `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`: the restored value differs from `no value`. Stop terminal 1 with Ctrl+C.

The automated tests of the guide:

- `command/src/cli.refs.guide.test.ts` (new, Task 8) does steps 2 to 6 with real processes: the command `dist/cli.js start` with `--port 0` on a `mkdtemp` copy of the fixture, and a link client of the hub library. The time from the spawn to the line `link at` is about 0.1 second. Each wait for a line or a state has its own limit of 10 seconds (the function `until` of `cli.constructs.guide.test.ts`), at least 3 times the measured time. The three `submit` calls, the `connect`, and the two waits for an exit each have the own limit of 5 seconds (the function `within`, which names the wait in its error). The test has 5 `until` waits (50 seconds) and 6 such waits (30 seconds). After a failure, `afterEach` adds one wait of 5 seconds for each command that did not end, at most 2 (10 seconds). The timeout of the test is 110 seconds, more than the sum (90 seconds). Thus a failure ends before the limit of 140 seconds of `heavy.mjs`. The file stays in one piece because the measured time is less than 3 seconds. `afterEach` closes each link client, sends `SIGKILL` to each command that did not end, waits for its exit, and checks that no process of the command stays. The test starts no product construct. Step 6 writes `state.json` in one step (a temporary file and a rename) while no construct runs. The undo of step 4 restores a value that differs from the current value.
- `workbench-app/tests/refs.guide.spec.ts` (new, Task 8) does steps 7 to 14 in Playwright, in the project `refs` on the new server `scripts/e2e-server.ts --refs` (port 4192, folders `.e2e-refs-model/` and `.e2e-refs-product/`). The test writes each file in one step (a temporary file in `.e2e-refs-write/` and a rename), and waits for the result of the watch of the storage subsystem in the page: the reason line, or its end. The remove and the two rewinds go through a link client of the hub library, which the test closes in `afterEach`. The rewind of step 14 uses the `seq` of the `applied` event of the `store/clear-field` of step 13, minus 1, as `tests/product.spec.ts` does. Each `expect` has a limit of 8 seconds; a read of a changed folder takes less than 1 second (`tests/product.spec.ts` shows a hand edit in 0.5 second). The test has 13 waits (9 `settled`, 3 `within`, and the `restore` of `afterEach`), each with a limit of 8 seconds, and its timeout is 110 seconds, more than their sum (104 seconds). Thus a failure ends before the limit of 140 seconds of `heavy.mjs`. The file stays in one piece because the measured time is less than 2.5 seconds. Each test restores the fixture files in `afterEach` and waits for the row with no reason line. Run it as one project: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project refs`.
- `core` tests each rewind of an input that changes a reference with a history in which the restored value differs from the current value: `C1` against `C2`, and an asset that exists against one that is removed.
- `host-nodejs` tests a read of the workbench folder with the product model with the waits of `model-folder-storage.test.ts` (each one at least 3 times the expected time, and less than the test timeout), and writes each file in one step.
- No test of this change sends a signal or an event during a start: each test waits for the line `link at`, or for the page, before its first input. Thus no hold point is necessary.

## Risks / Trade-offs

- [`FieldDefinition.requires` has two forms, and a reader of an `asset` field can read a list] → `isFieldRequirementList` narrows it; the type check finds each reader (`validate-model.ts`, `agent`). The validation never gives a list for an `asset` field.
- [The check runs at each render of each `component` row] → A scope has two models of the size of a product; `componentTargets` is one pass over the components. #716 can add a memo.
- [The terminal prints no warning when the product breaks a workbench reference] → The panel shows it at once, and `query` gives it to the agent (D9).
- [A requirement name matches the exact label, so a label in a different case does not meet it] → This is the **Agreed** rule (D4). The warning and the reason line name the item, so a person sees the name to use.
- [Two stores with one component ID] → The own model wins; UUIDs make it rare.

## Migration Plan

1. No model folder of the repository changes.
2. Rollback: revert the merge commit. A model with a `component` field then fails on `main` with the problem of "Context".

## Blueprint changes

- `glossary.md`:
  - **Field**: eight field types, with `component` (the ID of a component, with an optional requirement).
  - **Component reference** (new): "A value of a field of the type `component`: the ID of a component of an entity or of an asset. A reference of the workbench can name a component of the product. A reference of the product names only the product."
  - **Requirement** (new): "The list `requires` of a `component` field: the fields that the target must have, each with a name and a type, and `accept` for a `bytes` field. A field of the target matches an item when its label is the name exactly and its type is the type." Add a note to the row "Invariant, constraint, requirement" of "Terms that are not used": "requirement" is used only for the `requires` of a `component` field.
  - **Reference that is not valid** (new): "A component reference whose target does not exist or does not meet the requirement. It keeps its value. The validation gives a warning, and the workbench shows the field in an error state."
- `concepts.md`:
  - "Relations between entities": a field of the type `component` is also a relation; it names a component.
  - A new section "Component references" (**Agreed** where #924 has it): the field type, the requirement, a reference that is not valid, the workbench to the product, and the rule of D4 and D5.
  - "References (**Open**)": the cases "a reference to a component of a different entity" and "in different subsystems" are settled for the stores `store` and `product` by the field type `component`. The rest stays **Open**.
- `glossary.md`, **Product panel** (Task 7): "The tool of the workbench page that lists the entities of the mounted product or of the workbench model, and changes and clears their field values. It is derived from the definitions of that model. The select `Model` gives the part that it reads, `product` or `store`. It sends `product/<operation>` or `store/<operation>`." The label **Proposed** stays.
- `architecture/README.md` and `render.mjs`: the entity diagram of the model folder (Task 2), and the product panel of the component diagram of the page (Task 7): the alt text, the table row "Product panel", the description, and the relationship label.
- No text with the label **Agreed** changes. The **Proposed** item of #924 that this change settles: the product panel edits a `component` field with a select, in the workbench and in the product (D10, D11). The other **Proposed** items of #924 belong to #926.

## Open Questions

None for the owner. No decision of this change changes an **Agreed** item. The questions 1 and 2 of #924 belong to #926 (D16).

## Follow-up

- The finisher adds a comment to #926: `checkComponentReference(scope, field, value)` gives the target with `store` and `props` (the map from the names of the requirement to the field IDs of the target), or the reason; `findComponent` finds a target; the check does not read the flag `enabled` (D6); the scope of the workbench construct is `[store, product]`, and of a product construct `[store]` (the part `store` of a product construct is the product).
- The finisher adds a comment to #900: the select `Model` and the component select of the panel (D10, D11).
- The finisher adds a comment to #896: the requirement `accept` of D5 uses `coversMediaType`, and the gate of #896 refuses a media type that the target does not accept.
