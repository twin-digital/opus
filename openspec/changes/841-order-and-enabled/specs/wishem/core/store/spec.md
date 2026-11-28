## MODIFIED Requirements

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

The input `add-reference` SHALL hold the ID of a component, the ID of a `reference-list` field of the component type of that component, and the entity ID `reference`. The store SHALL add `reference` at the end of the list. When the field has no value, the store SHALL set the list with that one ID. When the list holds `reference`, the store SHALL accept the input and SHALL give the same part object.

#### Scenario: A third card

- **WHEN** the `cards` field of `deck` holds the IDs of `goat` and `owl`, and the store gets `add-reference` with the ID of `wolf`
- **THEN** the field holds the IDs of `goat`, `owl`, and `wolf` in that order, and each other entity is the same object as before

#### Scenario: A field with no value

- **WHEN** the component of `deck` omits the `cards` field, and the store gets `add-reference` with the ID of `goat`
- **THEN** the field holds the list of the one ID of `goat`

#### Scenario: An ID that the list holds

- **WHEN** the `cards` field of `deck` holds the ID of `goat`, and the store gets `add-reference` with the ID of `goat`
- **THEN** the hub accepts the input, and the part is the same object as before

### Requirement: The store refuses a list input that it cannot apply

The store SHALL refuse `add-reference` and `remove-reference` when a key of the payload is not a string, when no component of the model has the ID `component`, when the field is not a field of the component type of the component, or when the field does not have the type `reference-list`. The store SHALL refuse `add-reference` when `reference` is not the ID of an entity of the model. Each problem SHALL name the key of the payload or the place in the model.

#### Scenario: A field of a different type

- **WHEN** the store gets `add-reference` for the `string` field `name` of `deck`
- **THEN** the store refuses the input with a problem that names the field and the type `reference-list`, and the part is the same object as before

#### Scenario: An ID that no entity has

- **WHEN** the store gets `add-reference` with the ID `e_00000000-0000-4000-8000-000000000000`, and no entity has that ID
- **THEN** the store refuses the input with a problem that names the ID, and the part is the same object as before

#### Scenario: A payload with no reference

- **WHEN** an input subsystem sends `store/remove-reference` with a payload that has no `reference` key
- **THEN** the result of the hub is a rejection with the reason `invalid` and a problem whose path is `payload` and `reference`

#### Scenario: A component that does not exist

- **WHEN** the store gets `remove-reference` with a component ID that no component of the model has
- **THEN** the store refuses the input with a problem at the path `payload`, `component` that names the ID

## ADDED Requirements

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
