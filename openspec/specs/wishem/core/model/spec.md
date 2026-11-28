# wishem/core/model Specification

## Purpose

Defines the data of a Wishem model, how its things are identified, and which rules make a model correct. These rules apply to each host, with or without files.

## Requirements

### Requirement: A model is definitions and authored state

A model SHALL be data with two parts: `definitions`, a list of component types, and `entities`, the authored state as a list of entities. A model with no component types and no entities SHALL be correct. Data that does not have this shape SHALL NOT be a correct model.

#### Scenario: A model with one component type and one entity

- **WHEN** the data holds one component type in `definitions` and one entity in `entities` that uses it
- **THEN** the model is correct

#### Scenario: An empty model

- **WHEN** `definitions` and `entities` are empty lists
- **THEN** the model is correct

#### Scenario: Data of the wrong shape

- **WHEN** `entities` is not a list
- **THEN** the model is not correct, and the problem names `entities`

### Requirement: Definitions are data

A component type SHALL be declared as data with an `id`, a `label`, and a list of `fields`. Each field SHALL have an `id`, a `label`, and a `type`. The field types SHALL be `string`, `number`, `boolean`, `reference`, and `reference-list`. A definition SHALL NOT need program code.

#### Scenario: A component type with one field

- **WHEN** a definition is `{ "id": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34", "label": "AppBar", "fields": [{ "id": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62", "label": "title", "type": "string" }] }`
- **THEN** the model has a component type with the label `AppBar` and one string field with the label `title`

#### Scenario: A component type with each field type

- **WHEN** a component type has five fields with the types `string`, `number`, `boolean`, `reference`, and `reference-list`
- **THEN** the model is correct, and each field has its type

#### Scenario: A field type that is not known

- **WHEN** a field has the type `date`
- **THEN** the model is not correct, and the problem names the component type, the field, and the five field types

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

### Requirement: Component types with the same label

Two component types with the same label SHALL be a warning. A warning SHALL NOT make the model incorrect. Each warning SHALL name the definition of the later of the two component types in the list of definitions: its path SHALL be `definitions`, the index of that definition, and `label`. When three or more component types have one label, each component type after the first SHALL have one warning.

#### Scenario: Two component types with the label AppBar

- **WHEN** two component types with different IDs have the label `AppBar`
- **THEN** the model is correct, and a warning names the label and the two IDs

#### Scenario: The path of the warning names the later definition

- **WHEN** the definitions at the indexes 0 and 2 have the label `AppBar`, and the definition at the index 1 has a different label
- **THEN** the model is correct, and the warning has the path `["definitions", 2, "label"]`

#### Scenario: Three component types with one label

- **WHEN** the definitions at the indexes 0, 1, and 2 have the label `AppBar`
- **THEN** the model is correct, there are two warnings, one with the path `["definitions", 1, "label"]` and one with the path `["definitions", 2, "label"]`, and each warning names the ID of the definition at the index 0

### Requirement: A value agrees with the type of its field

A value of a `string` field SHALL be a string. A value of a `number` field SHALL be a finite JSON number. A value of a `boolean` field SHALL be `true` or `false`. A value of a `reference` field SHALL be the ID of an entity of the same model. The entity that a reference names MAY be the entity that holds the reference, and MAY be later in the list of entities.

#### Scenario: A value of the wrong type

- **WHEN** a string field has the value `42`, a number field has the value `"42"`, or a boolean field has the value `"true"`
- **THEN** the model is not correct, and each problem names the entity, the field, and the type of the field

#### Scenario: A number field with a number

- **WHEN** a number field has the value `-2.5`
- **THEN** the model is correct

#### Scenario: A reference to an entity of the model

- **WHEN** a reference field of the first entity holds the ID of the second entity
- **THEN** the model is correct

#### Scenario: A reference to an entity that does not exist

- **WHEN** a reference field holds the ID `e_00000000-0000-4000-8000-000000000000`, and no entity has that ID
- **THEN** the model is not correct, and the problem names the entity, the field, and the ID

#### Scenario: A reference that is not an entity ID

- **WHEN** a reference field holds the value `"hero"`, or the ID of a component type
- **THEN** the model is not correct, and the problem names the entity and the field

### Requirement: A value of a reference-list field is a list of entity IDs

A value of a `reference-list` field SHALL be a JSON list. Each item SHALL be the ID of an entity of the same model, by the rules of a `reference` value. No ID SHALL be in one list two times. An empty list SHALL be a correct value, and it SHALL be different from an omitted field. The order of the items SHALL be part of the value.

#### Scenario: A list of two entities

- **WHEN** a `reference-list` field of the entity `deck` holds the IDs of the entities `goat` and `owl`
- **THEN** the model is correct, and the value holds the two IDs in that order

#### Scenario: An empty list

- **WHEN** a `reference-list` field holds `[]`
- **THEN** the model is correct, and the component holds the field with the value `[]`

#### Scenario: A value that is not a list

- **WHEN** a `reference-list` field holds the ID of one entity as a string
- **THEN** the model is not correct, and the problem names the entity, the field, and the type `reference-list`

#### Scenario: An item that is not an entity ID

- **WHEN** a `reference-list` field holds `["hero"]`
- **THEN** the model is not correct, and the problem names the entity, the field, and the index `0` of the item

#### Scenario: An item that names no entity

- **WHEN** a `reference-list` field holds the ID `e_00000000-0000-4000-8000-000000000000` at the index `1`, and no entity has that ID
- **THEN** the model is not correct, and the problem names the entity, the field, the ID, and the index `1`

#### Scenario: An ID two times

- **WHEN** a `reference-list` field holds the ID of `goat` at the index `0` and at the index `2`
- **THEN** the model is not correct, and the problem names the entity, the field, the ID of `goat`, and the index `2`

#### Scenario: A list that names its own entity

- **WHEN** a `reference-list` field of the entity `deck` holds the ID of `deck`
- **THEN** the model is correct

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
