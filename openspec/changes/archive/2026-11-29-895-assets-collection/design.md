# Design

## Context

See `proposal.md` for the reason. The marker issue #894 gives the decisions of the owner (**Agreed**), the **Proposed** items, and four open questions. The issue #895 gives the scope of this change.

`main` has #841 and #842. The model has this form now (`core/src/model.ts`):

- `Model` is `{ definitions, entities }`. An entity is `{ id, enabled, components }`. A component is `{ id, type, enabled, fields }`. The ID of a component is unique in the model.
- `FieldType` is `string`, `number`, `boolean`, `reference`, or `reference-list`. `FieldDefinition` is `{ id, label, type }`.
- `validateModel` reads only `definitions` and `entities`. A real run of the validation of `main` on 2026-11-29 (`.superpowers/main-run/run.ts`, bundled with the `source` condition) gave these results with the sample product: model data with an `assets` key is correct, and the validated model has only the keys `definitions` and `entities`; a field of the type `bytes` gives the problem `Field "bytes" of Component type "Image" has the type "bytes", but the types are "string", "number", "boolean", "reference", "reference-list"`; an `a_` ID in `entities` gives `Entity a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f has the ID "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f", which is not "e_" and a UUID in lowercase`; `describeCounts` gives `2 component types, 1 entity`.
- The store makes each new part as `{ definitions: part.definitions, entities: … }` (`core/src/store.ts`). A key that is not one of the two is lost at the next input.
- The storage subsystem reads `state.json` as `{ entities }` (`host-nodejs/src/read-model-folder.ts`) and writes `{ entities }` (`model-folder-storage.ts`). `sameDefinitions` compares `{ ...a, entities: [] }`, so each other key of the model counts as a part of the definitions.
- `productChanges` (`construct-manager/src/product-changes.ts`) compares the definitions and the entities of two product models, and sends part inputs or one `replace-model`.
- The React renderer, the PixiJS renderer, the Godot renderer, and the update subsystem read only `entities`.
- `renderer-react/src/view-types.ts` maps a field type to a TypeScript type. A type that it does not know becomes its own name, so a `bytes` field would give the TypeScript type `bytes`.
- The product panel (`workbench-app/src/components/FieldRow.tsx`) gives each field type other than `boolean`, `reference`, and `reference-list` the text field, and a commit sends the text as a string.

The later changes of the milestone use this change: #896 (the bytes, the hidden store, the byte index, the asset files, and the file watch), #897 (serve the bytes by hash, `bytesUrl`), #898 (draw an image in React and PixiJS), #899 (draw an image in Godot), #900 (import a PNG, the assets section), and #901 (the tools of the agent). This change gives them the collection, the two field types, the inputs, and the rule of a use. It does none of their work.

## Goals / Non-Goals

**Goals:**

- Each **Agreed** item of #894 that belongs to the collection and the two field types is a requirement (the table "What the Agreed items give" below).
- Each consumer of the model keeps the assets: the store, the link, the record, the storage subsystem, and the construct manager.
- Each task leaves the branch green: the type check and the tests of each Wishem package pass after each task.

**Non-Goals:**

