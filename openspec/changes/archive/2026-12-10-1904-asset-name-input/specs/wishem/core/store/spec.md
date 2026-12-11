## MODIFIED Requirements

### Requirement: An input removes an asset

The input `remove-asset` SHALL hold the ID of one asset. The store SHALL remove that asset. The input MAY hold `clear`, a boolean. The store SHALL refuse the input when no asset has that ID, and, when the payload has no `clear: true`, when an `asset` field, an item of an `asset-list` field, or the `candidate` of an item of an `image-list` field of an entity or of a different asset names that asset. An asset whose own field names it SHALL be removed.

#### Scenario: An asset is removed

- **WHEN** the store holds two assets and gets `remove-asset` with the ID of the first one
- **THEN** the part holds only the second asset, and each entity is the same object as before

#### Scenario: An ID that does not exist

- **WHEN** the store gets `remove-asset` with an ID that no asset has
- **THEN** the store refuses the input with the problem `No asset has the ID "<ID>"` at the path `payload`, `asset`

#### Scenario: An asset that an entity uses

- **WHEN** an `asset` field of the entity `hero` names the asset `ring`, and the store gets `remove-asset` for `ring`
- **THEN** the store refuses the input with a problem that names `hero`, the field, and the ID of `ring`, and the part is the same object as before

#### Scenario: An asset that a different asset uses

- **WHEN** an `asset` field of the asset `sheet` names the asset `palette`, and the store gets `remove-asset` for `palette`
- **THEN** the store refuses the input with a problem that names `sheet`, the field, and the ID of `palette`

#### Scenario: An asset after the clear of its use

- **WHEN** the store applied `clear-field` for the only `asset` field that names `ring`, and then gets `remove-asset` for `ring`
- **THEN** the store removes `ring`

#### Scenario: An asset in a list

- **WHEN** the `asset-list` field `outputs` of the entity `generator` holds the ID of the asset `first`, and the store gets `remove-asset` for `first`
- **THEN** the store refuses the input with a problem that names `generator`, the field, the index of the item, and the ID of `first`, and the part is the same object as before

#### Scenario: An asset after its removal from the list

- **WHEN** the store applied `remove-reference` of `first` from the only list that names `first`, and then gets `remove-asset` for `first`
- **THEN** the store removes `first`

#### Scenario: A candidate in a list of images

- **WHEN** the item at the index `0` of `images` of `snap` names the asset `first` as `candidate`, and the store gets `remove-asset` for `first`
- **THEN** the store refuses the input with a problem that names `snap`, the field `images`, the index `0`, and the ID of `first`, and the part is the same object as before

#### Scenario: A list of images with no candidate

- **WHEN** no item names `first`, and the store gets `remove-asset` for `first`
- **THEN** the store removes `first`

#### Scenario: A use with clear false

- **WHEN** an `asset` field of the entity `hero` names the asset `ring`, and the store gets `remove-asset` for `ring` with `clear: false`
- **THEN** the store refuses the input with a problem that names `hero`, the field, and the ID of `ring`, and the part is the same object as before

## ADDED Requirements

### Requirement: The name field of an asset

A `Name` field SHALL be a field of the type `string` whose label is `Name` when the case and the spaces at its ends are ignored. The name field of an asset SHALL be its first `Name` field, in the order of the components and then of the fields, whose value is not empty after a trim of its ends. A disabled component SHALL count. The name SHALL be the trimmed value of the name field. `core` SHALL export this rule.

#### Scenario: The second field holds the name

- **WHEN** an asset has two components with a `Name` field, the first holds `   `, and the second holds `Gold ring`
- **THEN** the name field of the asset is the field of the second component, and the name is `Gold ring`

#### Scenario: A label in a different case

- **WHEN** a component type has a `string` field with the label `name` and a `number` field with the label `Name`, and a component of an asset holds `Hall` in the `string` field
- **THEN** the name of the asset is `Hall`

#### Scenario: No name

- **WHEN** an asset has only a `Name` field with no value
- **THEN** the asset has no name field and no name

### Requirement: An input sets the name of an asset

The input `set-asset-name` SHALL hold `asset`, the ID of an asset, and `name`, a string. When the name with no spaces at its ends is not empty, the store SHALL write that value to the name field of the asset, or to its first `Name` field when it has no name field. The store SHALL change no other value, no definition, and no other owner. When the field already holds that value, the store SHALL give the same part object.

#### Scenario: A rename

