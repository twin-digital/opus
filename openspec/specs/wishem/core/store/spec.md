# wishem/core/store Specification

## Purpose

Defines the store: the model subsystem that holds the definitions and the entities of a model in a construct. It gives the part of the joined state that a renderer and a tool read, and it applies the inputs that change the model. The rules for a correct model belong to `wishem/core/model`.

## Requirements

### Requirement: The store is a model subsystem that holds one model

The store SHALL be a model subsystem of a hub. Its part of the joined state SHALL be one model, with the keys `definitions`, `entities`, and `assets`, in the form of `wishem/core/model`. The store SHALL have the ID `store` unless the code that makes it gives a different ID. The types of its inputs SHALL start with the ID of the store and a slash.

#### Scenario: A hub with a store

- **WHEN** a hub is made with a store that starts from the model of the base workbench
- **THEN** the joined state has the key `store`, and that part holds the component type `AppBar`, the entity of the app bar, and `assets: []`

#### Scenario: A store with a different ID

- **WHEN** a store is made with the ID `product`
- **THEN** its part is under the key `product`, and it applies the input type `product/set-field` and not `store/set-field`

### Requirement: A store starts from a correct model or from an empty model

The code that makes a store SHALL be able to give its first model. The store SHALL refuse to be made from a model that is not correct, with the list of problems. A store that is made with no model SHALL hold a model with no definitions, no entities, and no assets.

#### Scenario: A first model that is not correct

- **WHEN** a store is made from a model in which an entity has a component of a type that is not defined
- **THEN** the store is not made, and the error holds the problem

#### Scenario: No first model

- **WHEN** a store is made with no model
- **THEN** its part has an empty list of definitions, an empty list of entities, and an empty list of assets

### Requirement: An input replaces the model

The input `replace-model` SHALL hold a full model. When that model is correct, it SHALL become the part of the store. When that model is equal to the current part, the part SHALL stay the same object.

#### Scenario: A new title arrives with a full model

- **WHEN** the store gets `replace-model` with a model in which the title of the app bar is `Wishem workbench`
- **THEN** the part holds the title `Wishem workbench`

#### Scenario: An equal model

- **WHEN** the store gets `replace-model` with a model that is equal to its part
- **THEN** the part is the same object as before

### Requirement: An input adds an entity

The input `add-entity` SHALL hold one entity with its ID and its components, and MAY hold an `index`. With no `index`, the store SHALL add the entity at the end of the list of entities. With an `index`, the store SHALL put the entity at that position, and the entities from that position SHALL move one position back. The store SHALL refuse the input when an entity with that ID exists, and when `index` is not an integer from 0 to the number of entities.

#### Scenario: A second entity

- **WHEN** the store holds one entity and gets `add-entity` with a correct entity that has a new ID
- **THEN** the part holds two entities, and the new entity is the last one

#### Scenario: An ID that exists

- **WHEN** the store gets `add-entity` with the ID of an entity that it holds
- **THEN** the store refuses the input with a problem that names the ID

#### Scenario: An entity at the start

- **WHEN** the store holds the entities `a` and `b` and gets `add-entity` with the entity `c` and the `index` 0
- **THEN** the part holds `c`, `a`, and `b` in this order, and `a` and `b` are the same objects as before

#### Scenario: An entity between two entities

- **WHEN** the store holds the entities `a` and `b` and gets `add-entity` with the entity `c` and the `index` 1
- **THEN** the part holds `a`, `c`, and `b` in this order

#### Scenario: An index at the end

- **WHEN** the store holds two entities and gets `add-entity` with a new entity and the `index` 2
- **THEN** the new entity is the last one

#### Scenario: An index that is not correct

- **WHEN** the store holds two entities and gets `add-entity` with the `index` 3, -1, 1.5, or `"1"`
- **THEN** the store refuses the input with a problem at the path `payload`, `index`, and the part is the same object as before

### Requirement: An input removes an entity

The input `remove-entity` SHALL hold the ID of one entity. The store SHALL remove that entity. The store SHALL refuse the input when no entity has that ID, and when a `reference` field or a `reference-list` field of a different entity or of an asset names that entity.

#### Scenario: An entity is removed

- **WHEN** the store holds two entities and gets `remove-entity` with the ID of the first one
- **THEN** the part holds only the second entity

#### Scenario: An ID that does not exist

- **WHEN** the store gets `remove-entity` with an ID that no entity has
- **THEN** the store refuses the input with a problem that names the ID

#### Scenario: An entity that a different entity refers to

- **WHEN** a reference field of the entity `list` names the entity `task`, and the store gets `remove-entity` for `task`
- **THEN** the store refuses the input with a problem that names `list`, the field, and the ID of `task`, and the part is the same object as before

#### Scenario: An entity that refers only to itself

- **WHEN** a reference field of an entity names that same entity, and the store gets `remove-entity` for it
- **THEN** the store removes the entity

#### Scenario: An entity in a list of a different entity

- **WHEN** a `reference-list` field of the entity `deck` holds the ID of `goat`, and the store gets `remove-entity` for `goat`
- **THEN** the store refuses the input with a problem that names `deck`, the field, and the ID of `goat`, and the part is the same object as before

#### Scenario: An entity after its removal from the list

- **WHEN** the store applied `remove-reference` of `goat` from the only list that names `goat`, and then gets `remove-entity` for `goat`
- **THEN** the store removes `goat`

#### Scenario: An entity that an asset refers to

- **WHEN** a reference field of a component of the asset `map` names the entity `room`, and the store gets `remove-entity` for `room`
- **THEN** the store refuses the input with a problem that names `map`, the field, and the ID of `room`, and the part is the same object as before

### Requirement: An input sets a field value

The input `set-field` SHALL hold the ID of a component, the ID of a field, and a value. The store SHALL set that value in the `fields` of that component. The store SHALL refuse the input when no component of the model has that ID, when the field is not a field of the component type of the component, or when the value does not agree with the type of the field. The store SHALL NOT add a component.

#### Scenario: A new title

- **WHEN** the store gets `set-field` for the `title` field of the `AppBar` component of the app bar with the value `Wishem workbench`
- **THEN** the part holds that value, and each other entity is unchanged

#### Scenario: A component that the entity does not have

- **WHEN** an entity has no `AppBar` component, and the store gets `set-field` with a component ID that no component of the model has
- **THEN** the store refuses the input with a problem at the path `payload`, `component` that names the ID, and the part is the same object as before

#### Scenario: A field of a different component type

- **WHEN** the store gets `set-field` with a field ID that is not a field of the component type of the named component
- **THEN** the store refuses the input with a problem that names the field

#### Scenario: A value of an incorrect type

- **WHEN** the store gets `set-field` for a string field with the value `7` as a number
- **THEN** the store refuses the input

#### Scenario: A number and a boolean

- **WHEN** the store gets `set-field` with the value `3` for a number field, and then with `true` for a boolean field
- **THEN** the part holds `3` and `true`

#### Scenario: A reference to an entity that does not exist

- **WHEN** the store gets `set-field` for a reference field with an entity ID that no entity has
- **THEN** the store refuses the input with a problem that names the ID, and the part is the same object as before

#### Scenario: Two components of one type

- **WHEN** an entity has two `Color` components, and the store gets `set-field` for the color of the second component with the value `#15803d`
- **THEN** the second component holds `#15803d`, and the first component is the same object as before

#### Scenario: A payload in the earlier form

- **WHEN** the store gets `set-field` with the keys `entity`, `componentType`, `field`, and `value`, and no key `component`
- **THEN** the store refuses the input with a problem at the path `payload`, `component`

### Requirement: The store refuses an input that makes the model incorrect

The store SHALL apply an input only when the model after the input is correct by the rules of `wishem/core/model`. It SHALL refuse each other input, and each input whose payload does not have the correct form, with a list of problems. Each problem SHALL have a message and the place of the fault. After a refusal, the part of the store SHALL be the same object as before, and the record of the hub SHALL NOT hold the input.

#### Scenario: A payload with no entity

- **WHEN** an input subsystem sends `store/add-entity` with an empty payload
- **THEN** the result of the hub is a rejection with the reason `invalid` and one problem or more, and the part of the store is the same object as before

#### Scenario: A full model that is not correct

- **WHEN** an input subsystem sends `store/replace-model` with a model in which two component types have one ID
- **THEN** the result is a rejection with the reason `invalid`, the problems name the ID, and the store keeps its model

### Requirement: The part of the store does not change in place

