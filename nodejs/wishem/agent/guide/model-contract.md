# The model contract

The model of a product holds the definitions, the entities, and the assets. This topic gives the parts of a model, the IDs, and the field types.

## The three parts

A model has three lists.

- `definitions`: the component types. A component type has an `id`, a `label`, and a list of `fields`. A field has an `id`, a `label`, and a `type`.
- `entities`: the live things of the product. An entity has an `id`, the flag `enabled`, and a list of `components`.
- `assets`: the things that an entity uses, such as an image. An asset has the same form as an entity.

A component has an `id`, a `type` (the ID of a component type), the flag `enabled`, and a `fields` record. The `fields` record maps a field ID to a value. A component can omit a field.

The order of the entities, of the assets, and of the components of an entity is part of the model. An entity can have more than one component of one type.

A component takes part in the product only when the component and its entity are both enabled. The flag `enabled` is `true` or `false`.

## The files of a model

A model is stored in the model folder of a product:

<!-- shared: model-files -->

- `definitions/<ID>.json`: one component type. The name of the file is the ID of the type. The file holds the `id`, the `label`, and the list `fields` of the type.
- `state.json`: the entities with their components and the values of their fields, in the list `entities`. It can also hold the list `assets`.

<!-- /shared -->

## The IDs

<!-- shared: ids -->

Each ID has a prefix, an underscore, and a UUID in lowercase.

| Kind           | Prefix |
| -------------- | ------ |
| Component type | `ct`   |
| Field          | `fld`  |
| Entity         | `e`    |
| Asset          | `a`    |
| Component      | `c`    |

<!-- /shared -->

The tools make each new ID. Never give a new ID to a tool. Read each existing ID from the result of `query`, or from the result of the tool that made it.

The ID of a component is unique in the whole model.

## The field types

A field has one of eleven types. The type of the field decides which values the field can hold.

<!-- shared: field-types -->

| Type             | Value                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `string`         | Text.                                                                                        |
| `number`         | A number.                                                                                    |
| `boolean`        | `true` or `false`.                                                                           |
| `reference`      | The ID of an entity of the model.                                                            |
| `reference-list` | A list of entity IDs, with no ID two times. The order is a value.                            |
| `bytes`          | A content hash: `sha256-` and 64 hexadecimal digits in lowercase.                            |
| `asset`          | The ID of an asset of the model.                                                             |
| `asset-list`     | A list of asset IDs of the model, with no ID two times. The order is a value.                |
| `image-list`     | A list of items with the keys `image`, `candidate`, and `notes`. See "The image-list field". |
| `component`      | The ID of a component of an entity or of an asset.                                           |
| `component-list` | A list of component IDs, with no ID two times. The order is a value.                         |

<!-- /shared -->

A `reference-list` value of `[]` is a correct value. It is different from a field with no value. The same is true for an `asset-list` value of `[]` and for a `component-list` value of `[]`.

A `bytes` field must have `accept`. The value of `accept` is a list of one media type or more, for example `["image/*"]`. Each item is `<type>/<subtype>`, `<type>/*`, or `*/*`, in lowercase. The model holds the hash, never the bytes. Only a `bytes` field has `accept`. The store refuses a `bytes` value whose hash has no entry in the byte index, and a value whose media type `accept` does not accept.

A `number` field can have `smooth: true`. A renderer then draws the value between two ticks, one tick late. Only a `number` field has `smooth`. Each other field jumps to its new value. Use `smooth` for a position or another value that moves at each tick. Do not use it for a value that a tick moves far, for example a jump to a different place. Put that value in a field that is not smooth.

```ts
import type { FieldDefinition } from '@thrashplay/wishem-core'

export const x: FieldDefinition = {
  id: 'fld_44444444-4444-4444-8444-444444444444',
  label: 'x',
  type: 'number',
  smooth: true,
}
```

