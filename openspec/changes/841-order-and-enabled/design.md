# Design

## Context

See `proposal.md` for the reason. The marker issue #839 gives the decisions of the owner (**Agreed**) and the proposed form of the model (**Proposed**). The issue #841 gives the scope of this change.

The model now has this form. `Entity.components` is a record from the ID of a component type to the fields of that component (`core/src/model.ts`). An entity has at most one component of each type, a component has no ID, and nothing has a flag `enabled`. The field inputs of the store (`set-field`, `clear-field`, `add-reference`, `remove-reference`) address a component by the ID of its entity and the ID of its component type. When the entity has no component of that type, `set-field` adds one.

The consumers of `components`:

| Package             | Code                                                                       | Use now                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `core`              | `model.ts`, `validate-model.ts`, `store.ts`                                | The form, the rules, and the inputs                                                                                                      |
| `update`            | `update.ts`                                                                | For each behavior, each entity that has the component type of the behavior                                                               |
| `construct-manager` | `product-changes.ts`                                                       | Compares the keys of `components` of the common entities                                                                                 |
| `renderer-react`    | `Renderer.tsx`, `hold.ts`, `view-tools.ts`                                 | For each entity, each definition that has a component and a view; the props from the prop map of the view; `setField` by entity and type |
| `renderer-pixi`     | `renderer.ts`, `types.ts`                                                  | The same loop; `propsOf` reads the component with the prop map; the key of a display object is `<entity>:<component type>`               |
| `renderer-godot`    | `godot/wishem/renderer.gd`                                                 | The same loop in GDScript; `Views.props` reads the component with the prop map; the key of a node is `<entity>:<component type>`         |
| `workbench-app`     | `ProductPanel.tsx`, `EntityInspector.tsx`, `entity-name.ts`, `ProductTool` | Groups and names in the order of the definitions; the inputs by entity and type                                                          |
| Model data          | 3 `state.json` files, the inline models of the tests, the milestone guides | The record form                                                                                                                          |

#842 is on `main`. The sidecar of a view holds a prop map (`props`), from the name of each prop to the ID of a field. Each renderer gives a view one prop for each name of that map, and `setField` gets the field from that map. The table of views of each renderer has one entry for each component type, with its view and its prop map. Decision 11 of #842 leaves to this change the way a renderer finds the components of an entity (D19).

The milestone has three later changes. #843 adds scripts, the events, and the order of the handlers, and removes the native behaviors. #844 reloads a script. #845 adds scripts to the workbench construct. This change gives them the form of the model, the IDs of the components, the flag `enabled`, and the rule of an enabled component. It does not do their work.

## Goals / Non-Goals

**Goals:**

- The model form of #839, with the **Agreed** rules: the order, more than one component of one type, `enabled` with the default `true`, an input that addresses a component by its ID, and a change of `enabled` that is an input.
- Each consumer of the list uses one rule for an enabled component.
- Each task leaves the branch green: the type check and the tests of each Wishem package pass after each task.

**Non-Goals:**