Each part that the store gives SHALL be frozen, with each value in it. After an input that the store applies, the earlier part SHALL be unchanged, and an entity or an asset that the input did not change SHALL be the same object in the new part, except after `replace-model`.

#### Scenario: A reader keeps the earlier part

- **WHEN** a reader keeps the part, and then the store applies `set-field` on one of two entities
- **THEN** the earlier part still holds the earlier value, and the other entity is the same object in the two parts

#### Scenario: An input of an entity keeps the assets

- **WHEN** the store holds an asset, and applies `set-field` on an entity
- **THEN** the asset is the same object in the two parts, and the list of assets is the same object

#### Scenario: An input of an asset keeps the entities

- **WHEN** the store holds two assets, and applies `set-field` on a component of the first asset
- **THEN** the second asset and each entity are the same objects in the two parts

### Requirement: The same inputs give the same model

Two stores that start from equal models and get the same inputs in the same order SHALL hold equal models. For a store with a byte index, the two byte indexes SHALL also start from equal parts and get the same inputs. The store SHALL make no ID and SHALL read no clock and no random value.

#### Scenario: Two hubs with the same record

- **WHEN** the inputs of the record of one hub are sent in order to a second hub that has a store with an equal first model
- **THEN** the store parts of the two hubs are equal

#### Scenario: Two hubs with a byte index and the same record

- **WHEN** a hub has a byte index and a store with that byte index, and its record holds `bytes/add` and `store/set-field` inputs, and a second hub with equal first parts replays that record
- **THEN** the parts of the stores and the parts of the byte indexes of the two hubs are equal

### Requirement: The store runs with no Node.js API

The store and the validation of a model SHALL run in a web browser and in Node.js. They SHALL NOT read a file, open a port, or use an API that only Node.js has.

#### Scenario: The store in a process with no file system

- **WHEN** a hub with a store is made from model data in an environment that has no file system
- **THEN** the store gives its part and applies inputs

### Requirement: The checks of the repository keep Node.js APIs out of the core package

The source code of the package `@thrashplay/wishem-core`, without its test files, SHALL NOT import a Node.js module and SHALL NOT use a Node.js global. A check that runs in the pull request checks of the repository SHALL fail when the source code breaks this rule. A test file of the package MAY use a Node.js API.

#### Scenario: An import of a Node.js module with the node prefix

- **WHEN** a source file of the package has `import { readFileSync } from 'node:fs'`
- **THEN** the check fails and names the file

#### Scenario: An import of a Node.js module with no prefix

- **WHEN** a source file of the package has `import { join } from 'path'`
- **THEN** the check fails and names the file

#### Scenario: A Node.js global

- **WHEN** a source file of the package uses `process.env` or `Buffer`
- **THEN** the check fails and names the file

#### Scenario: A test file

- **WHEN** a test file of the package imports `node:fs`
- **THEN** the check passes

### Requirement: A value that does not change keeps the part

When `set-field` holds the value that the field holds now, the store SHALL accept the input and SHALL give the same part object. Two values SHALL be the same when they have the same JSON type and the same JSON value. Two lists SHALL be the same when they hold the same items in the same order.

#### Scenario: The same value

- **WHEN** the store gets `set-field` with the value that the field holds, for a field of each of the five types
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: A number and its text

- **WHEN** a number field holds `3`, and the store gets `set-field` with the value `"3"`
- **THEN** the store refuses the input, and the part is the same object as before

#### Scenario: An equal list in a new object

- **WHEN** a `reference-list` field holds the IDs of `goat` and `owl`, and the store gets `set-field` with a new list of the IDs of `goat` and `owl`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: The same IDs in a different order

- **WHEN** a `reference-list` field holds the IDs of `goat` and `owl`, and the store gets `set-field` with the IDs of `owl` and `goat`
- **THEN** the part holds the IDs of `owl` and `goat` in that order

### Requirement: An input clears a field value

The input `clear-field` SHALL hold the ID of a component and the ID of a field. The store SHALL remove the value of that field from the `fields` of that component. The component SHALL stay in the entity, also when it then holds no value. Each other value SHALL stay. The store SHALL refuse the input when no component of the model has that ID, or when the field is not a field of the component type of the component.

#### Scenario: A count is cleared

- **WHEN** the sample entity has the count `0`, and the store gets `clear-field` for the field `count` of its `Counter` component
- **THEN** the `Counter` component of the entity holds no key `count`, the entity still has the `Counter` component, and its `Color` component is the same object as before

#### Scenario: The last value of a component

- **WHEN** a component holds one value, and the store gets `clear-field` for that field
- **THEN** the entity has that component with no value, and the model is correct

#### Scenario: A reference is cleared before the removal of its entity

- **WHEN** a reference field of the entity `list` names the entity `task`, the store gets `clear-field` for that field, and then `remove-entity` for `task`
- **THEN** the store accepts the two inputs, and the part holds only `list`

#### Scenario: An entity that does not exist

- **WHEN** the store removed an entity, and then gets `clear-field` with the ID of a component of that entity
- **THEN** the store refuses the input with a problem at the path `payload`, `component` that names the ID, and the part is the same object as before

#### Scenario: A component type that is not defined

- **WHEN** the store gets `clear-field` with the keys `entity` and `componentType` of the earlier form, and no string `component` key
- **THEN** the store refuses the input with a problem at the path `payload`, `component`

#### Scenario: A field of a different component type

- **WHEN** the store gets `clear-field` with a field ID that is not a field of the component type of the named component
- **THEN** the store refuses the input with a problem at the path `payload`, `field` that names the field

#### Scenario: A payload with a missing key

- **WHEN** the store gets `clear-field` with a payload that has no string `field` key
- **THEN** the store refuses the input with a problem at the path `payload`, `field`

#### Scenario: A rewind restores the value

- **WHEN** a hub with a store applies `clear-field` for the count, and then `hub/rewind` to the sequence number before that input
- **THEN** the part holds the count again, and it is equal to the part before the `clear-field`

### Requirement: A clear of a value that does not exist keeps the part

When the component has no value for the field, the store SHALL accept `clear-field` and SHALL give the same part object. When no component has the ID, the store SHALL refuse the input and SHALL NOT add a component.

#### Scenario: A field with no value

- **WHEN** the store gets `clear-field` for a field that has no value
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: A component that the entity does not have

- **WHEN** an entity has no `AppBar` component, and the store gets `clear-field` with a component ID that no component of the model has
- **THEN** the store refuses the input, the part is the same object as before, and the entity has no `AppBar` component

#### Scenario: A component with no value

- **WHEN** a component has an empty `fields` record, and the store gets `clear-field` for a field of its component type
- **THEN** the hub accepts the input, the part is the same object as before, and the component still has an empty `fields` record

#### Scenario: Two clears

- **WHEN** the store gets `clear-field` for the count two times
- **THEN** the hub accepts the two inputs, and the part after the second input is the same object as the part after the first input

### Requirement: An input adds a reference to a list

The input `add-reference` SHALL hold the ID of a component, the ID of a `reference-list` or `asset-list` field of the component type of that component, and the ID `reference` of an entity or, for an `asset-list` field, of an asset. The store SHALL add `reference` at the end of the list. When the field has no value, the store SHALL set the list with that one ID. When the list holds `reference`, the store SHALL accept the input and SHALL give the same part object.

#### Scenario: A third card

- **WHEN** the `cards` field of `deck` holds the IDs of `goat` and `owl`, and the store gets `add-reference` with the ID of `wolf`
- **THEN** the field holds the IDs of `goat`, `owl`, and `wolf` in that order, and each other entity is the same object as before

#### Scenario: A field with no value

- **WHEN** the component of `deck` omits the `cards` field, and the store gets `add-reference` with the ID of `goat`
- **THEN** the field holds the list of the one ID of `goat`

#### Scenario: An ID that the list holds

- **WHEN** the `cards` field of `deck` holds the ID of `goat`, and the store gets `add-reference` with the ID of `goat`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: A second candidate

- **WHEN** the `asset-list` field `outputs` of `generator` holds the ID of the asset `first`, and the store gets `add-reference` with the ID of the asset `second`
- **THEN** the field holds the IDs of `first` and `second` in that order, and each asset is the same object as before

#### Scenario: An asset with no required component

- **WHEN** the field `outputs` requires `Image`, and the store gets `add-reference` with the ID of an asset that has no `Image` component
- **THEN** the store refuses the input with a problem that names the field, the asset, and the label `Image`, and the part is the same object as before

