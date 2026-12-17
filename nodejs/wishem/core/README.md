# @thrashplay/wishem-core

The model, the validation, and the store of Wishem. The package checks that a model is correct, and it provides the store, a model subsystem of a hub.

The package uses no Node.js API. It runs in a web browser and in Node.js.

## The model

A model is data with three parts.

- `definitions`: a list of component types. Each component type has an `id`, a `label`, and a list of `fields`. Each field has an `id`, a `label`, and a `type`. The types are `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, `image-list`, `component`, and `component-list`. A value of a `reference` field is the ID of an entity of the model. A value of a `reference-list` field is a list of entity IDs of the model. The list holds no ID two times, and its order is part of the value. `[]` is a correct value and is different from an omitted field.

A value of a `bytes` field is a content hash: `sha256-` and 64 hexadecimal digits in lowercase. The model never holds the bytes. A `bytes` field must have `accept`, a list of one media type or more. Each item is `<type>/<subtype>`, `<type>/*`, or `*/*`, in lowercase. A value of an `asset` field is the ID of an asset of the model. A value of an `asset-list` field is a list of IDs of assets of the model. The list holds no ID two times, its order is part of the value, and `[]` is a correct value that differs from an omitted field. An `asset` field and an `asset-list` field can have `requires`, the ID of a component type: each asset must then have a component of that type. A value of an `image-list` field is a list of image items, and `FIELD_TYPES` has eleven members. An item is `{ image, candidate?, notes }` with no other key. The `image` is a content hash, and the validation does not check that bytes with the hash exist. The `candidate` is the ID of an asset of the model, and an item with a `candidate` is one use of that asset. The `notes` are an object. Each key is a text that is not empty, and each value is a string, a finite number, or a boolean. The order of the keys is not part of the value. An item can repeat, the order of the list is part of the value, and `[]` is a correct value that differs from an omitted field. The model holds a copy of each item with only its keys: a `candidate` with the value `undefined` gives no key, and a note named `__proto__` is an own key. An `image-list` field has no `accept` and no `requires`. A value of a `component` field is the ID of a component of an entity or of an asset of the model: `c_` and a UUID in lowercase. A `component` field can have `requires`, a list of items `{ name, type, accept? }`. Each `name` is a prop name and no `name` is in the list two times. Each `type` is a field type. Only an item of the type `bytes` has `accept`, one media type. An item of the type `image-list` matches only an `image-list` field, and an item of the type `bytes` does not match an `image-list` field. A `number` field can have `smooth`, `true` or `false`: with `true`, a renderer can draw the value between two ticks. The validated model holds `smooth: true` only for `true`. Only a `number` field has `smooth`. A change of `smooth` keeps the values. A value of a `component-list` field is a list of component IDs of the form of a `component` value. The list holds no ID two times, its order is part of the value, and `[]` is a correct value. The `requires` of a `component-list` field has the rules of the `requires` of a `component` field, and it applies to each item. Only a `bytes` field has `accept`, and only an `asset` field, an `asset-list` field, a `component` field, or a `component-list` field has `requires`. The `requires` of an `asset` field is the ID of a component type. The `requires` of a `component` field and of a `component-list` field is a list. `isFieldRequirementList(requires)` tells the two forms apart. The validation does not check that bytes with a hash exist. It does not read the flag `enabled` for `requires`.

A use is a component with an `asset` field that names an asset, with an `asset-list` field that names the asset in one item, or with an `image-list` field that names the asset as the `candidate` of one item. A use reads only the enabled components of an enabled asset: `assetComponent(model, asset, componentType)` gives the first enabled component of that type, or `undefined`.

- `entities`: a list of entities. Each entity has an `id`, the flag `enabled`, and a `components` list. An entity is live.
- `assets`: a list of assets. An asset has the form of an entity: an `id`, the flag `enabled`, and a `components` list. An asset is not live: it gets no event, it has no place in the model order, and no renderer draws it. Model data can omit `assets`. The file `state.json` of a model folder holds `assets` (see [`host-nodejs`](../host-nodejs/README.md)). The model that `validateModel` gives always holds `assets`, as `[]` when the data has none.

Each component in the `components` list has an `id`, a `type`, the flag `enabled`, and a `fields` record. The `type` is the ID of a component type. The `fields` record maps the ID of a field to a value. A component can omit a field.

The order of the entities, the order of the assets, and the order of the components of an entity or of an asset are part of the model. An entity can have more than one component of one component type. Each such component has its own ID and its own fields.

The flag `enabled` is `true` or `false`. A file or an input can omit it. The default is `true`. The model that `validateModel` gives always holds `enabled` for each entity, for each asset, and for each component. A component takes part in the construct only when the component and its entity both have `enabled: true`. `enabledComponents(owner)` gives the components that take part, in their order. It gives no component for a disabled entity or a disabled asset. The type `ComponentOwner` is the form of an entity and of an asset. The types `Entity` and `Asset` name it.

Each ID has a prefix for its kind, an underscore, and a UUID in lowercase. The prefix is `ct` for a component type, `fld` for a field, `e` for an entity, `a` for an asset, and `c` for a component. The ID of a component is unique in the model, not only in its entity or its asset. An asset can hold a `reference` or a `reference-list` field. The value names an entity of the model.

```json
{
  "definitions": [
    {
      "id": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
      "label": "AppBar",
      "fields": [{ "id": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62", "label": "title", "type": "string" }]
    }
  ],
  "entities": [
    {
      "id": "e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2",
      "enabled": true,
      "components": [
        {
          "id": "c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05",
          "type": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
          "enabled": true,
          "fields": { "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62": "Wishem" }
        }
      ]
    }
  ],
  "assets": [
    {
      "id": "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f",
      "enabled": true,
      "components": [
        {
          "id": "c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a",
          "type": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
          "enabled": true,
          "fields": { "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62": "ring" }
        }
      ]
    }
  ]
}
```

A reference that is not valid is a warning too. A `component` value is a reference that is not valid when no component of the model and of its targets has the ID, or when its target does not meet the `requires` of the field. The warning names the entity or the asset, the field, the ID, and for a requirement the first item that the target does not meet. Each item of a `component-list` value has the same rules and its own warning, which also gives the index of the item. The path of that warning ends with the index. The model stays correct and holds the value. The path of the warning is the path of the value. The warnings of the references come before the warnings of the labels.

Two component types with the same label cause a warning. The model stays correct. The path of the warning is `definitions`, the index of the later of the two component types, and `label`.

## Validation

`validateModel(data, { targets })` checks data against the rules of the model. The option `targets` is a list of other correct models. A `component` value finds its target in the model first, and then in each model of `targets`. With no `targets`, the validation uses only the model. It returns `{ ok: true, model, warnings }` or `{ ok: false, problems }`. Each problem has a `severity`, a `message`, and a `path`. The path of a problem in a component starts with `entities` (or `assets`), the index of the entity (or of the asset), `components`, and the index of the component. For example: `['entities', 0, 'components', 1, 'fields', 'fld_…']` or `['entities', 0, 'components', 1, 'type']`.

A problem can also have `line` and `column` (each from 1, `column` only with `line`). `validateModel` sets neither. The host sets them for a model file that is not valid JSON. `formatProblem` does not use them.

`ModelError` is the error that `createStore` throws when the first model is not correct. The error has the list `problems`.

## Component references

A scope is a list of `{ store, model }`, with the model of the field first. These functions read a scope:

- `findComponent(scope, id)` gives the first component with the ID: `{ store, ownerKind, owner, component, definition }`.
- `meetsRequirement(definition, requires)` gives `{ ok: true, props }`, where `props` maps each name of the requirement to the ID of a field of the definition, or `{ ok: false, unmet }` with the first item that the definition does not meet. An item matches the first field whose label is the name, and else the first field whose prop name is the name.
- `checkComponentReference(scope, field, value)` gives `{ ok: true, target, props }`, `{ ok: false, reason: 'no-target' }`, or `{ ok: false, reason: 'requirement', target, unmet }`. A field with no `requires` has the empty requirement.
- `componentTargets(scope, field)` gives each component that meets the requirement, in the order of the scope, then the entities, the assets, and the components.
- `describeRequirementItem(item)` gives the text of an item, for example `"image" of the type "bytes" that accepts "image/*"`.
- `coversMediaType(accept, pattern)` is true when one item of `accept` covers each media type of `pattern`.

None of these functions reads the flag `enabled`.

The store accepts an input after which a `component` value is a reference that is not valid. It refuses only a value that is not a component ID, a `component-list` value that is not a list of component IDs, and a `component-list` value with one ID two times. No removal depends on a component reference or on a `component-list` item, and a removal does not change the list.

## A cycle of component references

`validateModel` gives one warning for each group of components whose `component` fields refer to each other in a cycle. A component that refers to itself is a group. A reference to a component of a model of `targets` is not part of a cycle. A `component-list` value is not part of a cycle. The model stays correct.

The warning uses the first component of the group in the model order, and its first `component` field whose target is in the group. The path of the warning is the path of that field. The message ends with the shortest cycle from that target back to the component:

```
Entity e_… has the field "next" of "Stage", which refers to the component "c_B", and the component references make a cycle: c_A -> c_B -> c_A
```

`describeComponentCycle(ids)` makes the text of a cycle. It joins the IDs with `->`. For more than 6 IDs, it gives the first 5 IDs, then `... (<n> components) ->`, and the last ID. `<n>` is the number of distinct components. For example, a cycle of 20000 components gives `c1 -> c2 -> c3 -> c4 -> c5 -> ... (20000 components) -> c1`.

The validation looks up each target in one map of the component IDs. It finds the groups with an explicit stack and uses no recursion. The time grows in a linear way with the number of components and references.

## The store

The store is a model subsystem of a hub (`@thrashplay/wishem-hub`). Its part of the joined state is one model. `createStore(options)` makes the store. `createStore` throws a `ModelError` when the first model is not correct.

Options:

- `id`: the ID of the store. The default is `store`. Each input type starts with the ID and a slash.
- `model`: the first model. The default is a model with no definitions, no entities, and no assets.
- `byteIndex`: the ID of a byte index (see "The byte index"). The default is none. A store with no `byteIndex` does not check a hash.

With `byteIndex`, the store checks the new model after each input with `bytesProblems`. It refuses the input, and the part does not change, in these cases:

- A `bytes` value of an entity or of an asset names a hash that the byte index does not hold.
- A `bytes` value names bytes whose media type the `accept` list of its field does not accept.
- The `image` of an item of an `image-list` value names a hash that the byte index does not hold, and no item of the part before the input holds that `image`. An item image that the part already holds gives no refusal.
- The `image` of an item names bytes whose media type is not `image/<subtype>`.

The check covers each input type, also `replace-model` and a write of the update subsystem. When the joined state has no part with the ID `byteIndex`, the store refuses each input.

The code that makes the hub puts the byte index earlier than the store. The store then reads the new part of the byte index of the same input, through `context.read()`. The hub does not check this order. A rewind returns the store and the byte index to the same target.

```ts
const hub = createHub({
  subsystems: [createByteIndex({ id: 'bytes' }), createStore({ byteIndex: 'bytes', model })],
})
```

The store applies twenty-three inputs.

| Input type                       | Payload                                  | Effect                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `store/replace-model`            | `{ model }`                              | Replaces the model.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `store/add-entity`               | `{ entity, index? }`                     | Adds the entity at `index`, or at the end with no `index`. The IDs of the entity and its components must be new.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `store/remove-entity`            | `{ entity }`, the ID of the entity       | Removes the entity.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `store/set-field`                | `{ component, field, value }`            | Sets the value in the component with that ID. Adds no component. For an `image-list` field, it replaces the whole list. A list that is equal to the current list keeps the part.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `store/clear-field`              | `{ component, field }`                   | Removes the value. Keeps the component. Keeps the same part when the field has no value to remove.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `store/add-reference`            | `{ component, field, reference }`        | Adds the ID `reference` at the end of a `reference-list` or `asset-list` list. Sets a list of that one ID when the field has no value.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `store/remove-reference`         | `{ component, field, reference }`        | Removes the ID `reference` from the list. Keeps the order of the other items. Leaves `[]` after the last item.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `store/set-entity-enabled`       | `{ entity, enabled }`                    | Sets the flag `enabled` of the entity. The flags of its components do not change.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `store/set-component-enabled`    | `{ component, enabled }`                 | Sets the flag `enabled` of the component. Each other component is the same object as before.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `store/add-asset`                | `{ asset, index? }`                      | Adds the asset at `index`, or at the end with no `index`. The IDs of the asset and its components must be new.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `store/remove-asset`             | `{ asset, clear? }`                      | Removes the asset. The input is refused when an `asset` field, an item of an `asset-list` field, or the `candidate` of an item of an `image-list` field of an entity or of a different asset names the asset. With `clear: true`, the input removes the asset and clears each use of it in the same input: an `asset` value, an item of an `asset-list` value, and the `candidate` of an item of an `image-list` value, also in a disabled component. An item keeps its image and notes. The input is refused when `clear` is not a boolean.                                                                                                                                                                                                                                    |
| `store/set-asset-enabled`        | `{ asset, enabled }`                     | Sets the flag `enabled` of the asset. The flags of its components do not change.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `store/set-asset-name`           | `{ asset, name, ids? }`                  | Sets the name of the asset. The name has no spaces at its ends. A name that is not empty is written to the name field of the asset, or to its first `Name` field when the asset has no name field. When the asset has no `Name` field, the store adds a component of the type `Name` (the first type with the label `Name`, or a new type with one `string` field `Name`) at the end of the asset, with the IDs of `ids` (`componentType`, `field`, `component`). The input is refused when an ID that it needs is missing, when the type `Name` has no `string` field `Name`, and when a component type has the ID `ids.componentType`. An empty name clears the value of each `Name` field, and adds nothing. A name that the field already holds keeps the same part object. |
| `store/set-entity-name`          | `{ entity, name, ids? }`                 | Sets the name of the entity with each rule of `store/set-asset-name`, with the entity in the place of the asset. The input is refused with `No entity has the ID` when no entity has the ID.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `store/add-component-type`       | `{ componentType, index? }`              | Adds the definition at `index`, or at the end with no `index`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `store/remove-component-type`    | `{ componentType }`, the ID of the type  | Removes the definition. The input is refused, with one problem for each component of an entity and then of an asset, while a component has the type.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `store/add-field`                | `{ componentType, field, index? }`       | Adds the field to the type at `index`, or at the end with no `index`. No value of a component changes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `store/remove-field`             | `{ componentType, field }`               | Removes the field from the type, and its value from each component of an entity or of an asset that has the type.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `store/set-component-type-label` | `{ componentType, label }`               | Sets the label of the type. Keeps its ID, its fields, each entity, and each asset. An equal label keeps the part.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `store/set-field-label`          | `{ componentType, field, label }`        | Sets the label of the field. Keeps its ID, its other keys, its position, and each value. An equal label keeps the part. A `component` field that has a `requires` with the old label gets a warning of the validation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `store/add-component`            | `{ entity or asset, component, index? }` | Adds the component to the entity or the asset at `index`, or at the end with no `index`. The ID of the component must be new.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `store/remove-component`         | `{ component }`                          | Removes the component from its entity or its asset. The other components keep their order.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `store/replace-definitions`      | `{ definitions }`, the list of types     | Replaces the definitions. Keeps the entities, the assets, and their order. Removes each value whose field the list drops or holds with a different `type`, `accept`, or `requires`. Refused when the payload is not an object, when it has no `definitions` list, or when a component has a type that the list does not hold.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `store/write-fields`             | `{ writes }`                             | Applies a list of field writes in order. Each item is `{ type: 'set-field', payload }` or `{ type: 'clear-field', payload }`, with the payload of that input. A write reads the writes before it. The part is the same as with the writes as single inputs. Keeps the same part when no write changes a value. A refused write refuses the whole list, with the problems of that write. A problem path that starts with `payload` starts with `payload`, `writes`, the index of the write, and `payload`.                                                                                                                                                                                                                                                                       |

The store does not run the check of the whole model for a write to a `string`, `number`, or `boolean` field with a value of that type, or for a clear of such a field.

A field input and `set-component-enabled` address a component by its ID. The store finds the component in the entities, and then in the assets. A payload with the keys `entity` and `componentType` and no key `component` is refused with a problem at `payload`, `component`. In `add-entity`, an entity or a component with no `enabled` is added with `enabled: true`.

The key `reference` is the ID of an entity, or of an asset for an `asset-list` field. `add-reference` refuses an ID that no entity (asset) has. An input that changes nothing keeps the same part object. This applies to an `add-reference` of an ID that the list holds, to a `remove-reference` of an ID that the list does not hold, and to a flag input with the value that the flag has. Both inputs refuse a field that does not have the type `reference-list` or `asset-list`, also an `image-list` field.

`storeInputs(id)` gives the functions that make these inputs: `replaceModel`, `addEntity(entity, index?)`, `removeEntity`, `setField`, `clearField`, `addReference`, `removeReference`, `setEntityEnabled`, `setComponentEnabled`, `addAsset(asset, index?)`, `removeAsset(asset, options?)`, `setAssetEnabled`, `setAssetName`, `setEntityName`, `addComponentType`, `removeComponentType`, `addField`, `removeField`, `setComponentTypeLabel`, `setFieldLabel`, `addComponent`, `removeComponent`, `replaceDefinitions`, and `writeFields`. The last ten functions (`addComponentType` to `writeFields`) take one payload object.

The store applies an input only when the model after the input is correct. Otherwise, the store refuses the input with problems. Each problem has a `message` and a `path`. The part and the record of the hub do not change. An input that changes nothing keeps the same part object. Each part is frozen. An entity or an asset that an input does not change is the same object in the new part. In `add-asset`, an asset or a component with no `enabled` is added with `enabled: true`. The same applies to the component of `add-component`.

`add-component` takes the key `entity` or the key `asset`, not both. The store checks the keys in this order: both keys, then `asset`, then `entity`. A payload with both keys is refused with the problem `The payload has the keys "entity" and "asset", and only one of them is allowed` at `payload`. An `asset` that is not a string gives the problem `The payload has no string "asset" key` at `payload`, `asset`. An ID that no asset has gives the problem `No asset has the ID "<ID>"` at `payload`, `asset`. `remove-component` finds the component in the entities, and then in the assets. An ID that no component has gives the problem `No component has the ID "<ID>"`. `remove-component-type` gives one problem for each component that has the type: first the components of the entities, and then the components of the assets, in the order of the model. When an input makes the model not correct, the store refuses the input with the problems of `validateModel`.

```ts
const hub = createHub({ subsystems: [createStore({ model })] })
const form = hub.attach({ id: 'form', kind: 'input' })
hub.start()

const result = await form.submit(
  storeInputs().setField({
    component: 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05',
    field: 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62',
    value: 'Wishem workbench',
  }),
)
// { ok: true, seq: 1 }

const refused = await form.submit(storeInputs().removeEntity('e_00000000-0000-4000-8000-000000000000'))
// { ok: false, reason: 'invalid', problems: [{ message: 'No entity has the ID "e_00000000-0000-4000-8000-000000000000"', path: ['payload', 'entity'] }] }
```

## The name of an owner

A `Name` field is a field of the type `string` whose label is `Name`, with the case and the spaces at the ends of the label ignored. The name field of an entity or of an asset is its first `Name` field, in the order of the components and then of the fields, whose value is not empty after a trim of its ends. A disabled component counts. The name is the trimmed value of the name field.

- `isNameField(field)` tells whether a field definition is a `Name` field.
- `nameFields(owner, definitions)` gives each `Name` field of the owner as `{ component, field, value }`, in order, also with no value. `component` is the index of the component in the owner. A component whose type has no definition gives no field.
- `nameFieldOf(owner, definitions)` gives the place of the name field, or `undefined`.
- `nameOf(owner, definitions)` gives the name, or `undefined`.

### The text of each entity

- `typeLabels(owner, definitions)` gives the labels of the component types of the owner, in the order of the components, joined with `, `. A disabled component counts. A component whose type has no definition gives no label. It gives `undefined` for no label.
- `entityNames(model)` gives a `Map` from the ID of each entity to its text, in the order of the entities. An entity with a name gets the name, with no number. Each other entity gets its base text: `typeLabels`, else `No components`. Among the entities with no name and the same base text, the first gets the base text, and the n-th (n of 2 or more) gets the base text, a space, and n. A name can be the same as a text of another entity. The ID stays the identity.

## The load part and the held store

A load part tells whether a store holds the model of its files. `createModelLoad({ store, loader, loaded, id? })` makes a model subsystem. The default ID is `product-load` (`PRODUCT_LOAD_ID`). Its part is `{ loaded: boolean }`, and `loaded` sets the first part. It applies only `<store>/replace-model`: from the source `loader` (for example `product-loader`, `PRODUCT_LOADER_ID`) it gives `{ loaded: true }`. For each other source, and for a part that is already loaded, it keeps the same part object. The load part comes before the store in the order of the hub.

`holdStore(store, { load, loader })` wraps a store. While the part `load` is `{ loaded: false }`, the wrapped store refuses each input, except `<store>/replace-model` from `loader`. The refusal has the reason `invalid` and one problem with the text `HELD_STORE_MESSAGE`. While the part is `{ loaded: true }`, the wrapped store applies each input as the store does. The wrapped store reads the part with `context.read()`, so it sees the new value of the same input. A wrapper of the store, for example the writes store of the update subsystem, goes around the held store, so a write of a script goes through the hold.

`isModelLoaded(part)` gives `false` only for `{ loaded: false }`. It gives `true` for `{ loaded: true }` and for a value that is not a load part, for example no part.

The part is in the record. A rewind restores the part and the store together.

```ts
const hub = createHub({
  subsystems: [
    createModelLoad({ store: 'product', loader: PRODUCT_LOADER_ID, loaded: false }),
    holdStore(createStore({ id: 'product' }), { load: PRODUCT_LOAD_ID, loader: PRODUCT_LOADER_ID }),
  ],
})
```

## The byte index

The byte index is a model subsystem. Its part holds one entry for each content hash. It holds no address, no path, and no bytes. A script, a view, and the agent read it in the joined state.

An entry has the keys `mediaType` (`<type>/<subtype>` in lowercase with no parameters) and `size` (an integer of 0 or more). For bytes with a known picture size, it also has `width` and `height` (positive integers). An entry has no other key.

`createByteIndex({ id, entries? })` makes the subsystem. It throws a `ModelError` when a first entry is not correct. The one input is `<id>/add`, with `{ hash, mediaType, size, width?, height? }`. `byteIndexInputs(id).add(payload)` makes it.

- A new hash adds an entry. Each other entry stays the same object.
- The same hash with an equal entry gives the same part.
- The same hash with a different entry is refused, because the bytes of a hash do not change.
- An input that is not correct is refused with the reason `invalid`. Each problem has the path of its key in the payload.

`normalizeMediaType(text)` removes each parameter, removes the spaces at the two ends, and changes the text to lowercase. It gives `undefined` when the result is not `<type>/<subtype>`. Each writer of an entry normalizes the media type before the `add` input.

`bytesProblems(model, index, indexId, before?)` gives the problems of each `bytes` value and of each item image of the entities and the assets whose hash has no entry in `index`, or whose media type the field does not accept. An item image accepts only `image/*`. The path of an item problem ends with the index of the item and `image`. An item image that an item of `before`, the part before the input, holds gives no problem for a missing entry.

`modelHashes(model)` gives a `ModelHash` for each `bytes` value and for each item image, in the order of the owners (entities, then assets), the components, the fields, and the items. A `ModelHash` has `list`, `ownerIndex`, `ownerId`, `componentIndex`, `componentId`, `fieldId`, `fieldLabel`, `typeLabel`, and `hash`. An item image also has `item`, the index of the item.

```ts
const hub = createHub({
  subsystems: [
    createByteIndex({ id: 'bytes', entries: { [hash]: { mediaType: 'image/png', size: 75, width: 2, height: 2 } } }),
  ],
})
normalizeMediaType('Image/PNG; x=1') // 'image/png'
```

## The part of the asset files

The part of the asset files is a model subsystem. Its part is a frozen record from an asset ID to a list of the paths of its asset files. It holds no bytes. The part uses no Node.js API. A construct has the part `asset-files` (`ASSET_FILES_ID`) and the part `product-asset-files` (`PRODUCT_ASSET_FILES_ID`).

`createAssetFilesPart({ id, paths? })` makes the subsystem. It throws a `ModelError` when the first paths are not correct. The one input is `<id>/set`, with `{ paths }`. `assetFilesInputs(id).set(paths)` makes it, and `setAssetFilesType(id)` gives the type.

- The input replaces the whole part.
- An input with the same asset IDs and the same lists in the same order gives the same part object.
- A refused input does not change the part. The reason is `invalid`, and each problem has its path in the payload.

`assetFilesProblems(paths)` gives the problems of a value. A correct value is a plain object. Each key is a string that is not empty. Each value is a list of one path or more. Each path is `assets/<name>` (`isAssetFilePath`), with no folder and no `\` in `<name>`, and no `.` at the start of `<name>`. A list holds a path one time.

`isAssetFilePath(path)` gives `true` for a path `assets/<name>`, for example `assets/ring.png`. It gives `false` for a path with a `\`, for example `assets/a\b.png`.

`readAssetFilesPart(value)` gives `value` when it has no problem, else `{}`. Use it to read a part from the link.

```ts
const hub = createHub({ subsystems: [createAssetFilesPart({ id: ASSET_FILES_ID })] })
await form.submit(assetFilesInputs(ASSET_FILES_ID).set({ [asset]: ['assets/ring.png'] }))
readAssetFilesPart({ [asset]: ['../state.json'] }) // {}
```

## The code part

The code part is a model subsystem. Its part is a frozen flat map from the path of a code file to its text. A path is `scripts/<file>`, `views/<file>`, or `tests/<file>`, with no sub-folder. The part uses no Node.js API.

`createCode({ id, files? })` makes the subsystem. It throws a `ModelError` when a first file is not correct. The one input is `<id>/set-files`, with `{ files }`: a map from paths to a text, or to `null` for a removal. `codeInputs(id).setFiles(files)` makes it, and `setFilesType(id)` gives the type.

- The input applies all entries as one change. Each other file stays the same.
- An input that changes no file gives the same part object.
- A refused input changes no file. The reason is `invalid`, and each problem has the path of its file.
- The input refuses a payload with no file, a path that is not a code path, a value that is not a text or `null`, a text that is not well-formed Unicode or holds U+0000, a file of more than `CODE_LIMITS.fileBytes` (262144) bytes in UTF-8, and a result of more than `CODE_LIMITS.totalBytes` (4194304) bytes or `CODE_LIMITS.files` (1000) files.
- A rewind and a replay of the record give the part of the position.

`isCodeFileName(role, name)` is the one rule of the name of a code file. A name has at most 128 characters, starts with no dot and no white space, and holds no path separator, no control character, and none of `: * ? " < > |`. The extension is `.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs`, or `.json` in `scripts`, and `.ts`, `.tsx`, `.mts`, `.js`, `.jsx`, `.mjs`, `.json`, `.css`, or `.svg` in `views`. In `tests`, the name is `<name>.playtest.json`, where `<name>` is 1 to 64 characters of lower-case letters, digits, and single hyphens, with no hyphen at the start or at the end. A name that ends with `.script.gen.ts`, `.view.gen.ts`, `.test.ts`, or `.test.tsx` is not a code file name. `isCodePath(path)` checks a whole path.

```ts
const hub = createHub({ subsystems: [createCode({ id: 'code', files: { 'scripts/Color.ts': 'export {}' } })] })
await form.submit(codeInputs('code').setFiles({ 'scripts/Count.ts': 'export {}', 'views/Count.css': '.a {}' }))
await form.submit(codeInputs('code').setFiles({ 'scripts/Color.ts': null }))
const refused = await form.submit(codeInputs('code').setFiles({ 'scripts/lib/x.ts': 'x' }))
// { ok: false, reason: 'invalid', problems: [{ message: '...', path: ['payload', 'files', 'scripts/lib/x.ts'] }] }
```

## The part packages

The part `packages` is a model subsystem. Its part is frozen and has three fields: `files` (the text of `workbench/package.json`, `product/package.json`, and `pnpm-lock.yaml`, or `null` for a file that does not exist), `install` (the install state), and `installed` (the version of each package in `node_modules`, for each side). The part uses no Node.js API.

`createPackages({ files, install?, installed? })` makes the subsystem with the ID `packages` (`PACKAGES_ID`). It throws a `ModelError` when a first text is over its limit or a first state is not correct. The default install state is `pending`, and the default `installed` is empty for both sides. The install state is one of `pending` and `running` (with `force: true` when set), `installed` (with an optional list `restart` of `{ side, name }`), `needed`, and `failed` (with `message` and at most 20 `lines`).

`packagesInputs` makes the inputs:

- `add({ name, range, side })`: sets `dependencies[name]`, removes `name` from `devDependencies`, sorts the keys of `dependencies`, and writes the text with 2 spaces and a final line break. The status is `pending`. It refuses a file that is not a JSON object and the same name with the same range.
- `remove({ name, side })`: removes `name` from `dependencies` and `devDependencies`. The status is `pending`. It refuses a name that the side does not have.
- `install({ force? })`: sets `pending`, with `force: true` when given. No file changes.
- `setFiles(files)`, `lock({ lockfile, basis })`, and `report({ install, installed })`: only the package storage (the source `packages-files`, `PACKAGES_FILES_ID`) can send them. `setFiles` sets `needed` when a file changes. `lock` refuses a `basis` that is not the two `package.json` texts of the part. `report` replaces `install` and `installed`.

An input that changes nothing gives the same part object, except for a refusal. A text of a `package.json` has at most `PACKAGE_LIMITS.manifestBytes` (262144) bytes, and the lockfile has at most `PACKAGE_LIMITS.lockfileBytes` (4194304) bytes, in UTF-8.

The rules are functions that give a message, or `undefined` for a correct value. `packageNameProblem(name)` accepts an npm package name of at most 214 characters, and refuses `node_modules`, `favicon.ico`, `workbench`, and `product`. `rangeProblem(range)` accepts `latest` and a semver range of at most 64 characters (a version, `^`, `~`, a comparator, `x`, `*`, a hyphen range, and `||`). It refuses each URL, path, alias, tag, and option. `sideProblem(side)` accepts `workbench` and `product`. `manifestEntries(text)` lists the entries of `dependencies`, `devDependencies`, `optionalDependencies`, and `peerDependencies`, or gives `undefined` for a text that is not a JSON object. `manifestProblems(text, side)` applies the two rules to each entry.

```ts
await page.submit(packagesInputs.add({ name: 'simplex-noise', range: '^4.0.0', side: 'product' }))
packageNameProblem('--registry=http://evil') // 'The name "--registry=http://evil" is not the name of an npm package.'
```

## The problems of the product

The part `problems` is a model subsystem. It holds the problems that are true now, as a map from a key to a list of `ProductProblem`. A key names one source, for example `model`. A key with no problem is not in the part. The part is frozen and uses no Node.js API.

A `ProductProblem` has a `severity` (`error`, `warning`, or `message`), a `message` of 1 to 2000 characters, and a `source` (`model`, `script`, `view`, `run`, or `task`). It can also have a `file` (a relative path with `/`: no absolute path, no `\`, no drive, and no `.` or `..` name), a `line`, a `column` (only with `line`), and a `thing`. A `thing` has a `kind` (`entity`, `component`, `field`, `component-type`, `asset`, `script`, or `view`), the IDs of that kind, and a `label` of 1 to 300 characters.

`createProblems({ sources? })` makes the subsystem with the ID `problems` (`PROBLEMS_ID`). `problemsInputs.set({ key, problems })` makes the one input `problems/set`. It replaces the list of one key. An empty list removes the key. The same value gives the same part object. The subsystem applies the input only from the sources of the option (default: the port `problems-reporter`, `PROBLEMS_REPORTER_ID`). Each other source gets the reason `invalid` and the message `The input problems/set comes only from the problem list.` The subsystem also refuses a key that is empty, longer than 200 characters, or has a control character; more than 100 keys; more than 500 problems for one key; and a problem that is not valid. A refused input does not change the part.

`attachProblemList(hub, { onRefused? })` attaches the port `problems-reporter` and gives a `ProblemList`. A source calls `set(key, problems)`. The list keeps its own copy of each key (`current()`), sends no input for a value that the part already holds, and resolves after the hub applied or refused the input. It keeps the limits: for more than 500 problems it keeps the first 499 and adds one `message` problem (`121 more problems are not listed.`), and it cuts a message of more than 2000 characters to 2000 characters that end with `…`. `PROBLEM_LIMITS` gives the limits.

A rewind returns the part to an old state. After each `hub/rewind`, the list sends `problems/set` for each key whose problems in the part differ from its own copy. It does the same when the hub starts, for a `set` that the hub refused with `not-running`. When the hub refuses a `set` with `invalid`, the list calls `onRefused(key, problems)` and sets the key to one `message` problem: `The problems of <key> cannot be shown.` When the hub also refuses that input, the list sends no more input. `close()` stops the list.

`modelProblemThing(data, path)` gives the `thing` for the `path` of a problem of `validateModel`. It reads the raw data, because the model of a problem is not correct. A label is `Entity <first 10 characters of the ID>`, or `<name> (<first 10 characters of the ID>)` when the entity has a name in the data (the rule of `nameOf`, with a type check of each read: a value of the wrong type gives no name), then ` · <label of the component type>`, then ` · <label of the field>`. An asset gives `Asset <short ID>` in the same form, and never uses a name. A long name is cut with the limit of the label. A component type gives its label, then ` · <label of the field>`. A missing label gives the short ID. A path that names no ID, or an index that is not in the data, gives `undefined`.

```ts
const hub = createHub({ subsystems: [createProblems()] })
const list = attachProblemList(hub)
hub.start()
await list.set('model', [
  {
    severity: 'error',
    message: 'The file is not valid JSON.',
    source: 'model',
    file: 'state.json',
    line: 3,
    column: 12,
  },
])
hub.read().problems // { model: [ ... ] }
```

## The status of a task

The part `tasks` of a construct holds one entry for each component that had a task. `taskView(tasks, component)` reads the entry as a frozen `TaskView`: `status` (`idle`, `working`, `failed`, or `interrupted`), `event` (the type of the event, or `null`), `error`, `progress`, `outOfDate`, and `cycle` (the IDs of the components of a refused cycle, or `null`). A part or a component with no entry gives `IDLE_TASK`. A status that is not one of the four gives `idle`. One entry object gives one view object. The package also exports the names `TASKS_ID`, `TASKS_STOP`, and `TASKS_RESTORE`.

```ts
const { status, error } = taskView(port.read().tasks, component)
```

## The rule of a secret name

`secretNameProblem(name)` gives a message, or `undefined` for a correct name. A correct name matches `SECRET_NAME_PATTERN` (`^[a-z0-9][a-z0-9-]{0,63}$`): 1 to 64 characters, each a lowercase letter, a number, or `-`, with no `-` first. The text for a name that is not a string does not hold the entry.

```ts
secretNameProblem('fake-image') // undefined
secretNameProblem('Retro_Diffusion') // 'The secret name "Retro_Diffusion" is not correct. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.'
secretNameProblem(7) // 'A secret name is text. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.'
```

## API

- `validateModel(data, options?)`: checks data against the rules of the model, with the option `targets`. Returns `{ ok: true, model, warnings }` or `{ ok: false, problems }`.
- `describeComponentCycle(ids)`: gives the text of a cycle of component references. See "A cycle of component references".
- `ModelError`: the error with the list `problems`. `createStore` throws it for a first model that is not correct.
- `createStore(options)`: makes the store, a model subsystem for a hub. See "The store".
- `storeInputs(id)`: gives the functions that make the inputs of a store.
- `createByteIndex(options)`, `byteIndexInputs(id)`, `normalizeMediaType(text)`, `bytesProblems(model, index, indexId, before?)`, and `modelHashes(model)`: the byte index. See "The byte index".
- `createAssetFilesPart(options)`, `assetFilesInputs(id)`, `setAssetFilesType(id)`, `assetFilesProblems(paths)`, `isAssetFilePath(path)`, `readAssetFilesPart(value)`, `ASSET_FILES_ID`, `PRODUCT_ASSET_FILES_ID`, and the types `AssetFilesPart` and `SetAssetFilesPayload`: the part of the asset files. See "The part of the asset files".
- `createCode(options)`, `codeInputs(id)`, `setFilesType(id)`, `isCodeFileName(role, name)`, `isCodePath(path)`, and `CODE_LIMITS`: the code part. See "The code part".
- `createPackages(options)`, `packagesInputs`, `packageNameProblem`, `rangeProblem`, `sideProblem`, `manifestEntries`, `manifestProblems`, `PACKAGE_LIMITS`, `PACKAGES_ID`, and `PACKAGES_FILES_ID`: the part packages. See "The part packages".
- `secretNameProblem(name)` and `SECRET_NAME_PATTERN`: the rule of a secret name. See "The rule of a secret name".
- `isNameField(field)`, `nameFields(owner, definitions)`, `nameFieldOf(owner, definitions)`, `nameOf(owner, definitions)`, `typeLabels(owner, definitions)`, `entityNames(model)`, and the type `NameFieldPlace`: the rule of the name of an entity or of an asset. See "The name of an owner" and "The text of each entity".
- `isNameField(field)`, `nameFields(owner, definitions)`, `nameFieldOf(owner, definitions)`, `nameOf(owner, definitions)`, and the type `NameFieldPlace`: the rule of the name of an entity or of an asset. See "The name of an owner".
- `duplicateEntity(entity, definitions, makeId)` and the type `DuplicateIdPrefix`: give the copy of an entity as a new entity for an `add-entity` input. `makeId('e')` gives the ID of the copy, and `makeId('c')` gives the ID of each component. The copy keeps the order, the types, the flags `enabled`, and the values. A `component` value and each item of a `component-list` value that is a component of the original name the copy of that component. Each other value stays. The original does not change.
- `enabledComponents(owner)`: gives the enabled components of an enabled entity or asset, in their order.
- `assetComponent(model, asset, componentType)`: gives the first enabled component of the type of an enabled asset, or `undefined`.
- `POSITION_TYPE_ID`, `POSITION_X_FIELD_ID`, `POSITION_Y_FIELD_ID`, `positionOf(entity, definitions)`, and the type `EntityPosition`: the position of an entity. The component type with the ID `POSITION_TYPE_ID` places an entity. `positionOf` gives `{ x, y }` from the first enabled component of that type, or `undefined` when the model has no definition with that ID or the entity has no enabled component of it. The label of the type does not matter. A value that is not a finite number counts as 0.
- `taskView(tasks, component)`, `IDLE_TASK`, `TASKS_ID`, `TASKS_STOP`, `TASKS_RESTORE`, and the types `TaskView` and `TaskViewStatus`: the status of a task. See "The status of a task".
- `createProblems(options)`, `problemsInputs`, `attachProblemList(hub, options)`, `modelProblemThing(data, path)`, `PROBLEM_LIMITS`, `PROBLEMS_ID`, `PROBLEMS_REPORTER_ID`, and the types `ProductProblem`, `ProblemThing`, `ProblemsPart`, `ProblemList`, `ProblemSeverity`, `ProblemSource`, and `SetProblemsPayload`: the problems of the product. See "The problems of the product".
- `isBytesHash(value)`: tells whether a value is a content hash.
- `isMediaTypePattern(value)`: tells whether a value is `<type>/<subtype>`, `<type>/*`, or `*/*` in lowercase.
- `acceptsMediaType(accept, mediaType)`: tells whether one item of the list `accept` matches a media type.
- `coversMediaType(accept, pattern)`, `meetsRequirement`, `findComponent`, `checkComponentReference`, `componentTargets`, `describeRequirementItem`, and `isFieldRequirementList`: the lookup of the target of a component reference. See "Component references".
- `fieldName(label)`, `propNames(definition, reserved?)`, `newPropMap(definition, reserved?)`, `mappedProps(props, definition, reserved?)`, `isPropName(name)`, and the type `PropMap`: the label rule of the prop names of a sidecar. The names of a prop map come from the labels of the fields: `fieldName` joins the words of a label in camel case. `reserved` is a list of names that no field can use (default: none). A renderer and the scripts use this rule.
- `createModelLoad(options)`, `holdStore(store, options)`, `isModelLoaded(part)`, `PRODUCT_LOAD_ID`, `PRODUCT_LOADER_ID`, `HELD_STORE_MESSAGE`, and the types `ModelLoadPart` and `ModelLoadOptions`: the load part and the held store. See "The load part and the held store".
- `isEqual(a, b)`: compares two values by canonical JSON. The store uses it for models and for the values of `set-field`.

## Migration of a model folder of the earlier form

A model folder of the earlier form has an entity with a `components` record from the ID of a component type to a record of fields. `validateModel` refuses that form with a problem at `components`. To migrate the file `state.json`, do these steps:

1. Change the `components` record of each entity to a list. Write the components in the order that you want.
2. Give each component the keys `id`, `type`, `enabled`, and `fields`. Set `type` to the old key, and `fields` to the old record.
3. Make an ID `c_<UUID in lowercase>` for each component. Use a different ID for each component of the model.
4. Add `"enabled": true` to each entity and each component. The default is `true`, and the explicit flag keeps the file stable.

## No Node.js API

The core uses no Node.js API, because it runs in a web browser. The command `pnpm build --filter @thrashplay/wishem-core` compiles the source files without the Node.js types. It fails when a source file uses a Node.js module or global. Test files can use Node.js APIs.
