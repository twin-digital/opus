# Spec Delta

## ADDED Requirements

### Requirement: The type of an image-list field in a script is a list of items

The generated interface `Props` of a script SHALL give a member of an `image-list` field the type of a read-only list of items, or `undefined`. The item type SHALL be written in the generated file: `{ readonly image: string; readonly candidate?: string; readonly notes: Readonly<Record<string, string | number | boolean>> }`. A member of a requirement item of the type `image-list` in `Refs` SHALL have the same type. The generated file SHALL import no new module for it.

#### Scenario: A script with an image-list field

- **WHEN** the generator runs for a script sidecar whose prop map names the field `images` of the type `image-list`
- **THEN** the member `images` has the list type of the items or `undefined`, and the generated file imports only `Script` from `@thrashplay/wishem-scripts`

#### Scenario: A requirement item of the type image-list

- **WHEN** the prop map names a `component` field `target` with `requires: [{ "name": "images", "type": "image-list" }]`
- **THEN** the member `target` in `Refs` has the member `images` with the list type of the items or `undefined`

#### Scenario: A handler that writes a string for a list

- **WHEN** a handler of a component type with the `image-list` prop `images` returns `{ images: 'H1' }`
- **THEN** the type check of the script fails

### Requirement: A handler gets a list of images as it is

A handler SHALL get the value of an `image-list` field, and `ref` SHALL give the value of an `image-list` field of a target, as the list of items in its order, or no value. The list and each item SHALL be frozen. A handler SHALL NOT be able to change an item of the store.

#### Scenario: The value in a handler

- **WHEN** a handler runs in the script process of the workbench for a component whose `images` holds two items, and the state comes from an IPC message
- **THEN** the prop `images` is the list of the two items in their order, and an assignment to `images[0].notes.x` fails in strict mode

#### Scenario: The list of a target

- **WHEN** `target` refers to a component whose `images` holds one item, and a handler calls `ref('target')`
- **THEN** the result holds `images` with that one item, and the result, the list, and the item are frozen

### Requirement: A write through a reference replaces a list of images

A write through a reference to an `image-list` field SHALL be one `set-field` with the whole written list. After the write, the list of the target SHALL be the written list, with no item of the earlier list that the written list does not hold. A written list that is equal to the list of the target SHALL give no write.

#### Scenario: A shorter list

- **WHEN** `images` of the target holds `[A, B]`, and a handler returns `{ through: { target: { images: [C] } } }`
- **THEN** the store of the target gets one `set-field` with `[C]`, and `images` of the target is `[C]`

#### Scenario: An empty list

- **WHEN** `images` of the target holds `[A]`, and a handler writes `[]` through `target`
- **THEN** `images` of the target is `[]`, and it is different from no value

#### Scenario: The same list

- **WHEN** `images` of the target holds `[A]`, and a handler writes a list that is equal to `[A]` through `target`
- **THEN** no write comes from that handler

#### Scenario: An item that is not correct

- **WHEN** a handler writes `[{ "image": "H1" }]` (no `notes`) through `target`
- **THEN** the store of the target refuses the write with a problem that names the index `0` and `notes`

### Requirement: A write of a list into one image is not valid

A write through a reference SHALL NOT be valid when its requirement item has the type `image-list` and the field of the target with that name has a different type. It SHALL NOT be valid when its requirement item has the type `bytes` and the field of the target with that name has the type `image-list`.

#### Scenario: A list into the image of an asset

- **WHEN** `target` requires `[{ "name": "images", "type": "image-list" }]`, it names the `Image` component `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a` whose field `images` has the type `bytes`, and a handler writes through `target`
- **THEN** the error has the message `The reference "target" is not valid: the component c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a of the type "Image" has no field "images" of the type "image-list".`

#### Scenario: One image into a list

- **WHEN** `target` requires `[{ "name": "image", "type": "bytes", "accept": "image/*" }]`, it names the `Step` component `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a` whose field `image` has the type `image-list`, and a handler writes through `target`
- **THEN** the error has the message `The reference "target" is not valid: the component c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a of the type "Step" has no field "image" of the type "bytes" that accepts "image/*".`