- The bytes, the byte index, the hidden store, the asset files, the file watch, and the check that a hash has bytes (#896).
- The serving of bytes and `bytesUrl` (#897). The draw of an image (#898, #899). The image and sprite component types of the sample product (#898).
- The import, the assets section, and the select of an `asset` field (#900). The agent tools and the guide topic `assets` (#901).
- The removal of old bytes (#902). A list type of assets, such as `asset-list`. Audio and fonts in a renderer.

## What the Agreed items give

| **Agreed** item of #894                                                                                     | Where                                                                                  |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| The model has a collection `assets` next to `entities`                                                      | `wishem/core/model` "A model is definitions and authored state", D1                    |
| An asset has an ID and an ordered list of components, in the form of an entity                              | "An asset has an ID and an ordered list of components", D1, D2                         |
| The definitions, the validation, the inputs, undo, provenance, and the tools are the same for both          | D3, D7, D8; provenance and the tools: #901 and #711                                    |
| An asset is not live: no event, no place in the model order, no draw                                        | "An asset is not live", the deltas of the update subsystem and the three renderers, D9 |
| "Entity" stays the term of a live thing                                                                     | Blueprint changes                                                                      |
| The shared form has no term; the glossary defines "entity" and "asset"; the code can have one internal type | D2, Blueprint changes                                                                  |
| The kinds of asset are not fixed                                                                            | D1: an asset holds each component type; no kind key                                    |
| The three layers (bytes, asset, use)                                                                        | D4, D5, D6; the glossary and the concepts                                              |
| A new version keeps the ID of the asset and gets new bytes                                                  | `set-field` on the `bytes` field of a component of an asset (`wishem/core/store`)      |
| The product does not refer to the workbench                                                                 | D1: an asset has no key for a wish or a recipe                                         |
| The field type `bytes`, its value `sha256-<hex>`, never the bytes                                           | "A value of a bytes field is a content hash", D4                                       |
| `accept` with wildcards                                                                                     | "A bytes field has a list of the media types that it accepts", D4                      |
| The field type `asset`, its value `a_<UUID>`, and the required component type                               | "A value of an asset field is the ID of an asset", "An asset field can require …", D5  |
| The model and the record hold only hashes                                                                   | D4: the validation accepts only a hash                                                 |
| The glossary separates an asset from content of the world that an asset prompt makes                        | Blueprint changes                                                                      |

The items of the byte index, the storage of bytes, the serving, the renderers, the import, the assets section, and the tools belong to #896 to #901.

## Approaches

1. **A separate collection with its own form.** An asset is a record of a kind (`image`, `palette`) with keys of its own. It is short to read. It breaks the **Agreed** form (an asset is made of components) and the **Agreed** rule that the kinds are not fixed. Rejected.
2. **Assets as entities with a flag.** An entity with `asset: true` is not live. Each consumer of the entities must then skip it, and each new consumer can forget it. It also gives an asset a place in the model order. Rejected.
3. **A second list of the same form (selected).** `assets` is a list next to `entities`, with the same form and one internal type. Each consumer that reads `entities` keeps its behavior and draws no asset with no change. The validation, the component inputs, and the component IDs are shared.

## Decisions

Each decision here is a decision of the lead agent, not of the owner. None is **Agreed**. Each one obeys the **Agreed** items of #894.

### D1. The form of an asset is the proposed form of #894, with the flag enabled

An asset is `{ "id": "a_<UUID>", "enabled": true, "components": [...] }`. The proposed JSON of #894 has no `enabled` on the asset. This change adds it, because the **Agreed** form is "the same form as an entity", and an entity has `enabled` (#841). One form gives one internal type, one validation, and one rule of `enabledComponents`. D2 gives the meaning of the flag.

`assets` is optional in model data and always in the validated model, as `enabled` is in #841 (D3 of #841). Thus each model folder, each test fixture, and each `replace-model` of `main` stays correct. The TypeScript type `Model` has `assets: Asset[]`, so the type check finds each place that makes a model with no assets. An asset has no `label`, no `kind`, and no key for a wish or a recipe: the **Agreed** form is an ID and components, and the kind of an asset comes from its components.

Rejected: `assets?: Asset[]` in the type. Each reader then needs `?? []`, and a reader that forgets it fails only at run time.

### D2. Question 2 of #894: the flag enabled of an asset limits a use

The flag `enabled` of an asset and of each of its components has the same default and the same form as for an entity. An asset is not live, so the flag has no meaning of "take part in the construct". It has one meaning: **a use reads only the enabled components of an enabled asset.** `core` gives `assetComponent(model, asset, componentType)`: the first component of that type that is enabled, of an asset that is enabled, or `undefined`. A renderer of #898 and #899 draws nothing for a use when it gives `undefined`. Thus a designer can turn an image off in each use with one flag, and an asset with two `Image` components can switch between them.

The validation does not read the flag. An `asset` field that requires `Image` is correct also when the `Image` component of the asset is disabled. Reason: a change of a flag is then always accepted, as for an entity, and the store does not refuse a flag because of a use in a different place.

This decision does not change an **Agreed** item: no renderer draws an asset, and the form stays the form of an entity. No question for the owner.

### D3. Question 1 of #894 (the name of an asset file) stays with #896

The readable name of an asset file is a decision of the storage subsystem, and #896 has it in its scope. This change does not need it: D1 gives an asset no label, and an asset file is not part of the model. #896 can take the name from a value of a component (for example a `string` field of an `Image` component), from the name of the imported file, or from the ID. When #896 wants a key on the asset itself, that changes the **Agreed** form, and #896 asks the owner.

### D4. The field type bytes

- The value is a string `sha256-` and 64 hexadecimal digits in lowercase (`/^sha256-[0-9a-f]{64}$/`). One form gives one key for each content, so two equal hashes are equal strings.
- The definition has `accept`, a list of one media type or more. Each item is `<type>/<subtype>`, `<type>/*`, or `*/*`, in lowercase, with the characters of RFC 6838 in each part. A list with no item is not correct: a field that accepts nothing has no use, and `*/*` says "each media type" clearly.
- `core` gives `isBytesHash(value)` and `acceptsMediaType(accept, mediaType)`. The validation does not compare a media type with `accept`, because the model has no byte index. #896 calls `acceptsMediaType` with the media type of its byte index, and #900 calls it before an import, so that each one uses the same rule.
- The validation does not check that bytes with the hash exist. The **Proposed** item "an input that refers to a hash that the store does not have is refused" belongs to #896, because only the storage subsystem knows the hidden store. The store of `core` stays a pure function of its inputs (`wishem/core/store`, "The same inputs give the same model").

### D5. The field type asset

- The value is the ID of an asset of the model, with the prefix `a_`.
- The definition can have `requires`, the ID of a component type of the model. The asset that a value names must then have a component of that type. The name `requires` says what the key does. Rejected: `componentType`, because a field definition is in a component type, and the name reads as the type of the field itself.
- An `asset` field can be in a component of an entity (a use) or of an asset (for example a sprite sheet that uses a palette). An asset can name itself. This follows the rule of a `reference` (`wishem/core/model`).
- An `asset` field gives no hold in the React renderer: a held thing is an entity, and an asset has no picture.

### D6. The keys accept and requires belong to one field type each

A `bytes` field must have `accept` and cannot have `requires`. An `asset` field can have `requires` and cannot have `accept`. A different field with one of the two keys is not correct. Reason: a key with no meaning is a typing error, and an agent that writes a definition gets the problem at once. The validated model holds `accept` and `requires` only on their fields.

### D7. One internal type for the form; the component inputs find a component in the two lists

`core/src/model.ts` has `ComponentOwner` (`{ id, enabled, components }`), and the names `Entity` and `Asset` for it. The glossary has no term for it (**Agreed**). The validation reads the two lists with one function for an owner. The paths of a problem of an asset start with `assets` and its index, and the text names `Asset <ID>`. The store finds a component by its ID in the entities and then in the assets, so `set-field`, `clear-field`, `add-reference`, `remove-reference`, and `set-component-enabled` need no new payload. Each new part keeps each owner that the input did not change as the same object, also the list of the other collection.

### D8. Three new inputs

- `add-asset` (`{ asset, index? }`), `remove-asset` (`{ asset }`), and `set-asset-enabled` (`{ asset, enabled }`) have the rules and the problem texts of `add-entity`, `remove-entity`, and `set-entity-enabled`. Rejected: one input `add-owner` with a kind. The record and the terminal are clearer with one input type for each thing, and the entity inputs stay as they are.
- The store refuses `remove-asset` when a field names the asset (the **Proposed** item of #894, settled). The rule comes from the validation, as for `remove-entity`: the model after the removal has a value that names no asset, and the problem names the entity or the asset of the use, the field, and the ID.
- `add-component`, `remove-component`, `remove-field`, and `remove-component-type` come from #874. They do not handle an asset in this change. The issue #906 (blocked by #874) holds that work. See "The task that needs #874".

### D9. An asset is not live: no code change in the consumers of entities

The update subsystem, the three renderers, and the hold of the React renderer read only `entities`, so they act on no asset now. This change adds a test of each, so that a later change that reads all components cannot draw an asset or run a behavior for it with no failing test. The model order stays the order of `entities`.

### D10. state.json holds assets only when the model has one

The storage subsystem writes `{ "entities": [...] }` when the store has no asset, and `{ "entities": [...], "assets": [...] }` when it has one or more. Reason: each `state.json` of the repository and of each person stays byte for byte the same, and a diff of a model folder shows assets only when they exist. The storage subsystem compares the entities and the assets together with the last read or write. `sameDefinitions` compares only `definitions`. A problem whose path starts with `assets` names `state.json`.

### D11. The count line names the assets when there is one

`describeCounts` gives `4 component types, 1 entity, 1 asset` when the model has an asset, and the line of `main` when it has none. Each line of `main` and each test of `main` that reads it stays the same.

### D12. productChanges sends the changes of the assets as part inputs

The rule of the entities (#630, #841) also applies to the assets. When the definitions, the order of the common assets, and their component IDs and types are equal, and no added owner holds the component ID of a removed owner, `productChanges` sends part inputs in this order:

1. `add-asset` of each added asset (a value that names a thing that is not yet in the store waits for a later `set-field`)
2. `add-entity` of each added entity (the same rule)
3. `set-field` and `clear-field` of the changed values of the entities and of the assets
4. the `set-field` inputs that waited
5. `set-entity-enabled`, `set-asset-enabled`, and `set-component-enabled`
6. `clear-field` of each value of a removed owner that names a different removed owner
7. `remove-entity` of each removed entity, then `remove-asset` of each removed asset

The assets come first in an addition and last in a removal, because an entity uses an asset, and an asset names an entity less often. A cycle between a new asset and a new entity goes through step 4. Else one `replace-model`. Reason: a `replace-model` in a product construct is correct, but #843 gives a component `changed` and `start` events by the inputs, and a part input keeps the live state clear.

### D13. The view types of the two field types

`view-types.ts` gives a `bytes` field and an `asset` field the member `string | undefined` in `Props`, and `string` in `Values`. The renderers give the value as it is: the hash, or the ID of the asset. #898 can change the prop of an `asset` field to a different form when it draws a sprite, and it changes this requirement then.

### D14. The product panel uses the text field for the two field types

A `bytes` field and an `asset` field get the text field of a `string` field, which `FieldRow` gives them on `main` with no code change. The store checks the value, and the row shows its problem with the state "not saved". #900 gives an `asset` field the select of the compatible assets. No component, token, or state of the catalog changes, so the style guide and its baselines do not change.

### D15. The link and the record need no change of code

The link and the record carry JSON. The tests of this change show that a `welcome`, an `applied` message, a replay, and a rewind carry the assets (`wishem/core/store`, "A link carries the assets of a store" and "The inputs of the assets are in the record").

## Interfaces

All in `@thrashplay/wishem-core` (`core`) unless named.

```ts
// core/src/model.ts
export type FieldType = 'string' | 'number' | 'boolean' | 'reference' | 'reference-list' | 'bytes' | 'asset'

/** The field types, in the order of the specification. */
export const FIELD_TYPES: readonly FieldType[] // [..., 'bytes', 'asset']

/** A `bytes` value is a content hash. An `asset` value is the ID of an asset. */
export type FieldValue = string | number | boolean | readonly Id[]

export interface FieldDefinition {
  id: Id
  label: string
  type: FieldType
  /** Only on a `bytes` field: one media type or more, such as `image/*`. */
  accept?: string[]
  /** Only on an `asset` field: the ID of a component type that the asset must have. */
  requires?: Id
}

/** The form of an entity and of an asset. It has no term in the glossary. */
export interface ComponentOwner {
  id: Id
  enabled: boolean
  /** In their order. */
  components: Component[]
}

/** A live thing. */
export type Entity = ComponentOwner

/** A thing that is not live. A field of the type `asset` names it. */
export type Asset = ComponentOwner

export interface Model {
  definitions: ComponentTypeDefinition[]
  entities: Entity[]
  assets: Asset[]
}
```

```ts
// core/src/media-types.ts
/** True for `sha256-` and 64 hexadecimal digits in lowercase. */
export const isBytesHash: (value: unknown) => value is string
/** True for `<type>/<subtype>`, `<type>/*`, or `*/*` in lowercase. */
export const isMediaTypePattern: (value: unknown) => value is string
/** True when one item of `accept` matches `mediaType`. */
export const acceptsMediaType: (accept: readonly string[], mediaType: string) => boolean

// core/src/enabled.ts
export const enabledComponents: (owner: ComponentOwner) => readonly Component[]
/** The first enabled component of the type of an enabled asset, or `undefined`. */
export const assetComponent: (model: Model, asset: Id, componentType: Id) => Component | undefined
```

```ts
// core/src/store.ts
/** The form of an entity or an asset in an input: `enabled` is optional, and the default is `true`. */
export interface NewComponentOwner {
  id: Id
  enabled?: boolean
  components: (Omit<Component, 'enabled'> & { enabled?: boolean })[]
}
export type NewEntity = NewComponentOwner
export type NewAsset = NewComponentOwner

export interface AddAssetPayload {
  asset: NewAsset
  /** An integer from 0 to the number of assets. Default: the end. */
  index?: number
}
export interface RemoveAssetPayload {
  asset: Id
}
export interface SetAssetEnabledPayload {
  asset: Id
  enabled: boolean
}

export interface StoreInputs {
  // ... the inputs of main
  addAsset(asset: NewAsset, index?: number): Input
  removeAsset(asset: Id): Input
  setAssetEnabled(payload: SetAssetEnabledPayload): Input
}
```

The input types: `<store>/add-asset`, `<store>/remove-asset`, `<store>/set-asset-enabled`.

```ts
// host-nodejs/src/read-model-folder.ts: the data of a read holds the assets of state.json.
export interface ModelFolderResult {
  /** `{ definitions, entities, assets }`. `assets` is absent when state.json has no key `assets`. */
  data?: unknown
  problems: Problem[]
  definitionFiles: string[]
}
```

`productChanges(before, after, storeId?)` of `construct-manager` and `describeCounts(snapshot)` of `host-nodejs` keep their signatures.

## Data Model

The model folder is the store of persisted data. `state.json` gets the new list `assets` (D10). New: `Asset`, and the relationships "Holds" from `Asset` to `Component` and "Uses" from `FieldValue` to `Asset`. Modified: `Component` belongs to one entity or one asset, and `FieldDefinition` has `accept` and `requires`.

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
  ComponentTypeDefinition |o--o{ FieldDefinition : "is required by"
  Asset {
    string id PK
    boolean enabled
  }
  Component {
    string id PK
    string entity FK "Entity.id, or no value"
    string asset FK "Asset.id, or no value"
    string type FK
    boolean enabled
  }
  FieldDefinition {
    string id PK
    string type
    string_list accept "bytes only"
    string requires FK "asset only"
  }
```

Each component has exactly one owner: one entity or one asset. A `bytes` value is a content hash. It refers to no record of the model folder. #896 adds the hidden store of the bytes.

```mermaid
classDiagram
  class Model {
    definitions: ComponentTypeDefinition[]
    entities: Entity[]
    assets: Asset[]
  }
  class ComponentOwner {
    id: Id
    enabled: boolean
    components: Component[]
  }
  class Entity
  class Asset
  class Component {
    id: Id
    type: Id
    enabled: boolean
    fields: Record~Id, FieldValue~
  }
  class FieldDefinition {
    id: Id
    label: string
    type: FieldType
    accept?: string[]
    requires?: Id
  }
  ComponentOwner <|-- Entity : name of the form
  ComponentOwner <|-- Asset : name of the form
  Model o-- Entity
  Model o-- Asset
  ComponentOwner o-- Component
  Component ..> FieldDefinition : values by field ID
```

No lifecycle changes: an asset is added, changed, and removed by inputs, as an entity is.

## The path of a change of an asset

The flow of a new hash, from the product panel or a link client of the workbench to a running product construct. Only the inputs of this change are new.

```mermaid
sequenceDiagram
  participant C as Client of the workbench link
  participant H as Workbench hub
  participant S as Store product
  participant F as Storage product-files-writer
  participant M as Construct manager
  participant P as Product construct play
  C->>H: product/set-field (component of the asset, bytes, H2)
  H->>S: apply
  alt the value is not a content hash
    S-->>H: refused, problem names the asset and the field
    H-->>C: rejected, invalid
  else correct
    S-->>H: new part (the entities are the same objects)
    H-->>C: accepted, seq
    H->>F: applied (part product changed)
    F->>F: write state.json { entities, assets }
    H->>M: applied (part product changed)
    M->>M: productChanges(before, after)
    M->>P: store/set-field (source construct-manager)
    P-->>M: accepted
  end
```

A refused input of the construct manager follows the rule of `main`: the manager reports the message for that construct and sends the next change.

## Examples

A product folder with the component types `Image` (a `bytes` field) and `Picture` (an `asset` field that requires `Image`), one asset, and a `Picture` component on the sample entity:

```jsonc
// definitions/image.json
{ "id": "ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b", "label": "Image",
  "fields": [{ "id": "fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", "label": "bytes", "type": "bytes", "accept": ["image/*"] }] }
// definitions/picture.json
{ "id": "ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f", "label": "Picture",
  "fields": [{ "id": "fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a", "label": "image", "type": "asset",
               "requires": "ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b" }] }
// state.json (the sample entity gets one more component)
{
  "entities": [{ "id": "e_99969ed3-f499-4dbb-bf6d-958db4542884", "enabled": true, "components": [
    "... Counter and Color of the sample product ...",
    { "id": "c_4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b", "type": "ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f", "enabled": true,
      "fields": { "fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a": "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f" } }
  ] }],
  "assets": [{ "id": "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f", "enabled": true, "components": [
    { "id": "c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a", "type": "ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b", "enabled": true,
      "fields": { "fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d": "sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" } }
  ] }]
}
```

A terminal session after this change (the folder names are examples):

```
$ node nodejs/wishem/command/dist/cli.js start /tmp/895/model --product /tmp/895/product
wishem: model /tmp/895/model
wishem: product /tmp/895/product
wishem: 1 component type, 1 entity
wishem: product: 4 component types, 1 entity, 1 asset
wishem: link at ws://127.0.0.1:4747/link
```

An error case: a hand edit of `state.json` writes the hash in uppercase.

```
wishem: problem in /tmp/895/product/state.json: Asset a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f has the value "sha256-E3B0C442…" for the field "bytes" of "Image", which is not "sha256-" and 64 hexadecimal digits in lowercase
wishem: product: the last correct model stays
```

An input through the link, and its refusal:

```jsonc
// sent
{ "t": "submit", "request": 1, "subsystem": "raw-1234",
  "input": { "type": "product/remove-asset", "payload": { "asset": "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f" } } }
// received
{ "t": "result", "request": 1, "result": { "ok": false, "reason": "invalid", "problems": [
  { "message": "Entity e_99969ed3-f499-4dbb-bf6d-958db4542884 has the field \"image\" of \"Picture\", which refers to the asset \"a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f\", and no asset has that ID",
    "path": ["entities", 0, "components", 2, "fields", "fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a"] } ] } }
```

The exact texts of the problems of the validation. Each text is in a code block, so that Prettier does not change it.

- `assets` is not a list:

  ```text
  The model has an `assets` key that is not a list
  ```

- A hash of the wrong form:

  ```text
  <Owner> has the value <value> for the field "<label>" of "<type>", which is not "sha256-" and 64 hexadecimal digits in lowercase
  ```

- No `accept`, or an empty list:

  ```text
  Field "<label>" of Component type "<type>" has the type "bytes" and no `accept` list with one media type or more
  ```

- A media type of the wrong form:

  ```text
  Field "<label>" of Component type "<type>" has the media type <value> in `accept`, which is not "<type>/<subtype>", "<type>/*", or "*/*" in lowercase
  ```

- `accept` on a different type:

  ```text
  Field "<label>" of Component type "<type>" has `accept`, but only a field of the type "bytes" has it
  ```

- `requires` on a different type:

  ```text
  Field "<label>" of Component type "<type>" has `requires`, but only a field of the type "asset" has it
  ```

- `requires` with no such component type:

  ```text
  Field "<label>" of Component type "<type>" requires the component type <value>, which is not defined
  ```

- An asset value of the wrong form:

  ```text
  <Owner> has the field "<label>" of "<type>", which has the ID <value>, which is not "a_" and a UUID in lowercase
  ```

- An asset value that names no asset:

  ```text
  <Owner> has the field "<label>" of "<type>", which refers to the asset "<ID>", and no asset has that ID
  ```

- An asset with no required component:

  ```text
  <Owner> has the field "<label>" of "<type>", which refers to the asset "<ID>", which has no component of the type "<required label>"
  ```

`<Owner>` is `Entity <ID>` or `Asset <ID>`, in the form of the problems of `main`. The new store problems are in the delta of `wishem/core/store`.

## UI

This change adds no screen, no component, no token, and no state. A row of a `bytes` field or of an `asset` field uses the text field of a `string` field of the product panel (D14), in each state that the style guide shows for it now (empty, saving, not saved, disabled, light, dark), with the narrow width and the keys of `main`. The look and feel does not change, so no brainstorm with the owner is necessary. #900 designs the select of an `asset` field and the assets section with the owner.

## Failure Modes

| Failure                                                                 | Behavior                                                                                                                        | Recovery                                                   |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| A hand edit gives an asset a bad hash, or removes an asset that is used | The storage subsystem reads a model that is not correct, prints the problem with `state.json`, and keeps the last correct model | Correct the file                                           |
| An input removes an asset that a field names                            | The store refuses it with the problem of the use; the record does not hold it                                                   | Clear or change the use, then remove the asset             |
| A product construct refuses an asset input of the manager               | The manager reports the message for that construct and sends the next change, as on `main`                                      | A new start of the construct                               |
| A write of `state.json` fails                                           | The line of `main` that names `state.json`; the store keeps the assets                                                          | The next change of the entities or the assets writes again |
| A client of the workbench sends `add-asset` two times                   | The second input is refused: an asset has the ID                                                                                | None needed                                                |

`add-asset` is not idempotent: a second input with the same ID is refused, and no duplicate exists. `remove-asset` of a removed asset is refused. `set-asset-enabled` with the current value gives the same part.

## Package Impact

Each package is private. The version of each is `0.0.0`. A break before `1.0.0` is a `minor` bump.

| Package                                | Bump  | Why                                                                                                              |
| -------------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`              | minor | **Breaking** (type): `Model.assets`. The collection, the two field types, the helpers, and the asset inputs      |
| `@thrashplay/wishem-host-nodejs`       | minor | `state.json` holds the assets; the count line names them                                                         |
| `@thrashplay/wishem-construct-manager` | minor | The changes of the assets go to each product construct as part inputs                                            |
| `@thrashplay/wishem-renderer-react`    | minor | The view types of a `bytes` field and an `asset` field; `view-warnings.ts` makes a model with `assets`           |
| `@thrashplay/wishem-workbench-app`     | patch | The specimens of the style guide make a model with `assets`; the product panel edits the two field types as text |
| `@thrashplay/wishem-command`           | patch | `wishem start` reads and writes the assets of a model folder, and prints the count of the assets                 |
| `@thrashplay/wishem-product-build`     | patch | A product build reads a model folder with assets                                                                 |

The packages `update`, `renderer-pixi`, `renderer-godot`, `sample-product`, `clock`, `hub`, `docs-check`, `pixi-page`, `three-renderers`, `workbench`, and `workbench-archive` change only tests and fixtures, or nothing, and get no bump.

The changesets, one for each distinct change:

1. `core` minor: the model has the collection `assets`, whose items have the form of an entity (**breaking** for code that makes a `Model`).
2. `core` minor: the field type `bytes`, with the list `accept` of media types.
3. `core` minor: the field type `asset`, with the optional required component type `requires`.
4. `core` minor: `isBytesHash` tells whether a value is a content hash.
5. `core` minor: `isMediaTypePattern` tells whether a value is a media type of a list `accept`.
6. `core` minor: `acceptsMediaType` tells whether a list `accept` accepts a media type.
7. `core` minor: `assetComponent` gives the first enabled component of one type of an enabled asset.
8. `core` minor: the store inputs `add-asset`, `remove-asset`, and `set-asset-enabled`.
9. `core` minor: the component inputs apply to a component of an asset.
10. `host-nodejs` minor: `state.json` holds the assets of the model.
11. `host-nodejs` minor: the count line names the number of assets.
12. `construct-manager` minor: the construct manager sends each change of the assets of the product as part inputs.
13. `renderer-react` minor: the generated view types give a `bytes` field and an `asset` field as a string.
14. `renderer-react`, `workbench-app` patch: the models that the package makes hold `assets`.
15. `command`, `product-build` patch: the commands read and write the assets of a model folder.

The changesets 16, 17, and 18 moved to #906 with Task 9. The numbers 1 to 15 stay as they are.

## Changes of the same files

Four planned changes are not on `main`. Each one changes files or requirements of this change. The change that merges second merges `main` first and reconciles its plan with "What to reconcile". Each one makes models in new tests, which need `assets: []` after this change (D1).

| Change | Shared files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Shared requirements                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #843   | `core/src/index.ts`, `core/README.md`; `update/src/update.ts` and its tests; `scripts/src/script-types.ts` and `scripts/src/lookups.ts` (new in #843); `docs/glossary.md`, `docs/concepts.md`; `docs/architecture/render.mjs`; `command/README.md`, `command/src/cli.test.ts`, `command/src/cli.signal.test.ts`; `renderer-react/README.md`; `renderer-godot/tests/godot.ui.test.ts`; `construct-manager/src/construct-manager.test.ts`, `construct-manager/src/product-construct.test.ts`; `workbench-app` `ProductPanel.test.tsx`, `ProductPanelSpecimens.tsx`, `ProductTool.test.tsx`; `update/src/readme-example.test.ts`; `sample-product/src/count-behavior.test.ts` (#843 deletes it; this change only adds `assets: []` there, so the merge keeps the delete); the fixtures of `construct-manager` and `workbench-app` | `wishem/update/update-subsystem`: #843 Task 11 removes the native behaviors, so the ADDED requirement "A native behavior does not run for a component of an asset" becomes "No handler gets an event for a component of an asset". `wishem/core/model`: the scenario "A behavior for the type of a component of an asset" of "An asset is not live" uses a native behavior, and becomes "A handler for the type of a component of an asset"                                                 |
| #844   | `update/src/update.ts`, `update/src/events.ts`; the fixtures of `construct-manager`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `wishem/update/update-subsystem` (other requirements)                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| #845   | `host-nodejs/src/model-folder-storage.ts` (the option `onIdle`); `renderer-react/src/Renderer.test.tsx`; `update/src/update.ts`; `docs/architecture/render.mjs`, `docs/architecture/README.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `wishem/host-nodejs/model-folder` (ADDED "The storage subsystem can tell a test that it is idle"); `wishem/renderer-html/renderer` (other ADDED requirements); `wishem/update/update-subsystem`                                                                                                                                                                                                                                                                                             |
| #874   | `core/src/store.ts`, `store.test.ts`, `store.hub.test.ts`, `index.ts`, `README.md`; `host-nodejs/src/model-folder-storage.ts` and its tests; `docs/architecture/render.mjs`, `docs/architecture/README.md`; `agent` (new): the tools `query`, `addField`, `addComponent`, and the guide topic `model-contract`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `wishem/core/store`: this change does not touch "An input adds a component to an entity", "An input removes a component", "An input removes a field from a component type", and "An input removes a component type" of #874 (the work for an asset is in #906); `wishem/host-nodejs/model-folder`: #874 modifies "A change of the entities is written to state.json" and `sameDefinitions`, and the ADDED "A change of the assets is written to state.json" of this change uses those rules |

## The task that needs #874

Task 9 moved to the issue #906 (milestone `[WSH] Assets`, blocked by #874). Task 9 needs the full change #874 on `main`, not only its Task 1: #874 merges as one pull request, and its Tasks 4 to 6 need #843. #874 is not on `main`. Thus this change merges with Tasks 1 to 8, and the delta specs of this change hold only what this change builds.

#906 holds these four requirements, which this change does not hold:

- "An input adds a component to an asset"
- "An input removes a component of an asset"
- "An input removes a field also from the components of the assets"
- "An input removes no component type that a component of an asset has"

#906 also holds the changesets 16, 17, and 18 (`core` minor, one for each of `add-component` and `remove-component`, `remove-field`, and `remove-component-type`), the payload `AddComponentPayload` with `asset`, and the text of these inputs for an asset in the README of `core`.

## What to reconcile

The lead agent does each reconcile before the apply or before the merge. No task of this change does it. Each list gives the edits that this change needs when the other change merges first, and the edits that the other change needs when this change merges first.

### #843 (scripts in the product construct)

When #843 merges first, this change needs these edits:

- `scripts/src/script-types.ts`: `propType` maps `bytes` and `asset` to `string | undefined`. On the branch of #843, `propType` gives `${type} | undefined` for a type that it does not know, so a `bytes` field gives the TypeScript type `bytes`, which does not compile. Add a failing test in `scripts/src/script-types.test.ts` first, and add a `scripts` minor changeset ("the generated script types give a `bytes` field and an `asset` field as a string").
- The delta `wishem/update/update-subsystem`: the ADDED requirement "A native behavior does not run for a component of an asset" becomes "No handler gets an event for a component of an asset", with a test in the tests of `update/src/events.ts`: the rule of the events of #843 reads only `entities`.
- The delta `wishem/core/model`: the scenario "A behavior for the type of a component of an asset" of "An asset is not live" becomes "A handler for the type of a component of an asset", with the same result (no handler gets an event).
- `scripts/src/lookups.ts`: `createLookups` gives no asset. No edit. #896 or #901 adds one when it needs it.
- `docs/glossary.md` and `docs/concepts.md`: keep the entries of #843 (**Script**, the removal of **Native behavior**) and the entries of this change (**Asset**, **Entity**, **Field**). The concepts text of "An asset is not live" names a handler, not a native behavior.
- Task 1.3: the type check also names the models of the packages that #843 adds (`scripts`, and the new fixtures of `construct-manager` and `workbench-app`).

When this change merges first, #843 needs these edits:

- Each model literal in a new test or a new fixture of #843 gets `assets: []`.
- `scripts/src/script-types.ts` and its test: the map of `bytes` and `asset` of the first list, in the task of #843 that writes `scriptTypesLines`.
- The task of #843 that removes the native behaviors (Task 11) changes the deltas of the first list, and keeps a test of an asset with no event.

### #844 (the reload of a script)

When #844 merges first, this change needs these edits:

- Task 1.3: the type check also names the models of the new tests of #844.
- The test of an asset with no event (the delta `wishem/update/update-subsystem`) also runs after a reload of a script.

When this change merges first, #844 needs these edits:

- Each model literal in a new test of #844 gets `assets: []`.
- A test that a reload of a script gives no event for a component of an asset.

### #845 (scripts in the workbench)

When #845 merges first, this change needs these edits:

- Task 5.2: the storage subsystem calls `onIdle` also after a write of `state.json` with the assets. Add a test with `onIdle` for an asset input.
- Task 1.3: the type check also names the models of the new tests of #845.

When this change merges first, #845 needs these edits:

- Each model literal in a new test of #845 gets `assets: []`.
- The test of `onIdle` covers a write of `state.json` with the assets.
- A test that a workbench script gets no event for a component of an asset.

### #874 (the tool server of the agent)

When #874 merges first, this change needs these edits:

- Task 9 stays in #906 (see "The task that needs #874"). #906 starts when #874 is on `main`.
- `host-nodejs/src/model-folder-storage.ts`: the storage subsystem of #874 writes the definition files. The write of `state.json` holds the entities and then the assets (D10). The comparison of #874 for the definitions and the comparison of this change for the entities and the assets (Task 5) join in one rule. The hold of the scenario "A change of a definition and an asset" uses a read-only `definitions` folder, so it is true with #874.
- `agent/src/tools/schemas.ts`: the schema of a field of `addField` gets the types `bytes` and `asset`, the key `accept` (a list of strings) for `bytes`, and the key `requires` (a component type ID) for `asset`. Add a failing test of `addField` with a `bytes` field and `accept: ["image/*"]` first, and add an `agent` minor changeset.
- `agent/guide/model-contract.md`: the topic gives seven field types, `accept`, `requires`, and the collection `assets`. Its code examples pass the check of the examples of #874. Add the `agent` changeset of the topic.
- The tools `query` and `addComponent` get the assets in #901, not in this change.
- Task 1.3: the type check also names the models of the package `agent` and of the new tests of #874.

When this change merges first, #874 needs these edits:

- Each model literal in a new test of #874 gets `assets: []`.
- `model-folder-storage.ts`: #874 writes `state.json` with the entities and then the assets (D10), and `sameDefinitions` compares only `definitions`.
- The schema of `addField` and the topic `model-contract` of the first list, in the tasks of #874 that write them.
- The four requirements of Task 9 are in #906 (see "The task that needs #874"). #874 does not build them.

## Issues of the same files

No open issue of the type `Bug` has the label `app:wishem` (checked on 2026-11-29). These open issues touch the same files or behavior:

| Issue | What this change does                                                                                                              |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------- |
| #713  | Not done. The panel controls that add and remove a component stay in #713. `add-component` with an asset (#906) is ready for them. |
| #557  | Not done. The paths of the problems of an asset follow the form of the paths of an entity (D7); the rule of #557 stays open.       |
| #886  | Not done. Its items are in the files of Task 1 and Task 3 (`validate-model.ts`, `store.ts`); an implementer does not fix them.     |
| #608  | Not done. An `asset` field gives the ID of the asset (D13), in the way that #608 proposes for a reference.                         |
| #711  | Not done. The provenance of a change of an asset follows the provenance of an entity when #711 is done.                            |
| #840  | Not done. A control of the order of the assets belongs to #900 or later.                                                           |
| #902  | Not done. The removal of old bytes depends on #896.                                                                                |

## The test guide

The expected results are the results **after this change**, except the lines marked "on `main`", which come from the real run of the validation of `main` in "Context". Each step uses real processes and real files. Run each command from the root of the repository. Terminal 1 runs the command. Terminal 2 runs the other commands.

Setup:

```bash
pnpm install
pnpm build --filter "@thrashplay/wishem-*"
G=$(mktemp -d)
cp -r nodejs/wishem/workbench/model "$G/model"
cp -r nodejs/wishem/sample-product/model "$G/product"
RAW=nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs
```

1. Write the two component types, the asset, and the use of the example of "Examples" into `$G/product`: write `definitions/image.json` and `definitions/picture.json`, add the `Picture` component to the sample entity, and add the key `assets` to `state.json`, with a `node -e` command that reads, changes, and writes the JSON. On `main`, a start with these files fails with `Field "bytes" of Component type "Image" has the type "bytes", but the types are "string", "number", "boolean", "reference", "reference-list"`.
2. Terminal 1: `node nodejs/wishem/command/dist/cli.js start "$G/model" --product "$G/product"`. Result: `wishem: model <G>/model`, `wishem: product <G>/product`, `wishem: 1 component type, 1 entity`, `wishem: product: 4 component types, 1 entity, 1 asset`, `wishem: link at ws://127.0.0.1:4747/link`.
3. Terminal 2: `node $RAW --once | grep -o '"assets":\[{"id":"a_[^"]*"'`. Result: `"assets":[{"id":"a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f"` (one line for the part `product`).
4. Remove the asset that the entity uses: `node $RAW --once --send '{"type":"product/remove-asset","payload":{"asset":"a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f"}}' | grep '"result"'`. Result: `"ok":false`, `"reason":"invalid"`, and the problem `Entity e_99969ed3-f499-4dbb-bf6d-958db4542884 has the field "image" of "Picture", which refers to the asset "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f", and no asset has that ID`.
5. Add a second asset `a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a` with one `Image` component (`c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b`) and the hash `sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`, with `product/add-asset`, and in the same command set the field `image` of the `Picture` component to it with `product/set-field`. Result: two lines with `"ok":true`. Note the `seq` of the `set-field` result as `S`. `node -e "const s=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));console.log(s.assets.map(a=>a.id).join(' '), Object.values(s.entities[0].components[2].fields)[0])" "$G/product/state.json"` prints the two asset IDs and `a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a`.
6. Undo: `node nodejs/wishem/docs/milestones/a2-time/rewind-client.mjs --seq <S-1>`. Result: `"ok":true`, and the line `title now: "Wishem"`. The command of step 5 prints the two asset IDs and `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`: the use names the first asset again, and the restored value differs from the value of step 5.
7. Start the product construct: `node $RAW --once --send '{"type":"constructs/start","payload":{"construct":"play","running":false}}' | grep '"result"'`. Terminal 1 prints `wishem: construct play runs, link at ws://127.0.0.1:<port>/link`. Set `PLAY` to that address. Set a live count in `play`: send `constructs/send` with `store/set-field` of the count (`c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73`, `fld_ef085a2e-22ef-4409-bac4-9cd5648d0705`) with the value `25`.
8. Change the hash of the first asset in the workbench: `product/set-field` for `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`, `fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d`, `sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`. Then `node $RAW --url $PLAY --once | grep -o '"fld_ef085a2e-22ef-4409-bac4-9cd5648d0705":[0-9]*\|"fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d":"[^"]*"'`. Result: the count `25` and the two hashes of the two assets, both `sha256-ba78…` now (the second asset has this hash since step 5): `play` got a `store/set-field` and no `store/replace-model`, which would set the count back to `0`.
9. A hand edit: in `$G/product/state.json`, write the hash of the first asset of step 8 in uppercase: `sha256-BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD`. Result: terminal 1 shows these two lines:

   ```text
   wishem: problem in <G>/product/state.json: Asset a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f has the value "sha256-BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD" for the field "bytes" of "Image", which is not "sha256-" and 64 hexadecimal digits in lowercase
   wishem: product: the last correct model stays
   ```

   Write the hash in lowercase again. Result: terminal 1 shows `wishem: product: the model is correct: 4 component types, 1 entity, 2 assets`, with no problem line, and the part `product` holds `sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`.

10. Change the title of the base workbench, so that the storage subsystem writes `$G/model/state.json`: `node $RAW --once --send '{"type":"store/set-field","payload":{"component":"c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05","field":"fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62","value":"Assets"}}' | grep '"result"'`. Result: a `welcome` line that the filter also matches, and a `result` line with `"ok":true`. Then stop terminal 1 with Ctrl+C. Result: `wishem: construct play stopped`, exit code 0, and `$G/product/state.json` holds the key `entities` and then the key `assets`.
11. The base workbench: `node -e "const s=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));console.log(Object.keys(s).join(' '), s.entities[0].components[0].fields['fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'])" "$G/model/state.json"`. Result: `entities Assets`: the storage subsystem wrote the file with the new title, and a model folder with no asset gets no key `assets`.

The automated tests of the guide:

- `command/src/cli.assets.guide.test.ts` (new, Task 8) does steps 1 to 11 with real processes: the command with `--port 0`, a link client of the hub library, and the files of a `mkdtemp` folder. Steps 7 and 8 start `play` in a product construct process. Margin: each wait for a line or a state has its own limit of 15 seconds, the limit of the function `until` of `command/src/cli.constructs.guide.test.ts` on `main`, which waits for the start of a product construct process in the same way. The implementer measures the time of the start of `play` on `main` with `cli.constructs.guide.test.ts`, and gives it in the report: each limit is at least 3 times that time. The test timeout is 200 seconds, more than the sum of the 12 waits (180 seconds). `afterEach` does the cleanup of `cli.constructs.guide.test.ts`: it closes each link client, sends `SIGKILL` to each command that did not end and waits for its exit, sends `SIGKILL` to each process ID of a line `runs in the process <pid>` of its output (each product construct process), and checks that no process of the command stays. The undo of step 6 and the hash of step 8 restore or keep values that differ from the current value.
- `core` tests each rewind of an asset input with a history in which the restored value differs from the current value: a hash `H1` against `H2`, an asset that exists against one that is removed, and `enabled: true` against `false`.
- `host-nodejs` tests the write and the rewind of the assets in `state.json` with the waits of `model-folder-storage.test.ts` (each one at least 3 times the expected time, and less than the test timeout).
- No test of this change sends a signal or an event during a start: each test waits for the line of the link before its first input, and the stop at the end is after the start. Thus no hold point is necessary.

## Risks / Trade-offs

- [Task 1 changes the type `Model` in each package, and the four planned changes get type errors in their new fixtures] → The change is mechanical (`assets: []`), and "Changes of the same files" names it. A validated model always holds `assets`, so a test that compares a validated model with a literal needs the key too.
- [`sameDefinitions` of `main` counts each key that is not `entities` as a definition] → Task 5 changes it to compare only `definitions`, with a test of an asset input that writes `state.json`.
- [A store input of `main` loses the assets: it makes each new part with two keys] → Task 1 keeps `assets` in each new part, with a test for each input of `main` on a model with an asset.
- [The validation does not check the media type of a hash] → The model has no byte index. #896 checks it with `acceptsMediaType` before the input (D4).
- [A disabled `Image` component keeps a use correct and draws nothing] → This is the purpose of D2. The assets section of #900 can show it.
- [`add-component`, `remove-component`, `remove-field`, and `remove-component-type` with an asset wait for #874, and #874 waits for #843] → Task 9 moved to #906, which #874 blocks. This change merges with Tasks 1 to 8 ("The task that needs #874").

## Migration Plan

1. No model folder of the repository changes. A folder with no `assets` key is correct.
2. A person can add `assets` to `state.json` by hand. The README of `core` gives the form.
3. Rollback: revert the merge commit. A `state.json` that has `assets` then gives a model with no asset on `main` (the real run in "Context"), and the next write of the storage subsystem of `main` removes the key.

## Blueprint changes

- `glossary.md`:
  - **Asset** moves to "The model": "A thing in a model that is not live: it gets no event, it has no place in the model order, and no renderer draws it. An asset is the ordered list of its components, and it has the flag **enabled**. A field of the type `asset` names it, and a renderer draws that use. An asset can be imported or made by the agent. Examples: an image, a sprite sheet, a palette. A room layout is not an asset: it is content of the world, entities that an asset prompt makes."
  - **Entity**: "A live thing in a model …". The entry says that an entity and an asset are both made of components, and that the form has no term of its own.
  - **Field**: seven field types, with `bytes` (a content hash, with the media types `accept`) and `asset` (the ID of an asset, with an optional required component type).
  - **ID**: the prefix `a_` for an asset, and `c_` for a component (the entry of `main` does not name it).
  - **Asset prompt**: "A prompt with a one-time effect that produces an asset or content of the world, such as a room layout."
  - **Content hash** (new): "`sha256-` and 64 hexadecimal digits in lowercase. The value of a `bytes` field. It names bytes that do not change."
  - **Use** (new): "A component of an entity or of an asset with an `asset` field that names an asset. A setting of one use only, such as a flip, is a field of the use."
- `concepts.md`: "Entities and components" says that an entity is live and an asset is not; a new section "Assets" gives the three layers of #894 (the bytes, the asset, the use), the two field types, the rule of a use of D2, and the difference between an asset and content of the world, each with the label **Agreed** where #894 has it. The list of relations names an `asset` field.
- `architecture/README.md` and `render.mjs`: the entity diagram of the model folder (Task 5).
- No text with the label **Agreed** changes. The **Proposed** items of #894 that this change settles: the JSON form of an asset (D1, with `enabled`), and the refusal of the removal of an asset that a field names (D8). The **Proposed** items of the byte index, the hidden store, the sample product, and the assets section stay with #896, #898, and #900.

## Open Questions

None for the owner. No decision of this change changes an **Agreed** item. Question 3 (the form of an image of the agent) stays with #901, and question 4 (the cache of a renderer) with #898.

## Follow-up

- The finisher adds a comment to #896: the core gives `isBytesHash` and `acceptsMediaType`; the store does not check that a hash has bytes (D4); question 1 is open (D3). The refusal of an input that refers to a hash that the hidden store does not have needs an extension point of the store or of the hub, such as an option of `createStore` or a gate before the store, because the store of `core` is a pure function of its inputs. #896 plans that extension point.
- The finisher adds a comment to #898 and #899: `assetComponent` is the rule of a use (D2); a view gets the ID of the asset now (D13).
- The finisher adds a comment to #900: the product panel edits an `asset` field as text until the select (D14).
- The finisher adds a comment to #901 and #874: the tools of #874 need the two field types, `accept`, `requires`, and the assets (see "What to reconcile").
- #906 holds Task 9 (see "The task that needs #874").