### Requirement: An input removes a reference from a list

The input `remove-reference` SHALL hold the same keys as `add-reference`. The store SHALL remove `reference` from the list, and SHALL keep the order of the other items. A list with no item after the removal SHALL stay as `[]`. When the list does not hold `reference`, or the field has no value, the store SHALL accept the input and SHALL give the same part object.

#### Scenario: A card is removed

- **WHEN** the `cards` field of `deck` holds the IDs of `goat`, `owl`, and `wolf`, and the store gets `remove-reference` with the ID of `owl`
- **THEN** the field holds the IDs of `goat` and `wolf` in that order

#### Scenario: The last card is removed

- **WHEN** the `cards` field of `deck` holds only the ID of `goat`, and the store gets `remove-reference` with the ID of `goat`
- **THEN** the field holds `[]`

#### Scenario: An ID that the list does not hold

- **WHEN** the `cards` field of `deck` does not hold the ID of `wolf`, and the store gets `remove-reference` with the ID of `wolf`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: A candidate is removed from the list

- **WHEN** the `asset-list` field `outputs` holds the IDs of the assets `first`, `second`, and `third`, and the store gets `remove-reference` with the ID of `second`
- **THEN** the field holds the IDs of `first` and `third` in that order, and the asset `second` is still in the model

### Requirement: The store refuses a list input that it cannot apply

The store SHALL refuse `add-reference` and `remove-reference` when a key of the payload is not a string, when no component of the model has the ID `component`, when the field is not a field of the component type of the component, or when the field does not have the type `reference-list` or `asset-list`. The store SHALL refuse `add-reference` when no entity (asset for `asset-list`) has the ID `reference`. Each problem SHALL name the key of the payload or the place in the model.

#### Scenario: A field of a different type

- **WHEN** the store gets `add-reference` for the `string` field `name` of `deck`
- **THEN** the store refuses the input with a problem that names the field and the types `reference-list` and `asset-list`, and the part is the same object as before

#### Scenario: An ID that no entity has

- **WHEN** the store gets `add-reference` with the ID `e_00000000-0000-4000-8000-000000000000`, and no entity has that ID
- **THEN** the store refuses the input with a problem that names the ID, and the part is the same object as before

#### Scenario: A payload with no reference

- **WHEN** an input subsystem sends `store/remove-reference` with a payload that has no `reference` key
- **THEN** the result of the hub is a rejection with the reason `invalid` and a problem whose path is `payload` and `reference`

#### Scenario: A component that does not exist

- **WHEN** the store gets `remove-reference` with a component ID that no component of the model has
- **THEN** the store refuses the input with a problem at the path `payload`, `component` that names the ID

#### Scenario: An ID that no asset has

- **WHEN** the store gets `add-reference` for an `asset-list` field with the ID `a_00000000-0000-4000-8000-000000000000`, and no asset has that ID
- **THEN** the store refuses the input with the problem `No asset has the ID "a_00000000-0000-4000-8000-000000000000"` at the path `payload`, `reference`, and the part is the same object as before

#### Scenario: An entity ID for a list of assets

- **WHEN** the store gets `add-reference` for an `asset-list` field with the ID of an entity
- **THEN** the store refuses the input with a problem at the path `payload`, `reference`, and the part is the same object as before

### Requirement: An input sets the flag enabled of an entity

The input `set-entity-enabled` SHALL hold the ID of an entity and `enabled`, a boolean. The store SHALL set the flag `enabled` of that entity. The flags of its components SHALL NOT change. When the entity already has that value, the store SHALL accept the input and SHALL give the same part object. The store SHALL refuse the input when no entity has the ID, or when `enabled` is not a boolean.

#### Scenario: An entity is disabled

- **WHEN** the store holds the sample entity with `enabled: true`, and gets `set-entity-enabled` with its ID and `false`
- **THEN** the part holds the sample entity with `enabled: false`, each of its components keeps `enabled: true`, and its fields do not change

#### Scenario: The same value

- **WHEN** an entity has `enabled: true`, and the store gets `set-entity-enabled` with `true`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: An entity that does not exist

- **WHEN** the store gets `set-entity-enabled` with an ID that no entity has
- **THEN** the store refuses the input with a problem at the path `payload`, `entity` that names the ID

#### Scenario: A value that is not a boolean

- **WHEN** the store gets `set-entity-enabled` with `enabled: "false"`
- **THEN** the store refuses the input with a problem at the path `payload`, `enabled`, and the part is the same object as before

#### Scenario: A rewind restores the flag

- **WHEN** a hub with a store applies `set-entity-enabled` with `false`, and then `hub/rewind` to the sequence number before that input
- **THEN** the entity has `enabled: true` again

### Requirement: An input sets the flag enabled of a component

The input `set-component-enabled` SHALL hold the ID of a component and `enabled`, a boolean. The store SHALL set the flag `enabled` of that component. Each other component SHALL be the same object as before. When the component already has that value, the store SHALL accept the input and SHALL give the same part object. The store SHALL refuse the input when no component of the model has the ID, or when `enabled` is not a boolean.

#### Scenario: One of two components of one type is disabled

- **WHEN** an entity has two `Color` components, and the store gets `set-component-enabled` with the ID of the second one and `false`
- **THEN** the second component has `enabled: false`, the first component is the same object as before, and the entity keeps `enabled: true`

#### Scenario: The same value

- **WHEN** a component has `enabled: false`, and the store gets `set-component-enabled` with `false`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: A component that does not exist

- **WHEN** the store gets `set-component-enabled` with an ID that no component of the model has
- **THEN** the store refuses the input with a problem at the path `payload`, `component` that names the ID

#### Scenario: A change of the flag is in the record

- **WHEN** an input subsystem sends `store/set-component-enabled`, and the hub applies it
- **THEN** the record of the hub holds the input with its source, and a replay of the record gives the same part

### Requirement: A new entity has components with new IDs and flags

The store SHALL refuse `add-entity` when a component of the model has the ID of one of the components of the new entity. An entity or a component of `add-entity` with no `enabled` SHALL be added with `enabled: true`.

#### Scenario: A component ID that exists

- **WHEN** the store gets `add-entity` with a new entity whose component has the ID of a component of a different entity
- **THEN** the store refuses the input with a problem that names the ID, and the part is the same object as before

#### Scenario: An entity with no flag

- **WHEN** the store gets `add-entity` with an entity and a component that have no `enabled` key
- **THEN** the part holds the entity and the component with `enabled: true`

### Requirement: An input adds an asset

The input `add-asset` SHALL hold one asset with its ID and its components, and MAY hold an `index`. With no `index`, the store SHALL add the asset at the end of the list of assets. With an `index`, the store SHALL put the asset at that position. The store SHALL refuse the input when an asset with that ID exists, when `index` is not an integer from 0 to the number of assets, and when the model after it is not correct.

#### Scenario: A first asset

- **WHEN** the store holds the sample entity, the component type `Image`, and no asset, and gets `add-asset` with an asset that has one `Image` component with a correct hash
- **THEN** the part holds one asset with `enabled: true`, and each entity is the same object as before

#### Scenario: An asset at the start

- **WHEN** the store holds the assets `a` and `b` and gets `add-asset` with the asset `c` and the `index` 0
- **THEN** the part holds `c`, `a`, and `b` in this order, and `a` and `b` are the same objects as before

#### Scenario: An ID that exists

- **WHEN** the store gets `add-asset` with the ID of an asset that it holds
- **THEN** the store refuses the input with the problem `An asset has the ID "<ID>"` at the path `payload`, `asset`, `id`, and the part is the same object as before

#### Scenario: An index that is not correct

- **WHEN** the store holds two assets and gets `add-asset` with the `index` 3, -1, 1.5, or `"1"`
- **THEN** the store refuses the input with a problem at the path `payload`, `index`, and the part is the same object as before

#### Scenario: A payload with no asset

- **WHEN** the store gets `add-asset` with an empty payload
- **THEN** the store refuses the input with the problem `The payload has no "asset" object` at the path `payload`, `asset`

#### Scenario: A value that is not correct

- **WHEN** the store gets `add-asset` with an asset whose `bytes` field holds `"abc"`
- **THEN** the store refuses the input with a problem that names the field, and the part is the same object as before

### Requirement: A new asset has components with new IDs and flags

