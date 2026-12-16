## ADDED Requirements

### Requirement: An input sets the name of an entity

The input `set-entity-name` SHALL hold `entity`, the ID of an entity, `name`, a string, and optionally `ids`. The store SHALL apply it with each rule of `set-asset-name`, with the entity in the place of the asset: the write of the name field, the trim, the same part for the same name, the new `Name` component and type, the clear of each `Name` value, and each refusal. The store SHALL change no other owner.

#### Scenario: A rename

- **WHEN** the entity `coin` has a `Coin` component and a `Label` component whose `Name` field holds `Coin`, and the store gets `set-entity-name` for `coin` with the name `Gold coin`
- **THEN** the `Name` field holds `Gold coin`, the entity has the same two components, the definitions are the same object as before, and each asset and each other entity is the same object as before

#### Scenario: Spaces at the ends

- **WHEN** the store gets `set-entity-name` for `coin` with the name `  Gold coin  `
- **THEN** the name field holds `Gold coin`

#### Scenario: The same name

- **WHEN** the name field of `coin` holds `Gold coin`, and the store gets `set-entity-name` for `coin` with the name `Gold coin`
- **THEN** the hub accepts the input, and the part is the same object as before

#### Scenario: A disabled entity

- **WHEN** the entity `coin` has `enabled: false`, and the store gets `set-entity-name` for `coin` with the name `Gold coin`
- **THEN** the name field holds `Gold coin`, and the entity keeps `enabled: false`

### Requirement: An entity name input adds a Name component

When the entity has no `Name` field and the name is not empty, the store SHALL add a component of the type `Name`, with `enabled: true` and the name in its `Name` field, at the end of the entity. When no type has the label `Name`, the same input SHALL add it at the end of the definitions, with one `string` field `Name`. The new IDs SHALL come from `ids`.

#### Scenario: An entity with no Name type in the model

- **WHEN** the model has no component type with the label `Name`, the entity `coin` has only a `Coin` component, and the store gets `set-entity-name` for `coin` with the name `Gold coin` and `ids` with `componentType` `T`, `field` `F`, and `component` `C`
- **THEN** the definitions end with the type `T` with the label `Name` and one field `F` of the type `string` with the label `Name`, and `coin` has the components `Coin` and `C`, of the type `T`, with `enabled: true` and `Gold coin` in `F`

#### Scenario: A Name type that an asset made

- **WHEN** `set-asset-name` added the type `Name` before, the entity `coin` has no `Name` component, and the store gets `set-entity-name` for `coin` with the name `Gold coin` and `ids` with only `component`
- **THEN** the definitions are the same object as before, and `coin` has a new last component of that type `Name` with `Gold coin` in its `Name` field

### Requirement: An empty name clears the name of an entity

When the name with no spaces at its ends is empty, the store SHALL clear each `Name` field of the entity that holds a value. The store SHALL add no component type and no component, and SHALL keep each component. When no `Name` field of the entity holds a value, the store SHALL give the same part object.

#### Scenario: A clear

- **WHEN** the `Name` component of `coin` holds `Gold coin`, and the store gets `set-entity-name` for `coin` with the name `  `
- **THEN** the component holds no value for the `Name` field, and `coin` keeps the component

#### Scenario: No name to clear

- **WHEN** `coin` has no `Name` field, and the store gets `set-entity-name` for `coin` with the name `` and no `ids`
- **THEN** the hub accepts the input, and the part is the same object as before

### Requirement: The store refuses an entity name input that it cannot apply

The store SHALL refuse `set-entity-name`, and the part SHALL be the same object as before, in each case where it refuses `set-asset-name`, with the entity in the place of the asset. The problem of an unknown ID SHALL be `No entity has the ID "<ID>"` at the path `payload`, `entity`.

#### Scenario: An entity that does not exist

- **WHEN** the store gets `set-entity-name` with an ID that no entity has
- **THEN** the store refuses the input with the problem `No entity has the ID "<ID>"` at the path `payload`, `entity`

#### Scenario: An asset ID

- **WHEN** the store gets `set-entity-name` with the ID of an asset
- **THEN** the store refuses the input with the problem `No entity has the ID "<ID>"` at the path `payload`, `entity`

#### Scenario: A missing ID

- **WHEN** the model has no type `Name`, the entity `coin` has no `Name` field, and the store gets `set-entity-name` for `coin` with the name `Gold coin` and `ids` with only `component`
- **THEN** the store refuses the input with the problem `The payload has no string "componentType" key in "ids"` at the path `payload`, `ids`, `componentType`

#### Scenario: A type with the label Name but no Name field

- **WHEN** the only type with the label `Name` has only a `number` field, and the store gets `set-entity-name` for an entity with no `Name` field, with all three `ids`
- **THEN** the store refuses the input with the problem `The component type "Name" has no string field "Name"` at the path `payload`, `entity`

### Requirement: The entity name input is in the record

Each `set-entity-name` SHALL be in the record with its source. A replay of the record SHALL give the same part. A rewind to the sequence number before such an input SHALL restore the definitions, the components, and the values of that time.

#### Scenario: A rewind of a new Name component

- **WHEN** a hub with a store applies `set-entity-name` that adds the type `Name` and a component to `coin`, and then `hub/rewind` to the sequence number before that input
- **THEN** the definitions have no type `Name`, and `coin` has its components of that time

#### Scenario: A replay

- **WHEN** a hub with a store applies `set-entity-name` that adds the type `Name` and a component, and `set-entity-name` with a new name, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub

### Requirement: The text of each entity

`core` SHALL give the text of each entity of a model. An entity with a name SHALL get its name. Each other entity SHALL get its base text: the labels of the types of its components, in their order, joined with `, `, or else `No components`. Among the entities with no name and the same base text, in the order of the entities, the first SHALL get the base text, and the n-th SHALL get the base text, a space, and n.

#### Scenario: Two coins

- **WHEN** a model has two entities with only a `Coin` component and no name
- **THEN** the text of the first is `Coin`, and the text of the second is `Coin 2`

#### Scenario: A named entity does not count

- **WHEN** a model has the entities A, B, and C with only a `Coin` component, and B has the name `Gold coin`
- **THEN** the texts are `Coin`, `Gold coin`, and `Coin 2`

#### Scenario: Entities with no component

- **WHEN** a model has two entities with no component
- **THEN** the texts are `No components` and `No components 2`

#### Scenario: A name that is the same as a default text

- **WHEN** a model has two entities with only a `Coin` component, the first has the name `Coin 2`, and the second has no name
- **THEN** the texts are `Coin 2` and `Coin`
