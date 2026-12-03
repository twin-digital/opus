# Spec Delta

## MODIFIED Requirements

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