The store SHALL refuse `add-asset` when a component of an entity or of an asset of the model has the ID of one of the components of the new asset. An asset or a component of `add-asset` with no `enabled` SHALL be added with `enabled: true`.

#### Scenario: The ID of a component of an entity

- **WHEN** the store gets `add-asset` with an asset whose component has the ID of the `Counter` component of the sample entity
- **THEN** the store refuses the input with the problem `A component has the ID "c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73"` at the path `payload`, `asset`, `components`, `0`, `id`, and the part is the same object as before

#### Scenario: An asset with no flag

- **WHEN** the store gets `add-asset` with an asset and a component that have no `enabled` key
- **THEN** the part holds the asset and the component with `enabled: true`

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

### Requirement: An input sets the flag enabled of an asset

The input `set-asset-enabled` SHALL hold the ID of an asset and `enabled`, a boolean. The store SHALL set the flag `enabled` of that asset. The flags of its components SHALL NOT change. When the asset already has that value, the store SHALL accept the input and SHALL give the same part object. The store SHALL refuse the input when no asset has the ID, or when `enabled` is not a boolean.

#### Scenario: An asset is disabled

- **WHEN** the store holds an asset with `enabled: true`, and gets `set-asset-enabled` with its ID and `false`
- **THEN** the part holds the asset with `enabled: false`, and each of its components keeps `enabled: true`

#### Scenario: The same value

- **WHEN** an asset has `enabled: true`, and the store gets `set-asset-enabled` with `true`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: An asset that does not exist

- **WHEN** the store gets `set-asset-enabled` with an ID that no asset has
- **THEN** the store refuses the input with the problem `No asset has the ID "<ID>"` at the path `payload`, `asset`

#### Scenario: A value that is not a boolean

- **WHEN** the store gets `set-asset-enabled` with `enabled: "false"`
- **THEN** the store refuses the input with a problem at the path `payload`, `enabled`, and the part is the same object as before

### Requirement: The inputs of a component apply to a component of an asset

The inputs `set-field`, `clear-field`, `add-reference`, `remove-reference`, and `set-component-enabled` SHALL find the component by its ID in the entities and in the assets. For a component of an asset, each rule of the input for a component of an entity SHALL apply. Each entity and each other asset SHALL be the same object as before.

#### Scenario: A new hash

- **WHEN** the `Image` component of an asset holds the hash `H1`, and the store gets `set-field` for its `bytes` field with the hash `H2`
- **THEN** the component holds `H2`, and each entity is the same object as before

#### Scenario: A use of a different asset

- **WHEN** an `asset` field of an entity names the asset `ring`, and the store gets `set-field` for that field with the ID of the asset `gem`
- **THEN** the field names `gem`

#### Scenario: An asset that does not have the required component type

- **WHEN** an `asset` field requires the component type `Image`, and the store gets `set-field` for that field with the ID of an asset that has no `Image` component
- **THEN** the store refuses the input with a problem that names the field and the label `Image`, and the part is the same object as before

#### Scenario: A clear of a hash

- **WHEN** the store gets `clear-field` for the `bytes` field of the `Image` component of an asset
- **THEN** the component holds no value for that field, and the asset keeps the component

#### Scenario: A disabled component of an asset

- **WHEN** the store gets `set-component-enabled` with the ID of the `Image` component of an asset and `false`
- **THEN** the component has `enabled: false`, and the asset keeps `enabled: true`

#### Scenario: A reference list of an asset

- **WHEN** a component of an asset has a `reference-list` field, and the store gets `add-reference` for it with the ID of the sample entity
- **THEN** the list holds the ID of the sample entity

### Requirement: The inputs of the assets are in the record

Each input of `add-asset`, `remove-asset`, and `set-asset-enabled`, and each component input for a component of an asset, SHALL be in the record with its source. A replay of the record SHALL give the same part. A rewind SHALL restore the assets of the target.

#### Scenario: A replay

- **WHEN** a hub with a store applies `add-asset`, `set-field` of the hash of the asset from `H1` to `H2`, `set-asset-enabled` with `false`, and `remove-asset` of a second asset, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub

#### Scenario: A rewind restores a hash

- **WHEN** a hub with a store applies `set-field` of the hash of an asset from `H1` to `H2`, and then `hub/rewind` to the sequence number before that input
- **THEN** the asset holds `H1` again

#### Scenario: A rewind restores a removed asset

- **WHEN** a hub with a store applies `remove-asset` of the asset `ring`, and then `hub/rewind` to the sequence number before that input
- **THEN** the part holds `ring` again, at its position and with its components

#### Scenario: A rewind restores the flag of an asset

- **WHEN** a hub with a store applies `set-asset-enabled` with `false`, and then `hub/rewind` to the sequence number before that input
- **THEN** the asset has `enabled: true` again

### Requirement: A link carries the assets of a store

A client of a link to a hub with a store SHALL get the assets of the store in the part of its `welcome` message, and the changes of the part `store` (the whole part or a patch) after each input that changes an asset. An input that a client of a link sends SHALL be able to add, change, and remove an asset.

#### Scenario: The welcome message

- **WHEN** a client connects to the link of a hub whose store holds one asset
- **THEN** the part `store` of the `welcome` message holds that asset with its components

#### Scenario: An input through the link

- **WHEN** a client of the link sends `store/add-asset`
- **THEN** the result is accepted, and the `applied` message holds the changes of the part `store` with the new asset: the whole part or a patch

### Requirement: An input adds a component type

The input `add-component-type` SHALL hold `componentType`, a definition with an ID, a label, and fields, and an optional `index`, an integer from 0 to the number of definitions. The store SHALL put the definition at that position, or at the end when there is no `index`. The store SHALL refuse the input when the model after it is not correct, for example when a component type of the model has the ID.

#### Scenario: A component type with two fields

- **WHEN** the store holds the sample product and gets `add-component-type` with the label `Flicker` and the fields `rate` of type `number` and `on` of type `boolean`
- **THEN** the part holds five definitions, the last one is `Flicker` with its two fields in that order, and the list of the entities and the list of the assets are the same objects as before

#### Scenario: An ID that exists

- **WHEN** the store gets `add-component-type` with the ID of the component type `Color`
- **THEN** the store refuses the input with a problem that names the ID, and the part is the same object as before

#### Scenario: A position that is not correct

- **WHEN** the store holds two definitions and gets `add-component-type` with `index: 3`
- **THEN** the store refuses the input with a problem at the path `payload`, `index`

### Requirement: An input removes a component type

The input `remove-component-type` SHALL hold `componentType`, the ID of a component type. The store SHALL remove that definition. The store SHALL refuse the input when no component type has the ID, when a component of an entity or of an asset has that type, and when the model after it is not correct. Each problem for a component of an entity or of an asset SHALL name the component, in the order of the entities and then of the assets.

#### Scenario: A component type with no component

- **WHEN** the store holds the component type `Flicker` and no component of that type, and gets `remove-component-type` with its ID
- **THEN** the part holds no definition with that ID

#### Scenario: A component type that a component has

- **WHEN** the store gets `remove-component-type` with the ID of `Color`, and the sample entity has a `Color` component
- **THEN** the store refuses the input with the problem `The component type "Color" cannot be removed, because the component "c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94" has that type` at the path `payload`, `componentType`, and the part is the same object as before

#### Scenario: An ID that does not exist

- **WHEN** the store gets `remove-component-type` with an ID that no component type has
- **THEN** the store refuses the input with the problem `No component type has the ID "<ID>"` at the path `payload`, `componentType`

#### Scenario: A component type that a field requires

- **WHEN** the store holds the component type `Image` with no component, and an `asset` field of a different component type has `requires` with the ID of `Image`, and the store gets `remove-component-type` with the ID of `Image`
- **THEN** the store refuses the input with the problem of the validation that names the field and the ID of `Image`, and the part is the same object as before

#### Scenario: A component type that only an asset has

- **WHEN** the store gets `remove-component-type` with the ID of `Image`, and only the asset `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f` has an `Image` component, `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`
- **THEN** the store refuses the input with the problem `The component type "Image" cannot be removed, because the component "c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a" has that type` at the path `payload`, `componentType`, and the part is the same object as before

#### Scenario: A component type that an entity and an asset have

- **WHEN** an entity has a `Color` component `K1`, an asset has a `Color` component `K2`, and the store gets `remove-component-type` with the ID of `Color`
- **THEN** the store refuses the input with two problems in this order: the problem for `K1` and then the problem for `K2`, each at the path `payload`, `componentType`

