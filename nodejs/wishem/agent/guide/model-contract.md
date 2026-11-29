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

## The IDs

Each ID has a prefix, an underscore, and a UUID in lowercase.

| Kind           | Prefix |
| -------------- | ------ |
| Component type | `ct`   |
| Field          | `fld`  |
| Entity         | `e`    |
| Asset          | `a`    |
| Component      | `c`    |

The tools make each new ID. Never give a new ID to a tool. Read each existing ID from the result of `query`, or from the result of the tool that made it.

The ID of a component is unique in the whole model.

## The field types

A field has one of seven types. The type of the field decides which values the field can hold.

| Type             | Value                                                             |
| ---------------- | ----------------------------------------------------------------- |
| `string`         | Text.                                                             |
| `number`         | A number.                                                         |
| `boolean`        | `true` or `false`.                                                |
| `reference`      | The ID of an entity of the model.                                 |
| `reference-list` | A list of entity IDs, with no ID two times. The order is a value. |
| `bytes`          | A content hash: `sha256-` and 64 hexadecimal digits in lowercase. |
| `asset`          | The ID of an asset of the model.                                  |

A `reference-list` value of `[]` is a correct value. It is different from a field with no value.

A `bytes` field must have `accept`. The value of `accept` is a list of one media type or more, for example `["image/*"]`. Each item is `<type>/<subtype>`, `<type>/*`, or `*/*`, in lowercase. The model holds the hash, never the bytes. Only a `bytes` field has `accept`. The store refuses a `bytes` value whose hash has no entry in the byte index, and a value whose media type `accept` does not accept.

An `asset` field can have `requires`. The value of `requires` is the ID of a component type. The asset that the field names must then have a component of that type. Only an `asset` field has `requires`.

## The assets

An asset is not live. It gets no event, it has no place in the model order, and no renderer draws it. No script gets an event for a component of an asset. A view gets the ID of an asset as the value of an `asset` field, and draws no asset.

The collection `assets` holds the assets. A model literal always has `assets`, also when the list is empty. A tool that works on components acts on the components of the entities only. A component of an asset is not an argument of a change tool.

## The rules that the store checks

The store applies a change only when the model after the change is correct. Otherwise the change fails, and the result lists each problem with its path. Examples of a change that fails:

- A `removeComponentType` of a type that a component has.
- A `setField` with a value of a different type than the field.
- An `addField` of a `bytes` field with no `accept`.
- A `setField` of a `bytes` field with a hash that has no entry in the byte index.
- A `reference` that names an entity that does not exist.

Read the problem, correct the change, and call the tool again.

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
