## MODIFIED Requirements

### Requirement: IDs do not change and labels can change

Each component type, field, entity, and component SHALL have an ID with three parts: a prefix for the kind of thing, an underscore, and a UUID in lowercase. The prefix SHALL be `ct` for a component type, `fld` for a field, `e` for an entity, and `c` for a component. Each component type and each field SHALL have a label that is a string with one character or more. The authored state SHALL refer to a component type and to a field only by ID.

#### Scenario: A label changes

- **WHEN** the label of a component type changes from `AppBar` to `Header`
- **THEN** the model is correct with no change to the entities

#### Scenario: An ID with no prefix

- **WHEN** a component type has the ID `3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34`
- **THEN** the model is not correct, and the problem names the ID

#### Scenario: An ID with the prefix of a different kind

- **WHEN** a field has the ID `ct_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62`
- **THEN** the model is not correct, and the problem names the field and the prefix that is necessary

#### Scenario: An ID of the wrong form

- **WHEN** a component type has the ID `app-bar`
- **THEN** the model is not correct, and the problem names the ID

#### Scenario: Two things with one ID

- **WHEN** two component types, two fields of one component type, two entities, or two components have the same ID
- **THEN** the model is not correct, and the problem names the ID

#### Scenario: A component with the ID of an entity

- **WHEN** a component has the ID `e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2`
- **THEN** the model is not correct, and the problem names the component and the prefix `c_`

#### Scenario: An empty label

- **WHEN** a field has the label `""`
- **THEN** the model is not correct, and the problem names the field

### Requirement: Authored state agrees with the definitions

Each entity SHALL have an `id` and a `components` list, and MAY have `enabled`. Each component SHALL be an object with an `id`, a `type`, and a `fields` record, and MAY have `enabled`. The `type` SHALL be the ID of a component type in the model. Each key of `fields` SHALL be the ID of a field of that component type, and each value SHALL agree with the type of the field. A component MAY omit a field.

#### Scenario: An entity with one component

- **WHEN** an entity is `{ "id": "e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2", "enabled": true, "components": [{ "id": "c_7a1e4b2d-9c3f-4e58-b6a0-1d2c3e4f5a6b", "type": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34", "enabled": true, "fields": { "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62": "Wishem" } }] }` and the two IDs are a component type and its field
- **THEN** the model is correct

#### Scenario: A component type that is not defined

- **WHEN** a component has a `type` that is not the ID of a component type in the model
- **THEN** the model is not correct, and the problem names the entity, the component, and the `type`

#### Scenario: A field that is not declared

- **WHEN** the `fields` of a component have a key that is not the ID of a field of its component type
- **THEN** the model is not correct, and the problem names the entity, the component type, and the key

#### Scenario: A value of the wrong type

- **WHEN** a string field has the value `42`
- **THEN** the model is not correct, and the problem names the entity and the field

#### Scenario: An omitted field

- **WHEN** a component does not hold a field that its component type declares
- **THEN** the model is correct

#### Scenario: A record of components

- **WHEN** an entity has `components` that is an object with the ID of a component type as a key
- **THEN** the model is not correct, and the problem names the entity and says that `components` is not a list

#### Scenario: A component with no fields record

- **WHEN** a component has no `fields` key, or a `fields` value that is a list
- **THEN** the model is not correct, and the problem names the entity and the component

## ADDED Requirements

### Requirement: The components of an entity are an ordered list

The order of the entities and the order of the components of an entity SHALL be part of the model. An entity SHALL be able to have more than one component of one component type. Each such component SHALL be a separate component with its own ID and its own fields. Two models whose entities or components are in a different order SHALL NOT be equal.

#### Scenario: Two components of one type

- **WHEN** an entity has two components of the type `Color`, one with the color `#1d4ed8` and one with the color `#b91c1c`
- **THEN** the model is correct, and the entity holds the two components in that order, each with its own value

#### Scenario: A new order of the components

- **WHEN** two models are the same, except that the two components of one entity are in the other order
- **THEN** `isEqual` gives `false` for the two models

#### Scenario: The same model

- **WHEN** two models have the same entities and components in the same order, and the keys of a `fields` record are in a different order
- **THEN** `isEqual` gives `true` for the two models

### Requirement: An entity and a component have the flag enabled

The value of `enabled` of an entity and of a component SHALL be `true` or `false`. When an entity or a component has no `enabled`, the value SHALL be `true`. The model that the validation gives SHALL hold `enabled` for each entity and for each component.

#### Scenario: No flag

- **WHEN** an entity and its component have no `enabled` key
- **THEN** the model is correct, and the validated model holds `enabled: true` for the entity and for the component

#### Scenario: A disabled component

- **WHEN** a component has `enabled: false`
- **THEN** the model is correct, and the validated model holds `enabled: false` for that component

#### Scenario: A flag that is not a boolean

- **WHEN** an entity has `enabled: "no"`
- **THEN** the model is not correct, and the problem names the entity and `enabled`

### Requirement: A component is enabled only when its entity is enabled

A component SHALL take part in the construct only when the component and its entity both have `enabled: true`. The core package SHALL give one function that gives the components of an entity that take part, in their order, so that each consumer applies the same rule.

#### Scenario: A disabled entity

- **WHEN** an entity has `enabled: false`, and each of its components has `enabled: true`
- **THEN** the function gives no component for that entity

#### Scenario: One disabled component

- **WHEN** an enabled entity has the components `a`, `b`, and `c`, and `b` has `enabled: false`
- **THEN** the function gives `a` and then `c`

### Requirement: The ID of a component is unique in the model

The ID of a component SHALL be unique in the model, not only in its entity. An input addresses a component by this ID alone.

#### Scenario: Two components of different entities with one ID

- **WHEN** a component of the first entity and a component of the second entity have the same ID
- **THEN** the model is not correct, and the problem names the second entity and the ID