- **WHEN** the asset `ring` has an `Image` component and a `Label` component whose `Name` field holds `Ring`, and the store gets `set-asset-name` for `ring` with the name `Gold ring`
- **THEN** the `Name` field holds `Gold ring`, the asset has the same two components, the definitions are the same object as before, and each entity is the same object as before

#### Scenario: Spaces at the ends

- **WHEN** the store gets `set-asset-name` for `ring` with the name `  Gold ring  `
- **THEN** the name field holds `Gold ring`

#### Scenario: An empty Name field

- **WHEN** the only `Name` field of `ring` holds `   `, and the store gets `set-asset-name` for `ring` with the name `Gold ring`
- **THEN** that field holds `Gold ring`, and the asset has no new component

#### Scenario: The same name

- **WHEN** the name field of `ring` holds `Gold ring`, and the store gets `set-asset-name` for `ring` with the name `Gold ring`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: A disabled asset

- **WHEN** the asset `ring` has `enabled: false`, and the store gets `set-asset-name` for `ring` with the name `Gold ring`
- **THEN** the name field holds `Gold ring`, and the asset keeps `enabled: false`

### Requirement: A name input adds a Name component

When the asset has no `Name` field and the name is not empty, the store SHALL add a component of the type `Name`, with `enabled: true` and the name in its `Name` field, at the end of the asset. The type `Name` SHALL be the first type with the label `Name` (case and end spaces ignored). When no type has that label, the same input SHALL add it at the end of the definitions, with one `string` field `Name`. The new IDs SHALL come from `ids`.

#### Scenario: An asset with no Name type in the model

- **WHEN** the model has no component type with the label `Name`, the asset `ring` has only an `Image` component, and the store gets `set-asset-name` for `ring` with the name `Gold ring` and `ids` with `componentType` `T`, `field` `F`, and `component` `C`
- **THEN** the definitions end with the type `T` with the label `Name` and one field `F` of the type `string` with the label `Name`, and `ring` has the components `Image` and `C`, of the type `T`, with `enabled: true` and `Gold ring` in `F`

#### Scenario: A Name type that exists

- **WHEN** the model has the type `Name` with a `Name` field, the asset `gem` has no component of it, and the store gets `set-asset-name` for `gem` with the name `Red gem` and `ids` with only `component`
- **THEN** the definitions are the same object as before, and `gem` has a new last component of the type `Name` with `Red gem` in its `Name` field

#### Scenario: Ids that the store does not need

- **WHEN** the asset `ring` has a `Name` field, and the store gets `set-asset-name` for `ring` with all three `ids`
- **THEN** the store writes the name to the `Name` field and uses none of the IDs

### Requirement: An empty name clears the name of an asset

When the name with no spaces at its ends is empty, the store SHALL clear each `Name` field of the asset that holds a value, so that the asset has no name. The store SHALL add no component type and no component, and SHALL keep each component. When no `Name` field of the asset holds a value, the store SHALL give the same part object.

#### Scenario: A clear

- **WHEN** the `Name` component of `ring` holds `Gold ring`, and the store gets `set-asset-name` for `ring` with the name `  `
- **THEN** the component holds no value for the `Name` field, and `ring` keeps the component

#### Scenario: Two Name values

- **WHEN** two `Name` fields of `ring` hold `Ring` and `Gold ring`, and the store gets `set-asset-name` for `ring` with the name ``
- **THEN** neither field holds a value, and `ring` has no name

#### Scenario: No name to clear

- **WHEN** `ring` has no `Name` field, and the store gets `set-asset-name` for `ring` with the name `` and no `ids`
- **THEN** the hub accepts the input, and the part is the same object as before

### Requirement: The store refuses a name input that it cannot apply

The store SHALL refuse `set-asset-name`, and the part SHALL be the same object as before, when the payload is not an object, when `asset` is not a string, when no asset has the ID, when `name` is not a string, when `ids` is present and is not an object, when the input must add a thing and `ids` has no string for its ID, when the type `Name` has no `Name` field (the store adds no second type with the label `Name`), and when the model after the input is not correct.

#### Scenario: An asset that does not exist

- **WHEN** the store gets `set-asset-name` with an ID that no asset has
- **THEN** the store refuses the input with the problem `No asset has the ID "<ID>"` at the path `payload`, `asset`

#### Scenario: A name that is not a string

- **WHEN** the store gets `set-asset-name` with `name: 5`
- **THEN** the store refuses the input with the problem `The payload has no string "name" key` at the path `payload`, `name`

#### Scenario: A missing ID