An `asset` field and an `asset-list` field can have `requires`. The value of `requires` is the ID of a component type. The asset that the field names, or each asset in the list, must then have a component of that type. Only an `asset` field, an `asset-list` field, a `component` field, and a `component-list` field have `requires`.

## The image-list field

An `image-list` value is a list of items. Each item has exactly these keys:

- `image` (required): the content hash of an image. The byte index of the model must have an entry for it, with a media type of `image/*`.
- `candidate` (optional): the ID of an asset of the same model. An item can name the asset that made the image. The candidate is a use of the asset: the store refuses `removeAsset` while an item names it, unless the call has `clear: true`.
- `notes` (required): an object. `{}` is correct. Each key is text that is not empty. Each value is a string, a number, or a boolean.

A value of `[]` is correct. An item can repeat. The field has no `accept` and no `requires`.

## The component field

A `component` field names one component. The value is the ID of a component, with the prefix `c_`. The component can be in an entity or in an asset.

A `component` field can have `requires`. The value of `requires` is a list of items. Each item has a `name`, a `type`, and an optional `accept`. The `name` is a prop name: a letter, then letters and digits. The `type` is a field type. The `accept` is one media type, and only an item of the type `bytes` has it. Only a `component` field and a `component-list` field have a list in `requires`.

A component meets the requirement when, for each item, its matching field has the `type` of the item. The matching field is the first field of the component type whose label is equal to the `name`. When no label is equal to the `name`, it is the first field whose prop name is equal to the `name`. The prop name of a label is the name that a sidecar gets for it (see the topic `sidecars`): the label `Tile size` gives the name `tileSize`, and the label `Image` gives `image`. The first match compares the label character for character. The match by the prop name can find a label in a different case: the name `image` finds the label `Image`. An item with `accept` also needs a `bytes` field whose `accept` list covers the media type of the item. `*/*` covers each media type, `image/*` covers `image/*` and `image/png`, and `image/png` covers only itself. A field with `requires: []` or with no `requires` accepts each component.

A reference that is not valid is a warning, not an error. The target does not exist, or it does not meet the requirement. The value stays in the model. The store does not refuse a removal because of such a reference. `query` gives a line in `warnings` for each one.

A `component` field of the workbench can name a component of the product. A `component` field of the product names only a component of the product.

## The component-list field

A `component-list` field names a list of components. The value is a list of component IDs, with no ID two times. The order is a value, and `[]` is correct. A component can be in an entity or in an asset.

A `component-list` field can have `requires`, with the same items and rules as for a `component` field. An item with no target, and an item whose target does not meet the requirement, is a warning. A reader skips such an item. The store does not refuse the removal of a component that a list names, and the value does not change.

Set the whole list with `setField`.

## The type Position

The component type `Position` places an entity (see the topic `view-api`). Its IDs are fixed:

| Item           | ID                                         |
| -------------- | ------------------------------------------ |
| Component type | `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159`  |
| Field `x`      | `fld_eb7270db-cc2c-4c2e-b20d-8343eaf13d88` |
| Field `y`      | `fld_1ed7b2ab-88ad-4ac3-a18c-296b7f42b0e5` |

The renderer finds the type by its ID, not by its label. A type that you make again, also with the label `Position`, gets a new ID and does not place an entity.

Do not make a type `Position` with `addComponentType`. When the product has no type with the ID `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159`, tell the person to copy the definition file of the type `Position` into `product/model/definitions/`.

## The assets

An asset is not live. It gets no event, it has no place in the model order, and no renderer draws it as an entity. No script gets an event for a component of an asset. A view gets the ID of an asset as the value of an `asset` field. It reads the components of the asset with `wishem.assetComponent`, and the URL of the bytes with `wishem.bytesUrl` (see the topic `view-api`).

The collection `assets` holds the assets. A model literal always has `assets`, also when the list is empty. The tool `addComponent` adds a component to an entity or to an asset. The tools `removeComponent`, `setField`, `clearField`, and `setEnabled` with a component ID find the component in the entities and in the assets.