### Requirement: An input adds a field to a component type

The input `add-field` SHALL hold `componentType`, the ID of a component type, `field`, a field with an ID, a label, and a field type, and an optional `index`, an integer from 0 to the number of fields of the type. The store SHALL put the field at that position, or at the end when there is no `index`. No value of a component SHALL change. The store SHALL refuse the input when no component type has the ID, and when the model after it is not correct.

#### Scenario: A new field

- **WHEN** the store gets `add-field` for `Color` with the field `alpha` of type `number`
- **THEN** the definition of `Color` has the fields `color` and `alpha` in that order, and the `Color` component has no value for `alpha`

#### Scenario: A field ID that the type has

- **WHEN** the store gets `add-field` for `Color` with the ID of the field `color`
- **THEN** the store refuses the input with a problem that names the ID, and the part is the same object as before

#### Scenario: A component type that does not exist

- **WHEN** the store gets `add-field` with an ID that no component type has
- **THEN** the store refuses the input with the problem `No component type has the ID "<ID>"` at the path `payload`, `componentType`

#### Scenario: A bytes field

- **WHEN** the store gets `add-field` for `Color` with the field `picture` of type `bytes` and `accept: ["image/*"]`
- **THEN** the definition of `Color` has the field `picture` with `accept: ["image/*"]`

#### Scenario: A bytes field with no accept

- **WHEN** the store gets `add-field` with a field of type `bytes` and no `accept`
- **THEN** the store refuses the input with the problem of the validation that names the field and `accept`, and the part is the same object as before

### Requirement: An input removes a field from a component type

The input `remove-field` SHALL hold `componentType` and `field`, the IDs of a component type and of one of its fields. The store SHALL remove the field from the definition, and its value from each component of that type of an entity and of an asset, in one step. Each entity and each asset with no value of that field SHALL be the same object as before. The store SHALL refuse the input when the type or the field does not exist, and when the model after it is not correct.

#### Scenario: A field with a value

- **WHEN** the store gets `remove-field` for `Color` with the field `color`, and the `Color` component has a value for `color`
- **THEN** the definition of `Color` has no field, the `Color` component has no value, and the `Counter` component is the same object as before

#### Scenario: A rewind restores the field and its value

- **WHEN** a hub with a store applies `remove-field` for `color`, and then `hub/rewind` to the sequence number before that input
- **THEN** the definition of `Color` has the field `color` again, and the `Color` component has the value `#1d4ed8` again

#### Scenario: A field that does not exist

- **WHEN** the store gets `remove-field` for `Color` with an ID that is not a field of `Color`
- **THEN** the store refuses the input with the problem `The component type "Color" has no field with the ID "<ID>"` at the path `payload`, `field`

#### Scenario: A field with a value in an asset

- **WHEN** the `Image` component of an asset holds the hash `H1`, and the store gets `remove-field` for `Image` with the field `bytes`
- **THEN** the definition of `Image` has no field `bytes`, the `Image` component of the asset has no value, the list of the entities is the same object as before, and each other asset is the same object as before

#### Scenario: A rewind restores the hash

- **WHEN** the `Image` component of an asset holds the hash `H1`, and a hub with a store applies `set-field` that gives that component the hash `H2`, and then `remove-field` for the field `bytes` of `Image`, and then `hub/rewind` to the sequence number of the `set-field`
- **THEN** the definition of `Image` has the field `bytes` again, and the `Image` component of the asset holds `H2` again, not `H1`

### Requirement: An input adds a component to an entity

The input `add-component` SHALL hold `entity` or `asset` (the ID of an entity or of an asset, not both), `component` (an ID, a type, and fields), and an optional `index` from 0 to the number of components of the owner. The store SHALL put the component at that position, or at the end. A component with no `enabled` SHALL get `enabled: true`. The store SHALL refuse the input when no owner has the ID, when a component has the new ID, and when the model after it is not correct.

#### Scenario: A second component of one type

- **WHEN** the store gets `add-component` for the sample entity with a new `Color` component and no `index`
- **THEN** the sample entity has three components, the last one is the new `Color` component with `enabled: true`, and the other entities and the list of the assets are the same objects as before

#### Scenario: A component ID that exists

- **WHEN** the store gets `add-component` with a component that has the ID of the `Counter` component
- **THEN** the store refuses the input with the problem `A component has the ID "c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73"` at the path `payload`, `component`, `id`, and the part is the same object as before

#### Scenario: An entity that does not exist

- **WHEN** the store gets `add-component` with an entity ID that no entity has
- **THEN** the store refuses the input with the problem `No entity has the ID "<ID>"` at the path `payload`, `entity`

#### Scenario: A component type that does not exist

- **WHEN** the store gets `add-component` with a component whose type is not defined
- **THEN** the store refuses the input with a problem that names the type

#### Scenario: A second component of an asset

- **WHEN** the store gets `add-component` with the ID of an asset that has an `Image` component, a new `Image` component, and no `index`
- **THEN** the asset has two components, the last one is the new component with `enabled: true`, and the list of the entities and each other asset are the same objects as before

#### Scenario: A component at the first position of an asset

- **WHEN** the store gets `add-component` with the ID of an asset that has one component, a new component, and `index: 0`
- **THEN** the new component is the first component of the asset

#### Scenario: An asset that does not exist

- **WHEN** the store gets `add-component` with an asset ID that no asset has
- **THEN** the store refuses the input with the problem `No asset has the ID "<ID>"` at the path `payload`, `asset`

#### Scenario: Two owners

- **WHEN** the store gets `add-component` with the keys `entity` and `asset`
- **THEN** the store refuses the input with the problem `The payload has the keys "entity" and "asset", and only one of them is allowed` at the path `payload`, and the part is the same object as before

### Requirement: An input removes a component

The input `remove-component` SHALL hold `component`, the ID of a component of an entity or of an asset. The store SHALL remove that component from its entity or its asset. The other components of the entity or the asset SHALL keep their order. The store SHALL refuse the input when no component of an entity and no component of an asset has the ID, and when the model after it is not correct.

#### Scenario: A component is removed

- **WHEN** the store gets `remove-component` with the ID of the `Counter` component of the sample entity
- **THEN** the sample entity has only its `Color` component

#### Scenario: A rewind restores the component

- **WHEN** a hub with a store applies `remove-component` for the `Counter` component with the count 3, and then `hub/rewind` to the sequence number before that input
- **THEN** the sample entity has the `Counter` component again at the first position, with the count 3

#### Scenario: A component that does not exist

- **WHEN** the store gets `remove-component` with an ID that no component of an entity and no component of an asset has
- **THEN** the store refuses the input with the problem `No component has the ID "<ID>"` at the path `payload`, `component`

#### Scenario: A component of an asset

- **WHEN** an asset has the components `Image` and `Pivot`, and the store gets `remove-component` with the ID of `Image`
- **THEN** the asset has only its `Pivot` component, and the list of the entities and each other asset are the same objects as before

#### Scenario: A rewind restores the component of an asset

- **WHEN** the `Image` component at the first position of an asset holds `H1`, the asset has a second component, and a hub with a store applies `set-field` that gives the `Image` component the hash `H2`, and then `remove-component` for the `Image` component, and then `hub/rewind` to the sequence number of the `set-field`
- **THEN** the asset has the `Image` component again at the first position, with the hash `H2`, followed by its second component

#### Scenario: A component that a use requires

- **WHEN** an `asset` field `image` of a `Sprite` component of an entity requires the component type `Image` and names an asset, and the store gets `remove-component` with the ID of the only `Image` component of that asset
- **THEN** the store refuses the input with the problem `Entity <entity ID> has the field "image" of "Sprite", which refers to the asset "<asset ID>", which has no component of the type "Image"` at the path of the field of the use, and the part is the same object as before

### Requirement: The new inputs are in the record

Each input of `add-component-type`, `remove-component-type`, `add-field`, `remove-field`, `add-component`, and `remove-component` SHALL be in the record with its source, and a replay of the record SHALL give the same part.

#### Scenario: A replay

- **WHEN** a hub with a store applies one input of each of the six types, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub

### Requirement: A store can check each hash against a byte index

The code that makes a store MAY give the ID of a byte index. The code that makes the hub SHALL put the byte index earlier than the store, so that the store reads the new part of the byte index of the same input. When the joined state has no part with that ID, the store SHALL refuse each input. A store with no byte index SHALL NOT check that a hash has bytes.

#### Scenario: A store with no byte index