- **WHEN** the model has no type `Name`, the asset `ring` has no `Name` field, and the store gets `set-asset-name` for `ring` with the name `Gold ring` and `ids` with only `component`
- **THEN** the store refuses the input with the problem `The payload has no string "componentType" key in "ids"` at the path `payload`, `ids`, `componentType`

#### Scenario: A type with the label Name but no Name field

- **WHEN** the only type with the label `Name` has only a `number` field, and the store gets `set-asset-name` for an asset with no `Name` field, with all three `ids`
- **THEN** the store refuses the input with the problem `The component type "Name" has no string field "Name"` at the path `payload`, `asset`, and the part is the same object as before

#### Scenario: An ID that exists

- **WHEN** the store gets `set-asset-name` that must add a component, and `ids.component` is the ID of a component of the model
- **THEN** the store refuses the input with the problem `A component has the ID "<ID>"` at the path `payload`, `ids`, `component`

#### Scenario: An ID of the wrong form

- **WHEN** the store gets `set-asset-name` that must add the type `Name`, and `ids.componentType` is `Name`
- **THEN** the store refuses the input with a problem of the validation that names the prefix `ct_`

### Requirement: A removal with clear clears each use of the asset

With `clear: true`, `remove-asset` SHALL, in the same input, remove the asset, each `asset` value that names it, each `asset-list` item that is its ID, and the key `candidate` of each `image-list` item that names it, in each entity and other asset, also in a disabled component. An item keeps its image and notes. An empty list stays `[]`. An owner with no use SHALL be the same object. The store SHALL refuse a `clear` that is not a boolean.

#### Scenario: Each kind of use

- **WHEN** the entity `hero` names the asset `ring` in its `asset` field `pick`, its `asset-list` field `bag` holds `ring` and `gem`, the item at the index `0` of its `image-list` field `images` has the image `H` and the candidate `ring`, and the store gets `remove-asset` for `ring` with `clear: true`
- **THEN** the part has no asset `ring`, `pick` has no value, `bag` holds only `gem`, and the item at the index `0` of `images` has the image `H`, its notes, and no key `candidate`

#### Scenario: A use in a different asset

- **WHEN** an `asset` field of the asset `sheet` names the asset `palette`, and the store gets `remove-asset` for `palette` with `clear: true`
- **THEN** the part has no asset `palette`, the field of `sheet` has no value, and `sheet` keeps its components

#### Scenario: The last item of a list

- **WHEN** the `asset-list` field `outputs` of the entity `generator` holds only `first`, and the store gets `remove-asset` for `first` with `clear: true`
- **THEN** `outputs` holds `[]`

#### Scenario: An owner with no use

- **WHEN** the entity `hero` uses `ring`, the entity `door` does not, and the store gets `remove-asset` for `ring` with `clear: true`
- **THEN** `door` is the same object as before

#### Scenario: An asset with no use

- **WHEN** no field names `gem`, and the store gets `remove-asset` for `gem` with `clear: true`
- **THEN** the store removes `gem`, and each entity and each other asset is the same object as before

#### Scenario: A component reference

- **WHEN** a `component` field of `hero` names a component of the asset `ring`, and the store gets `remove-asset` for `ring` with `clear: true`
- **THEN** the store removes `ring`, and the `component` field keeps its value

#### Scenario: A clear that is not a boolean

- **WHEN** the store gets `remove-asset` with `clear: "yes"`
- **THEN** the store refuses the input with the problem `The payload has no boolean "clear" key` at the path `payload`, `clear`, and the part is the same object as before

### Requirement: The name input and the removal with clear are in the record

Each `set-asset-name` and each `remove-asset` with `clear: true` SHALL be in the record with its source. A replay of the record SHALL give the same part. A rewind to the sequence number before such an input SHALL restore the definitions, the components, the values, and the assets of that time.

#### Scenario: A replay

- **WHEN** a hub with a store applies `set-asset-name` that adds the type `Name` and a component, `set-asset-name` with a new name, and `remove-asset` with `clear: true` of a used asset, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub

#### Scenario: A rewind of a new Name component

- **WHEN** a hub with a store applies `set-asset-name` that adds the type `Name` and a component to `ring`, and then `hub/rewind` to the sequence number before that input
- **THEN** the definitions have no type `Name`, and `ring` has its components of that time

#### Scenario: A rewind of a removal with clear

- **WHEN** a hub with a store applies `remove-asset` for `ring` with `clear: true`, which clears the field `pick` of `hero`, and then `hub/rewind` to the sequence number before that input
- **THEN** the part holds `ring` at its position, and `pick` names `ring` again