## The name of an entity or of an asset

The name of an entity or of an asset is its `Name` field: the first `string` field with the label `Name` that has a value that is not empty. The tool `setEntityName` gives a name to an entity in one call. It adds the type `Name` and the component when they are not there, and an empty name clears the name. The tool `query` gives `name` for each entity and each asset that has a name.

## The rules that the store checks

The store applies a change only when the model after the change is correct. Otherwise the change fails, and the result lists each problem with its path. Examples of a change that fails:

- A `removeComponentType` of a type that a component has.
- A `setField` with a value of a different type than the field.
- An `addField` of a `bytes` field with no `accept`.
- A `setField` of a `bytes` field with a hash that has no entry in the byte index.
- A `reference` that names an entity that does not exist.

Read the problem, correct the change, and call the tool again.

## Example of a component field

This model has a `Generator` type with a `component` field. The field requires a target with a `bytes` field `image` that accepts `image/*`. The value names the component of the asset, which meets the requirement.

```ts
import type { Model } from '@thrashplay/wishem-core'

const SPRITE_IMAGE = 'fld_22222222-2222-4222-8222-222222222222'
const SPRITE_COMPONENT = 'c_22222222-2222-4222-8222-222222222222'

export const model: Model = {
  assets: [
    {
      id: 'a_22222222-2222-4222-8222-222222222222',
      enabled: true,
      components: [
        { id: SPRITE_COMPONENT, type: 'ct_22222222-2222-4222-8222-222222222222', enabled: true, fields: {} },
      ],
    },
  ],
  definitions: [
    {
      id: 'ct_22222222-2222-4222-8222-222222222222',
      label: 'Sprite',
      fields: [{ id: SPRITE_IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }],
    },
    {
      id: 'ct_33333333-3333-4333-8333-333333333333',
      label: 'Generator',
      fields: [
        {
          id: 'fld_33333333-3333-4333-8333-333333333333',
          label: 'target',
          type: 'component',
          requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
        },
      ],
    },
  ],
  entities: [
    {
      id: 'e_33333333-3333-4333-8333-333333333333',
      enabled: true,
      components: [
        {
          id: 'c_33333333-3333-4333-8333-333333333333',
          type: 'ct_33333333-3333-4333-8333-333333333333',
          enabled: true,
          fields: { 'fld_33333333-3333-4333-8333-333333333333': SPRITE_COMPONENT },
        },
      ],
    },
  ],
}
```

## Example

This model has one component type with one field, one entity, and no asset.

```ts
import type { Model } from '@thrashplay/wishem-core'

const COUNTER = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'

export const model: Model = {
  assets: [],
  definitions: [{ id: COUNTER, label: 'Counter', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        { id: 'c_11111111-1111-4111-8111-111111111111', type: COUNTER, enabled: true, fields: { [COUNT]: 0 } },
      ],
    },
  ],
}
```

The model folder of a product holds the same model in these files:

- `definitions/<ID>.json`: one file for each component type. `<ID>` is the ID of the component type. The file holds the `id`, the `label`, and the `fields` of that type.
- `state.json`: the `entities`, and the `assets` when the model has an asset.

This is `definitions/ct_11111111-1111-4111-8111-111111111111.json` for the example:

```json
{
  "id": "ct_11111111-1111-4111-8111-111111111111",
  "label": "Counter",
  "fields": [{ "id": "fld_11111111-1111-4111-8111-111111111111", "label": "count", "type": "number" }]
}
```

This is `state.json` for the example:

```json
{
  "entities": [
    {
      "id": "e_11111111-1111-4111-8111-111111111111",
      "enabled": true,
      "components": [
        {
          "id": "c_11111111-1111-4111-8111-111111111111",
          "type": "ct_11111111-1111-4111-8111-111111111111",
          "enabled": true,
          "fields": { "fld_11111111-1111-4111-8111-111111111111": 0 }
        }
      ]
    }
  ]
}
```