- **WHEN** a store with no byte index applies `set-field` that sets a `bytes` field to a content hash that no byte index holds
- **THEN** the input is accepted

#### Scenario: A byte index that the joined state does not have

- **WHEN** a store is made with the byte index `bytes`, the hub has no model subsystem `bytes`, and an input subsystem sends `store/set-field` for a `number` field
- **THEN** the input is refused with the reason `invalid`, and the problem names the byte index `bytes`

### Requirement: A store with a byte index refuses a hash that has no entry

A store with a byte index SHALL refuse each input after which a `bytes` value of an entity or of an asset names a hash that the part of the byte index does not hold. The problem SHALL name the entity or the asset, the field, the component type, and the hash, and SHALL have the path of the value.

#### Scenario: A new hash with no entry

- **WHEN** the byte index holds `H1`, and an input subsystem sends `store/set-field` that sets the `bytes` field of an asset from `H1` to `H2`, which the byte index does not hold
- **THEN** the input is refused with the reason `invalid`, the problem names the asset, the field `bytes` of `Image`, and `H2`, and the part does not change

#### Scenario: An entry, then the hash

- **WHEN** an input subsystem sends `bytes/add` for `H2`, and then `store/set-field` that sets the `bytes` field of an asset to `H2`
- **THEN** the two inputs are accepted, in this order

#### Scenario: A replace-model with a hash that has no entry

- **WHEN** an input subsystem sends `store/replace-model` with a model in which a component of an entity has a `bytes` value with no entry
- **THEN** the input is refused, and the problem has a path that starts with `entities`

#### Scenario: An input of a different value

- **WHEN** the store holds an asset with the hash `H1`, the byte index holds `H1`, and an input subsystem sends `store/set-field` for a `string` field of an entity
- **THEN** the input is accepted

### Requirement: A store with a byte index refuses a media type that the field does not accept

A store with a byte index SHALL refuse each input after which a `bytes` value names bytes whose media type the `accept` list of its field does not accept. The problem SHALL name the entity or the asset, the field, the hash, the media type, and the list `accept`.

#### Scenario: Audio in an image field

- **WHEN** the byte index holds `H3` with the media type `audio/wav`, and an input subsystem sends `store/set-field` that sets a `bytes` field with `accept` `["image/*"]` to `H3`
- **THEN** the input is refused, and the problem names `audio/wav` and `image/*`

#### Scenario: A PNG in an image field

- **WHEN** the byte index holds `H2` with the media type `image/png`, and the field has `accept` `["image/*"]`
- **THEN** a `store/set-field` that sets the field to `H2` is accepted

### Requirement: A rewind keeps the store and its byte index together

A rewind SHALL return the store and its byte index to their parts at the same target. A rewind to a target after an `add` and before the input that used its hash SHALL give a correct part of the store.

#### Scenario: An undo of a new version

- **WHEN** the byte index holds `H1`, an input subsystem sends `bytes/add` for `H2`, then `store/set-field` that changes the `bytes` field of an asset from `H1` to `H2`, and then `hub/rewind` with the sequence number of the `bytes/add`
- **THEN** the part of the store holds `H1`, and the part of the byte index holds `H1` and `H2`

### Requirement: The store accepts a reference that is not valid

The store SHALL accept an input after which a `component` value is a reference that is not valid, and the part SHALL hold the value. The store SHALL refuse an input after which a `component` value does not have the form of a component ID, with the problem of the validation.

#### Scenario: A value that names no component

- **WHEN** a `set-field` input sets a `component` field to `c_00000000-0000-4000-8000-000000000000`, and no component has that ID
- **THEN** the store accepts the input, and the part holds the value

#### Scenario: A value of the wrong form

- **WHEN** a `set-field` input sets a `component` field to `e_99969ed3-f499-4dbb-bf6d-958db4542884`
- **THEN** the store refuses the input, and the problem names the field and the prefix `c_`

#### Scenario: A clear of a reference

- **WHEN** a `clear-field` input clears a `component` field
- **THEN** the store accepts the input, and the component has no value for the field

### Requirement: A removal does not depend on a component reference

The store SHALL NOT refuse an input because a `component` value names a thing that the input removes or changes. Each `component` value SHALL keep its value after such an input.

#### Scenario: The removal of the target component

- **WHEN** a `component` field names a component of an entity, and a `remove-component` input removes that component
- **THEN** the store accepts the input, and the field keeps its value

#### Scenario: The removal of the asset of the target

- **WHEN** a `component` field names a component of an asset, no `asset` field names the asset, and a `remove-asset` input removes the asset
- **THEN** the store accepts the input, and the field keeps its value

#### Scenario: The removal of a required field

- **WHEN** a `component` field requires the field `image`, and a `remove-field` input removes the field `image` from the component type of the target
- **THEN** the store accepts the input, and the field keeps its value

### Requirement: The changes of a component reference are in the record

Each input that changes a `component` value, or that removes its target, SHALL be in the record of the hub. A rewind to the sequence number before such an input SHALL give back the value or the target of that time.

#### Scenario: A rewind of a new target

- **WHEN** a `set-field` input changes a `component` field from the component `C1` to the component `C2`, and a `hub/rewind` goes to the sequence number before that input
- **THEN** the part holds `C1` for the field

#### Scenario: A rewind of the removal of a target

- **WHEN** a `remove-asset` input removes the asset that holds the target of a reference, and a `hub/rewind` goes to the sequence number before that input
- **THEN** the part holds the asset and its component again, and the reference is valid again

### Requirement: An input replaces the definitions

The input `replace-definitions` SHALL hold `definitions`, a list of component types. The store SHALL replace the definitions of the model with that list in one step, and SHALL keep the entities, the assets, and their order. Each value whose field the new list holds with the same `type`, `accept`, and `requires` SHALL keep its value. A change of a label or of an order SHALL keep each value.

#### Scenario: A new label

- **WHEN** the `Counter` component holds the count `25`, and the store gets `replace-definitions` in which the label of `Counter` is `Ticks`
- **THEN** the definition of `Counter` has the label `Ticks`, the `Counter` component holds `25`, and the list of the entities and the list of the assets are the same objects as before

#### Scenario: A new field and a new type

- **WHEN** the store gets `replace-definitions` with the definitions of the model, a new field `step` of the type `number` in `Counter`, and a new component type `Speed` at the end
- **THEN** the definitions hold `step` and `Speed`, the `Counter` component holds its count and no value for `step`, and the list of the entities is the same object as before

#### Scenario: A rewind restores the definitions

- **WHEN** a hub with a store applies `replace-definitions` that adds the type `Speed`, and then `hub/rewind` to the sequence number before that input
- **THEN** the definitions of the part have no type `Speed`

### Requirement: A replacement of the definitions removes the values of a changed field

The store SHALL remove each value whose field the new list does not hold in the type of its component, or holds with a different `type`, `accept`, or `requires`, in each component of an entity and of an asset. Each entity and each asset with no removed value SHALL be the same object as before.

#### Scenario: A removed field

- **WHEN** the `Color` component holds `#1d4ed8`, and the store gets `replace-definitions` in which `Color` has no field `color`
- **THEN** the `Color` component has no value, and the `Counter` component is the same object as before

#### Scenario: A field with a new type

- **WHEN** the `Counter` component holds the count `25`, and the store gets `replace-definitions` in which the field `count` of `Counter` has the type `string`
- **THEN** the `Counter` component has no value for `count`

#### Scenario: A value of an asset

- **WHEN** the `Image` component of an asset holds the hash `H1`, and the store gets `replace-definitions` in which the field `bytes` of `Image` accepts only `audio/*`
- **THEN** the `Image` component of the asset has no value, and the list of the entities is the same object as before

### Requirement: The store refuses a replacement of the definitions that it cannot apply

The store SHALL refuse `replace-definitions` when the payload is not an object, when it has no list `definitions`, and when the model after it is not correct. A component whose type the new list does not hold makes the model not correct. A refused input SHALL leave the part as it was.

#### Scenario: A payload that is not an object

- **WHEN** the store gets `replace-definitions` with the payload `5`
- **THEN** the store refuses the input with the problem `The payload is not an object` at the path `payload`

#### Scenario: No list

- **WHEN** the store gets `replace-definitions` with the payload `{}`
- **THEN** the store refuses the input with the problem `The payload has no "definitions" list` at the path `payload`, `definitions`

#### Scenario: A type that a component has

