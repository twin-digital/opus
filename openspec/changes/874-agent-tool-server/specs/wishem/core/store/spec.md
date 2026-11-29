# Spec Delta

## ADDED Requirements

### Requirement: An input adds a component type

The input `add-component-type` SHALL hold `componentType`, a definition with an ID, a label, and fields, and an optional `index`, an integer from 0 to the number of definitions. The store SHALL put the definition at that position, or at the end when there is no `index`. The store SHALL refuse the input when the model after it is not correct, for example when a component type of the model has the ID.

#### Scenario: A component type with two fields

- **WHEN** the store holds the sample product and gets `add-component-type` with the label `Flicker` and the fields `rate` of type `number` and `on` of type `boolean`
- **THEN** the part holds three definitions, the last one is `Flicker` with its two fields in that order, and the list of the entities and the list of the assets are the same objects as before

#### Scenario: An ID that exists

- **WHEN** the store gets `add-component-type` with the ID of the component type `Color`
- **THEN** the store refuses the input with a problem that names the ID, and the part is the same object as before

#### Scenario: A position that is not correct

- **WHEN** the store holds two definitions and gets `add-component-type` with `index: 3`
- **THEN** the store refuses the input with a problem at the path `payload`, `index`

### Requirement: An input removes a component type

The input `remove-component-type` SHALL hold `componentType`, the ID of a component type. The store SHALL remove that definition. The store SHALL refuse the input when no component type has the ID, when a component of an entity has that type, and when the model after it is not correct. Each problem for a component of an entity SHALL name the component.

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

- **WHEN** no entity has an `Image` component, an asset has one, and the store gets `remove-component-type` with the ID of `Image`
- **THEN** the store refuses the input with the problem of the validation that names the asset, and the part is the same object as before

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

The input `remove-field` SHALL hold `componentType`, the ID of a component type, and `field`, the ID of one of its fields. The store SHALL remove the field from the definition, and the value of that field from each component of that type of an entity, in one step. The store SHALL refuse the input when no component type has the ID, when the type has no field with the ID, and when the model after it is not correct.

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

- **WHEN** the `Image` component of an asset holds a value for the field `bytes`, and the store gets `remove-field` for `Image` with the field `bytes`
- **THEN** the store refuses the input with the problem of the validation that names the asset and the field, and the part is the same object as before

### Requirement: An input adds a component to an entity

The input `add-component` SHALL hold `entity`, the ID of an entity, `component`, a component with an ID, a type, and fields, and an optional `index` from 0 to the number of components of the entity. The store SHALL put the component at that position, or at the end. A component with no `enabled` SHALL get `enabled: true`. The store SHALL refuse the input when no entity has the ID, when a component of an entity or of an asset has the new ID, and when the model after it is not correct.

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

### Requirement: An input removes a component

The input `remove-component` SHALL hold `component`, the ID of a component of an entity. The store SHALL remove that component from its entity. The other components of the entity SHALL keep their order. The store SHALL refuse the input when no component of an entity has the ID, and when the model after it is not correct.

#### Scenario: A component is removed

- **WHEN** the store gets `remove-component` with the ID of the `Counter` component of the sample entity
- **THEN** the sample entity has only its `Color` component

#### Scenario: A rewind restores the component

- **WHEN** a hub with a store applies `remove-component` for the `Counter` component with the count 3, and then `hub/rewind` to the sequence number before that input
- **THEN** the sample entity has the `Counter` component again at the first position, with the count 3

#### Scenario: A component that does not exist

- **WHEN** the store gets `remove-component` with an ID that no component of an entity has
- **THEN** the store refuses the input with the problem `No entity has a component with the ID "<ID>"` at the path `payload`, `component`

#### Scenario: A component of an asset

- **WHEN** the store gets `remove-component` with the ID of a component of an asset
- **THEN** the store refuses the input with the problem `No entity has a component with the ID "<ID>"` at the path `payload`, `component`, and the part is the same object as before

### Requirement: The new inputs are in the record

Each input of `add-component-type`, `remove-component-type`, `add-field`, `remove-field`, `add-component`, and `remove-component` SHALL be in the record with its source, and a replay of the record SHALL give the same part.

#### Scenario: A replay

- **WHEN** a hub with a store applies one input of each of the six types, and a new hub replays the record
- **THEN** the part of the new hub is equal to the part of the first hub