- Scripts, events, the order of handlers, `NativeBehavior` removal (#843).
- A control that changes the order (#840), and inputs or controls that add or remove a component (#713).
- A hierarchy of entities. The code does not prevent one: the model order is the order of the list, and each consumer reads the order from the list.
- A change of the prop map of a sidecar, of the generator, or of the warnings of a view (#842). This change keeps the prop map as it is on `main`.

## Approaches

This change is a migration of a form that most of the 18 Wishem packages read. Three ways were considered.

1. **One change of all at once.** One task changes the form and each consumer. It is the shortest path. Its diff is too large for one implementer and one review, and a reviewer cannot reject one renderer and approve the others.
2. **A mechanical migration first, then the behavior of each consumer (selected).** Task 1 changes the form, the store, and the data, and changes each consumer only as much as the new types force, with no change of behavior: a consumer that read `entity.components[type]` reads the first component of that type. Each later task gives one consumer its new behavior: the order of the components, one view for each component, and the flag `enabled`. Each task leaves each package green, and each renderer and the product panel has its own task and its own review.
3. **Two forms for a period.** The validation accepts the record form and the list form, and converts the record form. Each consumer then migrates at its own speed. This keeps two forms in the files: the storage subsystem writes the new form, so a hand-edited file and a written file differ. The conversion must also invent the ID of each component, which a replay must give again in the same way. Rejected.

## Decisions

Each decision here is a decision of the lead agent, not of the owner. None is **Agreed**.

### D1. The form of the model is the proposed form of #839

```jsonc
{
  "id": "e_…",
  "enabled": true,
  "components": [{ "id": "c_…", "type": "ct_…", "enabled": true, "fields": { "fld_…": "#1d4ed8" } }],
}
```

The change uses the **Proposed** form of #839 with no change. Its keys are `id`, `type`, `enabled`, and `fields`.

- Alternative: a record from the ID of a component to the component. Rejected: a record of JSON has no order that a reader can trust, and the order is **Agreed**.
- Alternative: keep the record by component type and add a list of the order. Rejected: it cannot hold two components of one type, which is **Agreed**.
- Alternative: the key `componentType` in place of `type`, as in a sidecar. Rejected: `type` is the proposed key and is shorter in each component of each file. The sidecar keeps `componentType`, because a sidecar is not a part of the model.

### D2. The ID of a component is unique in the model

The ID of a component has the prefix `c_` and a UUID in lowercase, as each other ID. It is unique in the model, not only in its entity. An input then needs only the ID of the component.

- Alternative: unique in its entity, and an input holds the entity and the component. Rejected: the context of a script (#843) has `component(id)`, and a link to a component from a different entity is a case of "References" in `concepts.md`. A UUID is unique in any case.

### D3. `enabled` is optional in the data and always in the validated model

A file and an input can omit `enabled`. The validation gives a model in which each entity and each component holds `enabled` as a boolean. The migrated model files hold `"enabled": true` explicitly, so that the first write of the storage subsystem does not add lines that a person did not change.

- Alternative: `enabled` is required in each file. Rejected: a person who writes an entity by hand must then write the default.
- Alternative: the validated model omits `enabled` when it is `true`. Rejected: each consumer then needs `enabled !== false`, and `isEqual` gives a difference between `{}` and `{ enabled: true }`.

### D4. A field input holds the ID of the component and no entity

| Input              | Payload                           |
| ------------------ | --------------------------------- |
| `set-field`        | `{ component, field, value }`     |
| `clear-field`      | `{ component, field }`            |
| `add-reference`    | `{ component, field, reference }` |
| `remove-reference` | `{ component, field, reference }` |

The store refuses a payload with no string `component`. A payload of the earlier form (`entity` and `componentType`) is refused with a problem at `payload`, `component`. A record that holds such inputs (a record of a construct that ran before this change) does not replay. A record lives in memory only, so no stored record is lost.

- Alternative: keep `entity` in the payload as a check. Rejected: it adds a second key that can disagree with the component, and one more refusal case.

### D5. Two inputs for the flag

`set-entity-enabled { entity, enabled }` and `set-component-enabled { component, enabled }`. The same value gives the same part object, as `set-field` does.

- Alternative: one input `set-enabled { id, enabled }`, where the prefix of the ID selects the kind. Rejected: one key then holds two kinds of ID, and the problems of a payload are less clear.
- Alternative: `enabled` as a field of a built-in component type. Rejected: the flag is a part of the contract of an entity and a component (**Agreed**), not a declared field, and a field cannot be on an entity.

### D6. `set-field` does not add a component

With an ID, a component exists or does not exist, so `set-field` has nothing to add. No code of the repository uses the addition: the product panel and the views only change components that exist. #713 adds the inputs that add and remove a component.

- Alternative: `set-field` with a `type` adds a new component. Rejected: it gives one input two jobs, and the new component needs an ID that the caller must make.

### D7. One rule for an enabled component, in `core`

`enabledComponents(entity)` gives the components with `enabled: true` of an entity with `enabled: true`, in their order, and an empty list for an entity with `enabled: false`. The update subsystem and the TypeScript renderers use it. The Godot renderer has the same rule in GDScript (it cannot import TypeScript), with a test of its own.

- Alternative: each consumer writes the rule. Rejected: the rule changes when the hierarchy comes ("a disabled parent disables its children"), and then one function changes.

### D8. The migration puts the components in the order of the definitions

Each renderer now draws the components of an entity in the order of the definitions. The migration writes the components of each entity in that order, so that each picture stays the same. The sample entity has `Counter` first and `Color` second, and its name in the product panel stays `Counter, Color`.

| Thing                               | ID                                       |
| ----------------------------------- | ---------------------------------------- |
| `Counter` component of the sample   | `c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73` |
| `Color` component of the sample     | `c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94` |
| `AppBar` component of the workbench | `c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05` |

The implementer makes a new UUID for each other component (fixtures and tests). The sample product exports `COUNTER_COMPONENT` and `COLOR_COMPONENT`.

### D9. The native behaviors keep the order of the list of behaviors

The update subsystem runs the behaviors in the order of the list, as now. For each behavior, it runs the behavior for each enabled component of its type, in the model order and then in the order of the components. The **Agreed** order of #839 ("each entity in the model order, then each component of that entity") is the order of the handlers of scripts. #843 adds the handlers and removes the native behaviors, so it also changes the order. A change of the order of the native behaviors now would change two specified results of a tick (`7` and `8` of the update spec), and #843 removes those behaviors.

- Alternative: the order of #839 now. Rejected: it is work of #843, and it changes a behavior that #843 removes.

### D10. A renderer removes the object of a disabled component

The PixiJS renderer and the Godot renderer remove and destroy the object of a component that is not enabled, as for a component that is gone. When the component is enabled again, the renderer makes a new object. A view holds no state, so nothing is lost. The React renderer does not draw the picture.

- Alternative: hide the object (`visible = false`). Rejected: a hidden object stays in the order and in the hit test, and the renderer must then skip it in two places.

### D11. The holds of the React renderer do not depend on `enabled`

A reference from a component with a view holds the entity that it names, also when the holder or the held entity is disabled. A held entity with `enabled: false` is drawn nowhere. A held entity of a disabled holder is also drawn nowhere, because its holder draws no picture. Thus a disabled holder does not move its held entities to the top level. This agrees with the direction "a disabled parent disables its children" of #839.

- Alternative: only an enabled component holds. Rejected: a held entity would then jump to the top level when its holder is disabled.

### D12. The mark and the hit test give the component

| Renderer | The mark or the hit test                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------- |
| React    | `data-wishem-entity`, `data-wishem-component` (new), and `data-wishem-component-type` on the wrapper |
| PixiJS   | `entityAt` gives `{ entity, component, componentType }`                                              |
| Godot    | `entity_at` gives `{ "entity", "component", "componentType" }`                                       |

The key of a drawn object in PixiJS and Godot is `<component ID>:<component type>`. A component that keeps its ID and gets a new type gets a new object. A component that moves to another entity keeps its object, and `entityAt` and `entity_at` give the current entity. The key of a React element is the component ID, and a new type makes React mount a new view, so the React key needs no change.

### D13. The view tools address the component of the view

`createViewTools` gets `{ input, component, definition, props }`. `wishem.setField(name, value)` sends `store/set-field` with `{ component, field, value }`, where `field` is the field that the prop map `props` gives for `name` (#842). The rejections of a name that the map does not give stay as on `main`. The view code does not change: it states no ID. `ViewToolsTarget` loses `entity` and `componentType`, and keeps `props`. This is a breaking change of the API of `renderer-react`, a private package.

### D14. The construct manager compares the components by their IDs

`productChanges` keeps the live values when the common entities have the same order and each has the same list of component IDs, with the same types, in the same order. Then it sends the field inputs by component ID, and one `set-entity-enabled` or `set-component-enabled` for each changed flag. A new entity goes in `add-entity` with its flags. In each other case it sends `replace-model`, as now.

- Alternative: add `add-component` and `remove-component` inputs so that a new component keeps the live values. Rejected for this change: #713 adds these inputs; this change keeps the current rule (a change of the components of an entity replaces the model).

### D15. The product panel uses the checkbox of the catalog

The checkbox of W1 (#813) fits: it is a native checkbox with a label, the states on, off, and disabled, and no value of its own. The panel has a checkbox `Enabled` below the ID of the entity, and one below the legend of each component. A list item of a disabled entity has the neutral badge `Disabled`. The legend of a group has the short ID of the component, so that two groups of one type differ.

- Alternative: a new switch component (`role="switch"`). Rejected: the catalog has a checkbox that fits, and the style guide rule says to reuse a component.
- Alternative: a checkbox in each item of the entity list. Rejected: an item is a button, and a control in a button is not permitted in HTML and gives two actions to one click.
- Alternative: dim the rows of a disabled component. Rejected: the designer can still change its values, and the catalog dims only a control that is not active.

The look of a UI is the decision of the owner in the rule of `openspec/config.yaml`. In this autonomous run, the flow file gives the decision to the lead agent: the difference is easy to change later, so it does not pass "When to ask the owner".

### D16. The accessible names of the checkboxes

The entity checkbox has the name `Entity enabled`. The checkbox of a component has the name `<label of the component type> <short ID> enabled`, for example `Color c_8e2a5c71 enabled`. Each visible label is `Enabled`, and each name holds it, so the name agrees with the label (WCAG 2.5.3).

### D17. The paths of the problems of a component

A problem of the validation in a component has the path `['entities', <entity index>, 'components', <component index>, …]`, for example `[…, 'fields', '<field ID>']` or `[…, 'type']`. A problem of a payload starts with `payload`, as now. #557 asks for one rule for the two roots; this change does not decide it.

### D18. The test guide uses the server `--run` of the browser tests

The automated test of the guide is a Playwright test in `workbench-app` on the server `--run` (port 4186), which mounts a copy of the sample product with its code and its views. It writes its own `state.json` and restores the original after each test. Thus the change adds no port. Playwright runs one worker, so no other test uses the server at the same time.

- Alternative: a new server `--order` on a new port. Rejected: a fifth workbench process in CI for one test.

### D19. Each component of a type gets its props from the prop map of the view of its type

The table of views stays one entry for each component type, as #842 made it: the view and its prop map. For each enabled component, in the order of the components, a renderer reads the entry of the `type` of the component. It gives the view the props of the map, with the values in the `fields` of that component. Two components of one type use one view and one map, and each gets the values of its own fields. `setField` of the view of a component uses the same map (D13).

| Renderer | The props of one component                                                             |
| -------- | -------------------------------------------------------------------------------------- |
| React    | `Renderer.tsx` reads `entry.props` of the view and `component.fields`                  |
| PixiJS   | `propsOf(entry.props, definition, component.fields)` in `renderer.ts`                  |
| Godot    | `Views.props(_views[type]["props"], definition, component["fields"])` in `renderer.gd` |

`hold.ts` reads the fields of the map (`mappedProps`) in each component that has a view, not only in the first component of its type (D11). The warnings of a view (`viewWarnings`, `map_problems`) compare a sidecar with a definition, not with a component, so they do not change. A reference cycle that two components of one type make gives one warning for each distinct sidecar, field, holder, and entity: `holdWarnings` removes the equal lines.

A renderer draws each enabled component only (D7, D10). The requirement "The Godot renderer draws each enabled component" narrows "each component" of the requirement "A Godot view is attached by a sidecar" in the same way.

This is the rule of Decision 11 of #842: "a prop of a component reads the map of the view of its type, for each component of that type".

- Alternative: a prop map for each component. Rejected: a map belongs to the sidecar of a view, and #842 gives one sidecar for each component type.

## Interfaces

`@thrashplay/wishem-core` (`src/model.ts`, `src/store.ts`, `src/enabled.ts`):

```ts
/** An ID has a prefix for its kind (`ct_`, `fld_`, `e_`, or `c_`) and a UUID in lowercase. */
export type Id = string

export interface Component {
  id: Id
  /** The ID of the component type. */
  type: Id
  enabled: boolean
  /** Field ID to value. */
  fields: Record<Id, FieldValue>
}

export interface Entity {
  id: Id
  enabled: boolean
  /** In their order. */
  components: Component[]
}

/** The form of an entity in an input: `enabled` is optional, and the default is `true`. */
export interface NewEntity {
  id: Id
  enabled?: boolean
  components: (Omit<Component, 'enabled'> & { enabled?: boolean })[]
}

export interface AddEntityPayload {
  entity: NewEntity
  index?: number
}
export interface SetFieldPayload {
  component: Id
  field: Id
  value: FieldValue
}
export interface ClearFieldPayload {
  component: Id
  field: Id
}
export interface ReferencePayload {
  component: Id
  field: Id
  reference: Id
}
export interface SetEntityEnabledPayload {
  entity: Id
  enabled: boolean
}
export interface SetComponentEnabledPayload {
  component: Id
  enabled: boolean
}

export interface StoreInputs {
  replaceModel(model: Model): Input
  addEntity(entity: NewEntity, index?: number): Input
  removeEntity(entity: Id): Input
  setField(payload: SetFieldPayload): Input
  clearField(payload: ClearFieldPayload): Input
  addReference(payload: ReferencePayload): Input
  removeReference(payload: ReferencePayload): Input
  setEntityEnabled(payload: SetEntityEnabledPayload): Input
  setComponentEnabled(payload: SetComponentEnabledPayload): Input
}

/** The enabled components of an enabled entity, in their order. Empty for a disabled entity. */
export const enabledComponents: (entity: Entity) => readonly Component[]
```

The store applies the input types `<id>/set-entity-enabled` and `<id>/set-component-enabled` in addition to the current types.

`@thrashplay/wishem-sample-product`: `COUNTER_COMPONENT: Id` and `COLOR_COMPONENT: Id`.

`@thrashplay/wishem-renderer-react`:

```ts
export interface ViewToolsTarget {
  input: InputPort | undefined
  /** The ID of the component of the view. */
  component: Id
  definition: ComponentTypeDefinition
  /** The prop map of the sidecar of the view (#842). */
  props: PropMap
}
```

`@thrashplay/wishem-renderer-pixi`:

```ts
export interface DrawnComponent {
  entity: Id
  component: Id
  componentType: Id
}
```

`@thrashplay/wishem-renderer-godot` (GDScript): `entity_at(point)` gives `{ "entity": String, "component": String, "componentType": String }`.

`@thrashplay/wishem-workbench-app` (`ProductPanel.tsx`):

```ts
export type ProductChange =
  | { operation: 'set-field'; payload: SetFieldPayload }
  | { operation: 'add-reference' | 'remove-reference'; payload: ReferencePayload }
  | { operation: 'set-entity-enabled'; payload: SetEntityEnabledPayload }
  | { operation: 'set-component-enabled'; payload: SetComponentEnabledPayload }
```

`ProductTool` sends `product/set-entity-enabled` and `product/set-component-enabled`.

## Data Model

The entities of the model folder after the change. `Component` is new as a record with a key of its own. `FieldValue` now has the key of its component. `Entity` and `Component` get `enabled`.

```mermaid
erDiagram
  ComponentTypeDefinition ||--o{ FieldDefinition : has
  ComponentTypeDefinition ||--o{ Component : "is the type of"
  Entity ||--o{ Component : "holds, in order"
  Component ||--o{ FieldValue : holds
  FieldDefinition ||--o{ FieldValue : "is the field of"
  FieldValue }o--o{ Entity : "refers to"
  Entity {
    string id PK
    boolean enabled
  }
  Component {
    string id PK
    string entity FK
    string type FK
    boolean enabled
  }
  FieldValue {
    string component PK
    string field PK
  }
```

```mermaid
classDiagram
  class Model { definitions: ComponentTypeDefinition[]; entities: Entity[] }
  class Entity { id: Id; enabled: boolean; components: Component[] }
  class Component { id: Id; type: Id; enabled: boolean; fields: Record~Id, FieldValue~ }
  Model "1" o-- "*" Entity : in order
  Entity "1" o-- "*" Component : in order
```

The entity diagram of the architecture document (`render.mjs`, `entities-model-folder`) changes in Task 1: `Component` has the primary key `id` and the foreign keys `Entity.id` and `ComponentTypeDefinition.id`. `FieldValue` has the keys `Component.id` (primary and foreign) and `FieldDefinition.id` (primary and foreign). The text of the section says that the components of an entity are in order, that an entity can have more than one component of one type, and that an entity and a component have `enabled`. It removes "An entity has at most one component of each component type."

## The path of a change of a flag

```mermaid
sequenceDiagram
  participant Panel as Product panel (page)
  participant Hub as Workbench construct (hub)
  participant Storage as Storage subsystem of product
  participant CM as Construct manager
  participant Play as Product construct play
  participant Stage as Stage (page)
  Panel->>Hub: product/set-component-enabled {component, enabled: false}
  Hub-->>Panel: ok, seq
  Hub->>Storage: applied event
  Storage->>Storage: write state.json ("enabled": false)
  Hub->>CM: applied event
  CM->>CM: productChanges(before, after)
  CM->>Play: store/set-component-enabled (source construct-manager)
  Play-->>Stage: applied event over the link
  Stage->>Stage: no picture of that component
  Note over Hub,Panel: Rejection (the workbench does not run): the panel shows the flag of the part product and the alert
```

No container and no relationship of the C4 context or container level changes. The component diagram of the page changes only the label of the relationship of the product panel: "Reads part product and sends the field and enabled inputs [ports]", and its description and table row name the two new inputs.

## Examples

`state.json` of the sample product after the change:

```json
{
  "entities": [
    {
      "id": "e_99969ed3-f499-4dbb-bf6d-958db4542884",
      "enabled": true,
      "components": [
        {
          "id": "c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73",
          "type": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
          "enabled": true,
          "fields": { "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705": 0 }
        },
        {
          "id": "c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94",
          "type": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512",
          "enabled": true,
          "fields": { "fld_694d6cb2-97e8-444e-961e-aa76744837fb": "#1d4ed8" }
        }
      ]
    }
  ]
}
```

An input and its result:

```jsonc
// accepted
{ "type": "store/set-component-enabled", "payload": { "component": "c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94", "enabled": false } }
// → { "ok": true, "seq": 4 }

// refused: the earlier form of a field input
{ "type": "store/set-field", "payload": { "entity": "e_99969ed3-…", "componentType": "ct_d85ac719-…", "field": "fld_694d6cb2-…", "value": "#b91c1c" } }
// → { "ok": false, "reason": "invalid", "problems": [{ "message": "The payload has no string \"component\" key", "path": ["payload", "component"] }] }
```

A model folder of the earlier form, at the start of the workbench:

```text
$ pnpm --filter @thrashplay/wishem-workbench-app start --product ./old-product
wishem: model …/workbench/model
wishem: product …/old-product
…/old-product/state.json: entities.0.components: Entity e_99969ed3-f499-4dbb-bf6d-958db4542884 has no `components` list
wishem: the model is not correct, so the workbench did not start
```

The exact form of the problem line is the form that the workbench prints now for a problem of a model.

## UI

The inspector of the product panel, at a width of 768 pixels or more:

```text
┌ Entities ───────────── 1 ┐ Counter, Color, Color
│▌Counter, Color, Color    │ E_99969ED3-F499-4DBB-BF6D-958DB4542884
│ E_99969ED3               │ [x] Enabled
│                          │
│                          │ Counter  C_3B9F1D2E
│                          │ [x] Enabled
│                          │ count    NUMBER  [ 0        ]  (Clear)
│                          │
│                          │ Color  C_8E2A5C71
│                          │ [x] Enabled
│                          │ color    STRING  [ #1d4ed8  ]  (Clear)
│                          │
│                          │ Color  C_5E0C2F6A
│                          │ [ ] Enabled
│                          │ color    STRING  [ #b91c1c  ]  (Clear)
└──────────────────────────┘
```

A disabled entity in the list:

```text
│▌Counter, Color  [Disabled] │
│ E_99969ED3                 │
```

- Components: the catalog `Checkbox` (no change), the catalog `Badge` (variant `neutral`, no change), and the mono label of the ID. No new component and no new token.
- States of the checkbox `Enabled`: on, off, saving (disabled, `aria-busy="true"`), not saved (the alert line `The change is not saved. <reason>` in `danger-text`, the box shows the flag of the part `product`), and disabled (no input port). Each state in light and dark mode.
- New specimens of the style guide: "Entity list, disabled entity", "Inspector, two components of one type", "Inspector, disabled component", "Inspector, flag saving", and "Inspector, flag not saved". The screenshot baselines of the components section change in Task 7.
- Narrow viewport (390 pixels): the list is above the inspector, as now. The checkbox and its alert line wrap in the width of the inspector, and nothing needs a horizontal scroll.
- Keyboard: Tab goes to the entity checkbox after the list, then to each group in order: its checkbox, then its rows. Space changes a checkbox. After an accepted change, the focus stays on the checkbox. After a rejection, the focus stays on the checkbox and the alert is announced.

## Failure Modes

| Failure                                                              | Behavior                                                                                                      | Recovery                                                                |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| A model file of the earlier form                                     | The validation refuses it with a problem at `components`; the workbench or the construct does not start       | Migrate the file to the list form (the README of `core` gives the form) |
| A hand edit gives two components one ID                              | The storage subsystem reads a model that is not correct and keeps the last correct model, as for each problem | Correct the file                                                        |
| The link ends while a flag change waits                              | The outcome is `unknown`; the checkbox shows the flag of the part `product` and the alert                     | The designer tries again when the link is back                          |
| A product construct refuses a `set-component-enabled` of the manager | The construct manager reports the message for that construct and sends the next change, as for each refusal   | A new start of the construct                                            |

Each input of a flag is idempotent: the same value gives the same part object.

## Package Impact

Each package is private. The version of each is `0.0.0`. A break before `1.0.0` is a `minor` bump.

| Package                                | Bump  | Why                                                                                                                                               |
| -------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`              | minor | **Breaking**: the list of components, the IDs of components, `enabled`, the field inputs by component ID; new flag inputs and `enabledComponents` |
| `@thrashplay/wishem-sample-product`    | minor | The model in the new form, and the exports `COUNTER_COMPONENT` and `COLOR_COMPONENT`                                                              |
| `@thrashplay/wishem-workbench`         | patch | The model in the new form                                                                                                                         |
| `@thrashplay/wishem-update`            | minor | A native behavior runs for each enabled component of its type                                                                                     |
| `@thrashplay/wishem-construct-manager` | minor | The changes of the flags, and the comparison of components by ID                                                                                  |
| `@thrashplay/wishem-renderer-react`    | minor | **Breaking** `ViewToolsTarget`; the order of the components, one picture for each component, `enabled`, `data-wishem-component`                   |
| `@thrashplay/wishem-renderer-pixi`     | minor | The order, one display object for each component, `enabled`, `component` in `entityAt`                                                            |
| `@thrashplay/wishem-renderer-godot`    | minor | The order, one node for each component, `enabled`, `component` in `entity_at`                                                                     |
| `@thrashplay/wishem-workbench-app`     | minor | The product panel: the order, the short IDs, the checkboxes `Enabled`, and the badge `Disabled`                                                   |
| `@thrashplay/wishem-host-nodejs`       | patch | Reads and writes model folders of the new form                                                                                                    |
| `@thrashplay/wishem-command`           | patch | Starts and builds model folders of the new form                                                                                                   |
| `@thrashplay/wishem-product-build`     | patch | Builds model folders of the new form                                                                                                              |
| `@thrashplay/wishem-pixi-page`         | patch | Draws the sample construct of the new form                                                                                                        |
| `@thrashplay/wishem-three-renderers`   | patch | The sample construct of the new form                                                                                                              |
| `@thrashplay/wishem-workbench-archive` | patch | The workbench archive holds the packages and the workbench model of the new form                                                                  |

The packages `hub`, `clock`, and `docs-check` change only tests and fixtures, and get no bump.

The changesets, one for each distinct change:

1. `core` minor: the components of an entity are an ordered list, each with an ID and the flag `enabled`, and an entity has `enabled`.
2. `core` minor: the field inputs address a component by its ID, and `set-field` does not add a component.
3. `core` minor: the inputs `set-entity-enabled` and `set-component-enabled`.
4. `core` minor: `enabledComponents`.
5. `sample-product` minor: the exports `COUNTER_COMPONENT` and `COLOR_COMPONENT`.
6. `sample-product`, `workbench`, `host-nodejs`, `command`, `product-build`, `pixi-page`, `three-renderers`, `workbench-archive` patch: the model folders and the constructs use the new form of the model.
7. `update` minor: a native behavior runs for each enabled component of its type.
8. `construct-manager` minor: a change of a flag goes to each product construct as an input.
9. `renderer-react` minor: one picture for each enabled component, in the order of the components, with the mark of the component.
10. `renderer-react` minor: the view tools send the ID of the component.
11. `renderer-pixi` minor: one display object for each enabled component, in the order of the components, and the component in `entityAt`.
12. `renderer-godot` minor: one node for each enabled component, in the order of the components, and the component in `entity_at`.
13. `workbench-app` minor: the product panel shows the components in order and sets the flag `enabled`.

## Issues of the same files

No open issue of the type `Bug` has the label `app:wishem` (checked on 2026-11-28). These open issues touch the same files or behavior:

| Issue            | What this change does                                                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #713             | Not done. This change removes the addition of a component by `set-field` (D6); #713 adds the inputs that add a component. The finisher adds a comment to #713.      |
| #840             | Not done. The panel shows the order; #840 adds the control.                                                                                                         |
| #557             | Not done. The paths of the problems of a component get a new form (D17); the rule of #557 is still open.                                                            |
| #774             | Not done. A `clearField` tool of a view then sends the ID of the component (D13). The finisher adds a comment to #774.                                              |
| #608             | Not done. A view still gets the picture of a held entity; a disabled held entity draws nothing (D11).                                                               |
| #759, #831       | Not done. The Godot view `ClearColor` gets one node for each enabled component.                                                                                     |
| #822, #716, #710 | Not done. The panel changes stay inside the current components.                                                                                                     |
| #842             | Done (PR #861, on `main`). This plan is reconciled with it: D13, D19, and the files of Tasks 1, 4, 5, and 6.                                                        |
| #860             | Not done. It names lines of `Renderer.tsx` and `view-tools.ts` that Tasks 1 and 4 change, and `godot.ui.test.ts` (Task 1.7). An implementer does not fix its items. |

## The test guide

The expected results are the results after this change. Each step uses real processes and real files. Run each command from the root of the repository.

Setup:

```bash
pnpm install
pnpm build --filter "@thrashplay/wishem-*"
GUIDE=$(mktemp -d)
cp -r nodejs/wishem/sample-product/model/. "$GUIDE"
```

1. Read the form. Run `node -e "console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).entities[0].components.map(c=>[c.id,c.enabled])))" "$GUIDE/state.json"`. Result: `[["c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73",true],["c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94",true]]`.
2. Add a second `Color` component by hand, after the first one, with a different value:

   ```bash
   node -e "const f=process.argv[1],fs=require('fs'),m=JSON.parse(fs.readFileSync(f,'utf8'));m.entities[0].components.push({id:'c_5e0c2f6a-1d4b-4c8e-9a7f-3b2d1e0f9a8c',type:'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512',enabled:true,fields:{'fld_694d6cb2-97e8-444e-961e-aa76744837fb':'#b91c1c'}});fs.writeFileSync(f,JSON.stringify(m,null,2)+'\n')" "$GUIDE/state.json"
   ```

3. Start the workbench with the copy, the code, and the views of the sample product:

   ```bash
   pnpm --filter @thrashplay/wishem-workbench-app start --product "$GUIDE" --product-code @thrashplay/wishem-sample-product --product-views nodejs/wishem/sample-product/views/react
   ```

   Result: the lines `wishem: product <GUIDE>`, `wishem: product code @thrashplay/wishem-sample-product`, `wishem: product views …`, `wishem: product: 2 component types, 1 entity`, `wishem: link at ws://127.0.0.1:<port>/link`, and `wishem: workbench at http://127.0.0.1:5173/`.

4. Open `http://127.0.0.1:5173/` in a web browser. Result: the product panel lists one entity `Counter, Color, Color`. Select it. The inspector shows the checkbox `Enabled` (on), the group `Counter C_3B9F1D2E` with `count` `0`, the group `Color C_8E2A5C71` with `#1d4ed8`, and the group `Color C_5E0C2F6A` with `#b91c1c`, each with its checkbox `Enabled` on.
5. Run the product construct, then stop the time: press `Run`, then `Pause`. Note the count `N` that the stage shows. Result: the stage shows `Count N`, then a block `Color <color>`, then a block `Color <color>`, in this order: one picture for each component, in the order of the components. In the developer tools of the web browser, `[...document.querySelectorAll('[data-wishem-component]')].map((e) => e.dataset.wishemComponent).filter((id) => id !== 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05')` (all marks of the page, less the app bar of the workbench) gives the three IDs of the components in the order of `state.json`.
6. Clear the checkbox `Enabled` of the group `Color C_5E0C2F6A`. Result: the stage shows `Count N` and one color block only. `node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).entities[0].components.map(c=>c.enabled).join(' '))" "$GUIDE/state.json"` prints `true true false`.
7. Press `Step` one time. Note the color `X` of the color block. Set the checkbox `Enabled` of the group `Color C_5E0C2F6A` on again. Result: the stage shows `Count N+1`, the block `Color X`, and a third block whose color is the color of that component before step 6: the color behavior did not run for the disabled component. Press `Step` again. Result: the two color blocks show the same color.
8. Clear the checkbox `Enabled` of the entity. Result: the list item shows the badge `Disabled`, and the stage draws no picture of the entity. Press `Step` two times, and set the checkbox of the entity on again. Result: the stage shows `Count N+2`: the count behavior did not run for the disabled entity.
9. Change the flag of the entity by hand:

   ```bash
   node -e "const f=process.argv[1],fs=require('fs'),m=JSON.parse(fs.readFileSync(f,'utf8'));m.entities[0].enabled=false;fs.writeFileSync(f,JSON.stringify(m,null,2)+'\n')" "$GUIDE/state.json"
   ```

   Result: with no reload, the checkbox `Enabled` of the entity is off, the list item shows `Disabled`, and the stage draws no picture.

10. Stop and start. Press Ctrl+C in the terminal of step 3, and run the command of step 3 again. Open the page. Result: the entity is still disabled, the three components are enabled, and the panel shows the values of `state.json`.
11. Write a model of the earlier form while the workbench runs:

    ```bash
    node -e "const f=process.argv[1],fs=require('fs'),m=JSON.parse(fs.readFileSync(f,'utf8'));for(const e of m.entities){e.components=Object.fromEntries(e.components.map(c=>[c.type,c.fields]))}fs.writeFileSync(f,JSON.stringify(m,null,2)+'\n')" "$GUIDE/state.json"
    ```

    Result: the terminal shows a problem that names `state.json` and says that the entity has no `components` list, and the panel keeps the last correct model.

12. The renderers alone: run `pnpm --filter @thrashplay/wishem-renderer-pixi test` and `pnpm --filter @thrashplay/wishem-renderer-godot test:godot` (Docker). Result: each passes, and the output has the tests of two components of one type and of a disabled component.

The automated tests of the guide:

- `workbench-app/tests/order-enabled.guide.spec.ts` (Playwright, on the server `--run`) does steps 2, 4, 5, 6, 7, 8, and 9, and step 10 with a stop and a start of the product construct `play` in place of the workbench, and a rewind of the workbench: after it clears the checkbox of the second `Color` component, a link client sends `hub/rewind` to the sequence number before that input. The restored flag (`true`) differs from the current flag (`false`), and the test checks the checkbox, the stage, and `state.json`.
- `core` tests the rewind of each flag input with a history in which the restored flag differs from the current flag.
- No test of this change sends a signal or an event during a start, so no hold point is necessary.

## Risks / Trade-offs

- [Task 1 is large: it touches each package] → It changes the behavior of no consumer. Each consumer change in it is mechanical (the first component of a type, the ID of the component in an input), and the task list names each file. The later tasks are small.
- [A model folder outside the repository breaks] → Wishem has no user outside the repository. The problem line names `components`, and the README of `core` gives the new form.
- [The screenshot baselines of the style guide change] → Task 7 updates them in the Docker image of the tests, and the review compares the images.
- [Two places hold the rule of an enabled component: TypeScript and GDScript] → Each has a test of the same cases (a disabled entity, a disabled component, two of one type).
- [The order of the native behaviors differs from the order of #839 until #843] → D9 records it, and #843 changes it.

## Migration Plan

1. Task 1 migrates each model file and each inline model of the repository in one commit, with the code that reads them.
2. A person with a model folder of the earlier form changes each entity: `components` becomes a list, and each component gets an `id` (`c_` and a new UUID), `type` (the earlier key), `enabled: true`, and `fields` (the earlier value). The README of `core` gives the steps.
3. Rollback: revert the merge commit. No stored record or checkpoint holds the new form outside the model folders.

## Blueprint changes

- `glossary.md`: **Component** gets its ID, its order, and `enabled`; **Entity** gets its order and `enabled`. A new term **Enabled**: the flag of an entity and of a component; a component takes part in a construct only when it and its entity are enabled.
- `concepts.md`, "Entities and components": the order, more than one component of one type, `enabled`, and the rule of an enabled component, each with the label **Agreed** where #839 has it. "Native behaviors": a native behavior runs for each enabled component.
- `architecture/README.md` and `render.mjs`: the entity diagram (Task 1) and the component diagram of the page (Task 7). Steps 7 and 8 of "Dynamic diagram: a change to the model becomes a new picture" and the paragraph of `src/main.tsx` in "Component diagram: the page of the workbench" say that the `Renderer` draws each enabled component in its order, with the props of the prop map of the view of its type, in a wrapper that also has `data-wishem-component` (Task 4).
- No text with the label **Agreed** changes. The proposed model form of #839 is adopted with no change.

## Follow-up

- The finisher adds a comment to #713: `set-field` does not add a component; #713 adds `add-component` and `remove-component`, and `productChanges` can then keep the live values when a component is added.
- The finisher adds a comment to #774: a `clearField` tool sends the ID of the component.
- The finisher adds a comment to #843: the native behaviors run in the order of the list (D9); #843 changes the order to the order of #839.