- **WHEN** the store gets `replace-definitions` with no type `Color`, and the sample entity has a `Color` component
- **THEN** the store refuses the input with the problem of the validation for that component, and the part does not change

### Requirement: The input replace-definitions is in the record

Each input `replace-definitions` SHALL be in the record with its source, and a replay of the record SHALL give the same part.

#### Scenario: A replay

- **WHEN** a hub with a store applies `set-field` that sets the count to `25`, and then `replace-definitions` that removes the field `color`, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub, and it holds the count `25` and no color

### Requirement: A list of assets blocks the removal of a component that it requires

The store SHALL refuse `remove-component` when the model after it has an item of an `asset-list` field that names an asset with no component of the type that the field requires.

#### Scenario: The only image of a candidate

- **WHEN** the field `outputs` requires `Image`, its item at the index `0` names the asset `first`, and the store gets `remove-component` with the ID of the only `Image` component of `first`
- **THEN** the store refuses the input with a problem that names the entity, the field `outputs`, the index `0`, the ID of `first`, and the label `Image`, and the part is the same object as before

### Requirement: A rewind restores a list of assets

The inputs `add-reference` and `remove-reference` on an `asset-list` field SHALL be in the record, and a rewind and a replay SHALL give the same list as the first run.

#### Scenario: A rewind after an add and a remove

- **WHEN** a hub with a store applies `add-reference` of `second` to a list that holds `first`, then `remove-reference` of `first`, and then `hub/rewind` to the sequence number before the `remove-reference`
- **THEN** the list holds the IDs of `first` and `second` in that order, which differs from the list `[second]` before the rewind

#### Scenario: A replay

- **WHEN** a second hub with a store applies the record of the first hub
- **THEN** the part of the second store is equal to the part of the first store

### Requirement: An input sets and clears a list of images

The inputs `set-field` and `clear-field` SHALL apply to an `image-list` field. `set-field` SHALL replace the whole list with the list of the payload. The store SHALL refuse a list whose items are not correct, with the problem of the validation. A `set-field` of a list that is equal to the current value SHALL keep the part.

#### Scenario: A new list replaces the list

- **WHEN** the field `images` of `snap` holds two items, and the store gets `set-field` with a list of one item
- **THEN** the field holds the list of one item

#### Scenario: An item with a different key

- **WHEN** the store gets `set-field` for `images` with an item that has the key `reason`
- **THEN** the store refuses the input with a problem that names the index and `reason`, and the part is the same object as before

#### Scenario: An equal list with notes in a different key order

- **WHEN** the field holds an item with the notes `{ "a": 1, "b": 2 }`, and the store gets `set-field` with the same item and the notes `{ "b": 2, "a": 1 }`
- **THEN** the part is the same object as before

### Requirement: The list inputs do not apply to a list of images

The store SHALL refuse `add-reference` and `remove-reference` for an `image-list` field, with the problem of a field that does not have the type `reference-list` or `asset-list`.

#### Scenario: An add to a list of images

- **WHEN** the store gets `add-reference` for the `image-list` field `images`
- **THEN** the store refuses the input with a problem at the path `payload`, `field` that names the field and the types `reference-list` and `asset-list`, and the part is the same object as before

### Requirement: A store with a byte index checks the image of each item

A store with a byte index SHALL refuse each input after which the `image` of an item of an `image-list` value names a hash with no entry in the byte index, or bytes whose media type is not `image/<subtype>`. An item image that an item of the part before the input holds SHALL give no refusal for a missing entry. The problem SHALL name the owner, the field, the index of the item, and the hash, and SHALL have the path of the item.

#### Scenario: A hash with no entry

- **WHEN** the byte index holds `H1`, and an input subsystem sends `store/set-field` with a list whose item at the index `1` has the image `H2`, which the byte index does not hold
- **THEN** the input is refused with the reason `invalid`, the problem names the field, the index `1`, and `H2`, and the part does not change

#### Scenario: An item image with no bytes that the part already holds

- **WHEN** the part holds an item with the image `H4`, the byte index has no entry for `H4`, and the store gets `set-field` for a different field, or `set-field` for `images` with a list that holds the same item
- **THEN** the store accepts the input

#### Scenario: Audio in a list of images

- **WHEN** the byte index holds `H3` with the media type `audio/wav`, and an input subsystem sends `store/set-field` with an item whose image is `H3`
- **THEN** the input is refused, and the problem names `audio/wav` and `image/*`

#### Scenario: A PNG in a list of images

- **WHEN** the byte index holds `H2` with the media type `image/png`
- **THEN** a `store/set-field` with an item whose image is `H2` is accepted

### Requirement: A rewind restores a list of images

The inputs `set-field` and `clear-field` on an `image-list` field SHALL be in the record, and a rewind and a replay SHALL give the same list as the first run.

#### Scenario: A rewind after a replacement

- **WHEN** a hub with a store applies `set-field` of `[A, B]` and then `set-field` of `[C]` to `images`, and then `hub/rewind` to the sequence number before the second `set-field`
- **THEN** the field holds `[A, B]`, which differs from `[C]` before the rewind

#### Scenario: A replay

- **WHEN** a second hub with a store applies the record of the first hub
- **THEN** the part of the second store is equal to the part of the first store

### Requirement: An input writes a list of field values

The input `write-fields` SHALL hold a list `writes`. Each item SHALL be a `set-field` write or a `clear-field` write, with the payload of that input. The store SHALL apply the writes in order, and a write SHALL read the writes before it. The part after the input SHALL be equal to the part after the same writes as single inputs in the same order. When no write changes a value, the part SHALL be the same object as before. `storeInputs(id).writeFields({ writes })` SHALL make the input.

#### Scenario: Two writes through the hub

- **WHEN** an input subsystem sends `store/write-fields` with a `set-field` of `x` to 12 and a `set-field` of `y` to 34 of one component
- **THEN** the result is `ok`, and the component holds `x` 12 and `y` 34

#### Scenario: Two writes of one field

- **WHEN** the list sets `x` to 1 and then sets `x` to 2
- **THEN** the component holds `x` 2

#### Scenario: A set and then a clear

- **WHEN** the list sets `x` to 1 and then clears `x`
- **THEN** the component has no value for `x`

#### Scenario: No change

- **WHEN** each write of the list sets the value that the field already holds
- **THEN** the part is the same object as before

#### Scenario: An empty list

- **WHEN** the store gets `write-fields` with an empty list
- **THEN** the part is the same object as before

#### Scenario: The other entities

- **WHEN** a reader keeps the part, and the store applies a list that writes two components of one entity
- **THEN** the earlier part holds the earlier values, and each other entity is the same object in the two parts

### Requirement: A refused write refuses the whole list

When the store refuses a write of the list, it SHALL refuse the whole input with the problems of the first refused write, and the part SHALL be the same object as before. A problem path that starts with `payload` SHALL start with `payload`, `writes`, the index of the write, and `payload`. Each other problem path SHALL stay the same.

#### Scenario: A refused write in the list

- **WHEN** the list sets `x` to 56 and then sets the `number` field `y` to `"far"`
- **THEN** the hub refuses the input with the reason `invalid`, the problem names the field `y` and the type `number` with the path of the model, `x` keeps its value, and the record does not hold the input

#### Scenario: A component that does not exist

- **WHEN** the second write of the list names a component that no component of the model has
- **THEN** the store refuses the input with a problem at the path `payload`, `writes`, 1, `payload`, `component`

#### Scenario: A payload with no list

- **WHEN** the store gets `write-fields` with no `writes` list, or with an item whose type is `add-entity`
- **THEN** the store refuses the input with a problem at `payload`, `writes`, or at `payload`, `writes`, the index of the item, `type`

### Requirement: A scalar write needs no check of the whole model

For a `set-field` of a field of the type `string`, `number`, or `boolean` with a value that agrees with the type, and for a `clear-field` of a field of one of these types, the store SHALL NOT run `validateModel`. This SHALL apply to the inputs `set-field` and `clear-field` and to each write of `write-fields`. The part and the problems SHALL be the same as with the check of the whole model.

#### Scenario: A number

- **WHEN** the store gets `set-field` with the value 3 for a `number` field, and `write-fields` with 18 writes of numbers
- **THEN** the store runs `validateModel` 0 times, and the part is equal to the model with these values after `validateModel`

#### Scenario: A value of an incorrect type

- **WHEN** the store gets `set-field` with the text `"far"` for a `number` field, or `NaN`, or `Infinity`
- **THEN** the store refuses the input with the same message and the same path as the check of the whole model

#### Scenario: A reference

- **WHEN** the store gets `set-field` for a `reference` field
- **THEN** the store runs `validateModel` 1 time

### Requirement: A list of writes and the byte index

A store with a byte index SHALL check a `write-fields` input against the byte index with the same result as the same writes as single inputs. When each write of the list is a scalar write, the store SHALL check the byte index one time, after the last write.

#### Scenario: A hash that the index lacks

- **WHEN** the model of a store with a byte index holds a `bytes` value that the index does not hold, and the store gets `write-fields` with two writes of numbers
- **THEN** the store refuses the input, as it refuses each of the two writes as a single input

### Requirement: The input write-fields is in the record

Each input `write-fields` SHALL be in the record with its source, and a replay of the record SHALL give the same part. A rewind to the position before the input SHALL restore each value that the input changed.

#### Scenario: A replay

- **WHEN** a hub with a store applies `write-fields`, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub

#### Scenario: A rewind

- **WHEN** a hub applies `write-fields` that changes `x` from 101 to 12 and `y` from 33 to 34, and then rewinds to the position before the input
- **THEN** the component holds `x` 101 and `y` 33

### Requirement: A change of the key smooth keeps the values

A replacement of the definitions that changes only the key `smooth` of a field SHALL keep each value of that field. The store SHALL refuse `smooth` on a field that is not of the type `number`, as for each problem of the validation.

#### Scenario: A field becomes smooth

- **WHEN** the `Ball` component holds `x` `30`, and the store gets `replace-definitions` in which the field `x` has `smooth: true`
- **THEN** the definition of `x` holds `smooth: true`, the `Ball` component holds `30`, and the list of the entities is the same object as before

#### Scenario: A field stops being smooth

- **WHEN** the field `x` has `smooth: true`, the `Ball` component holds `30`, and the store gets `replace-definitions` in which `x` has no key `smooth`
- **THEN** the definition of `x` has no key `smooth`, and the `Ball` component holds `30`

#### Scenario: A string field with smooth

- **WHEN** the store gets `add-field` with a `string` field that has `smooth: true`
- **THEN** the store refuses the input, the problem names `smooth` and the type `number`, and the part does not change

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

#### Scenario: A Name value of spaces

- **WHEN** the only `Name` field of `ring` holds `   `, and the store gets `set-asset-name` for `ring` with the name ``
- **THEN** the hub accepts the input, the `Name` field holds no value, and the part is a new object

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

### Requirement: The store refuses a type ID that exists in a name input

When `set-asset-name` must add the type `Name`, and a component type of the model has the ID `ids.componentType`, the store SHALL refuse the input with one problem `A component type has the ID "<ID>"` at the path `payload`, `ids`, `componentType`. The part SHALL be the same object as before.

#### Scenario: A type ID that exists

- **WHEN** the model has no type `Name`, the asset `ring` has no `Name` field, and the store gets `set-asset-name` for `ring` with the name `Gold ring` and an `ids.componentType` that the type `Image` has
- **THEN** the store refuses the input with one problem `A component type has the ID "<ID>"` at the path `payload`, `ids`, `componentType`, and the part is the same object as before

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

### Requirement: An input sets the label of a component type

The input `set-component-type-label` SHALL hold `componentType`, the ID of a component type, and `label`, a string. The store SHALL give that definition the new label, and SHALL keep the ID, the fields, each entity, and each asset. An equal label SHALL keep the part. The store SHALL refuse the input when no type has the ID, when `label` is not a string, and when the model after it is not correct.

#### Scenario: A new label

- **WHEN** the store holds the sample product and gets `set-component-type-label` for `Color` with the label `Tint`
- **THEN** the definition with the ID of `Color` has the label `Tint` and the same fields, and the list of the entities and the list of the assets are the same objects as before

#### Scenario: The same label

- **WHEN** the store gets `set-component-type-label` for `Color` with the label `Color`
- **THEN** the part is the same object as before

#### Scenario: A label that another type has

- **WHEN** the store holds the types `Color` and `Sprite`, and gets `set-component-type-label` for `Color` with the label `Sprite`
- **THEN** the store applies the input, and `validateModel` of the new part gives the warning `Component types with the same label` for `Color`

#### Scenario: An empty label

- **WHEN** the store gets `set-component-type-label` for `Color` with the label `""`
- **THEN** the store refuses the input with the problem of the validation for the label, and the part is the same object as before

#### Scenario: A type that does not exist

- **WHEN** the store gets `set-component-type-label` with an ID that no component type has
- **THEN** the store refuses the input with the problem `No component type has the ID "<ID>"` at the path `payload`, `componentType`

### Requirement: An input sets the label of a field

The input `set-field-label` SHALL hold `componentType` and `field`, the IDs of a type and of one of its fields, and `label`, a string. The store SHALL give that field the new label, and SHALL keep its ID, its other keys, its position, and each value. An equal label SHALL keep the part. The store SHALL refuse the input when the type or the field does not exist, when `label` is not a string, and when the model after it is not correct.

#### Scenario: A new label

- **WHEN** the `Color` component of the sample entity has the value `#1d4ed8` for the field `color`, and the store gets `set-field-label` for that field with the label `tint`
- **THEN** the field has the label `tint`, the same ID, and the same type, and the `Color` component still has the value `#1d4ed8`

#### Scenario: A field that does not exist

- **WHEN** the store gets `set-field-label` for `Color` with an ID that is not a field of `Color`
- **THEN** the store refuses the input with the problem `The component type "Color" has no field with the ID "<ID>"` at the path `payload`, `field`

#### Scenario: A label that a requirement names

- **WHEN** a `component` field of a type has `requires` with the name `tint`, a value of that field names a component whose field `tint` meets it, and the store gets `set-field-label` that changes the label `tint` to `hue`
- **THEN** the store applies the input, the field has the label `hue`, and `validateModel` of the new part gives a warning with the text `which has no field` for the value of the `component` field

#### Scenario: A rewind restores the label

- **WHEN** a hub with a store applies `set-field-label` for `color` with the label `tint`, and then `hub/rewind` to the sequence number before that input
- **THEN** the field has the label `color` again

### Requirement: The label inputs are in the record

Each input of `set-component-type-label` and `set-field-label` SHALL be in the record with its source, and a replay of the record SHALL give the same part.

#### Scenario: A replay

- **WHEN** a hub with a store applies one input of each of the two types, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub

### Requirement: A load part says whether a store holds the model of its files

The core package SHALL give a model subsystem for a load part, with the ID `product-load` unless the code that makes it gives a different ID. Its part SHALL be `{ "loaded": true }` or `{ "loaded": false }`, as the code that makes it gives. An input `<store>/replace-model` from the named loader source SHALL set it to `{ "loaded": true }`. Each other input SHALL keep the part.

#### Scenario: The load

- **WHEN** the part is `{ "loaded": false }`, and the source `product-loader` sends `product/replace-model` with a correct model
- **THEN** the part is `{ "loaded": true }`, and the part `product` holds that model

#### Scenario: A replace from a different source

- **WHEN** the part is `{ "loaded": false }`, and the source `page-1-input` sends `product/replace-model`
- **THEN** the hub refuses the input, and the part stays `{ "loaded": false }`

#### Scenario: A rewind across the load

- **WHEN** the load was the input 4, and a rewind goes to the input 3
- **THEN** the part is `{ "loaded": false }`, and the part `product` is the empty model

### Requirement: A held store refuses each change until its loader replaces the model

A store that is held by a load part SHALL refuse each input while that part is `{ "loaded": false }`, except `<store>/replace-model` from the loader source. The refusal SHALL have the reason `invalid` and one problem with the text `The model of the product on the disk is not correct, so the product cannot change. Repair the file that the problems panel names.` While the part is `{ "loaded": true }`, the store SHALL apply each input as a store that is not held.

#### Scenario: An entity while held

- **WHEN** the load part is `{ "loaded": false }`, and a client sends `product/add-entity`
- **THEN** the hub refuses the input with that problem, and the part `product` does not change

#### Scenario: A write of a script while held

- **WHEN** the load part is `{ "loaded": false }`, and an input of the update subsystem holds a write to the store `product`
- **THEN** the hub refuses the input, and the part `product` does not change

#### Scenario: An entity after the load

- **WHEN** the load part is `{ "loaded": true }`, and a client sends `product/add-entity` with a new entity
- **THEN** the part `product` holds the entity
