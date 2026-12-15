# wishem/core/model Specification

## Purpose

Defines the data of a Wishem model, how its things are identified, and which rules make a model correct. These rules apply to each host, with or without files.

## Requirements

### Requirement: A model is definitions and authored state

A model SHALL be data with three parts: `definitions`, a list of component types, `entities`, the authored state as a list of entities, and `assets`, a list of assets. Model data MAY omit `assets`. A model with no component types, no entities, and no assets SHALL be correct. Data that does not have this shape SHALL NOT be a correct model.

#### Scenario: A model with one component type and one entity

- **WHEN** the data holds one component type in `definitions` and one entity in `entities` that uses it
- **THEN** the model is correct

#### Scenario: An empty model

- **WHEN** `definitions` and `entities` are empty lists
- **THEN** the model is correct

#### Scenario: Data of the wrong shape

- **WHEN** `entities` is not a list
- **THEN** the model is not correct, and the problem names `entities`

#### Scenario: A model with an asset

- **WHEN** the data holds one component type in `definitions`, no entity, and one asset in `assets` that uses it
- **THEN** the model is correct

### Requirement: Definitions are data

A component type SHALL be declared as data with an `id`, a `label`, and a list of `fields`. Each field SHALL have an `id`, a `label`, and a `type`. The field types SHALL be `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, `image-list`, `component`, and `component-list`. A `bytes` field SHALL also have `accept`. A field of the type `asset`, `asset-list`, `component`, or `component-list` MAY have `requires`. A definition SHALL NOT need program code.

#### Scenario: A component type with one field

- **WHEN** a definition is `{ "id": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34", "label": "AppBar", "fields": [{ "id": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62", "label": "title", "type": "string" }] }`
- **THEN** the model has a component type with the label `AppBar` and one string field with the label `title`

#### Scenario: A component type with each field type

- **WHEN** a component type has eleven fields with the types `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, `asset-list`, `image-list`, `component`, and `component-list`
- **THEN** the model is correct, and each field has its type

#### Scenario: A field type that is not known

- **WHEN** a field has the type `date`
- **THEN** the model is not correct, and the problem names the component type, the field, and the eleven field types

### Requirement: IDs do not change and labels can change

Each component type, field, entity, asset, and component SHALL have an ID with three parts: a prefix for the kind of thing, an underscore, and a UUID in lowercase. The prefix SHALL be `ct` for a component type, `fld` for a field, `e` for an entity, `a` for an asset, and `c` for a component. Each component type and each field SHALL have a label that is a string with one character or more. The authored state SHALL refer to a component type and to a field only by ID.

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

- **WHEN** two component types, two fields of one component type, two entities, two assets, or two components have the same ID
- **THEN** the model is not correct, and the problem names the ID

#### Scenario: A component with the ID of an entity

- **WHEN** a component has the ID `e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2`
- **THEN** the model is not correct, and the problem names the component and the prefix `c_`

#### Scenario: An empty label

- **WHEN** a field has the label `""`
- **THEN** the model is not correct, and the problem names the field

#### Scenario: An asset with the ID of an entity

- **WHEN** an asset has the ID `e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2`
- **THEN** the model is not correct, and the problem names the asset and the prefix `a_`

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

The value of `enabled` of an entity, of an asset, and of a component SHALL be `true` or `false`. When an entity, an asset, or a component has no `enabled`, the value SHALL be `true`. The model that the validation gives SHALL hold `enabled` for each entity, for each asset, and for each component.

#### Scenario: No flag

- **WHEN** an entity and its component have no `enabled` key
- **THEN** the model is correct, and the validated model holds `enabled: true` for the entity and for the component

#### Scenario: A disabled component

- **WHEN** a component has `enabled: false`
- **THEN** the model is correct, and the validated model holds `enabled: false` for that component

#### Scenario: A flag that is not a boolean

- **WHEN** an entity has `enabled: "no"`
- **THEN** the model is not correct, and the problem names the entity and `enabled`

#### Scenario: A disabled asset

- **WHEN** an asset has `enabled: false`
- **THEN** the model is correct, and the validated model holds `enabled: false` for that asset

### Requirement: A component is enabled only when its entity is enabled

A component of an entity SHALL take part in the construct only when the component and its entity both have `enabled: true`. The core package SHALL give one function that gives the components of an entity that take part, in their order, so that each consumer applies the same rule. The function SHALL apply the same rule to the components of an asset.

#### Scenario: A disabled entity

- **WHEN** an entity has `enabled: false`, and each of its components has `enabled: true`
- **THEN** the function gives no component for that entity

#### Scenario: One disabled component

- **WHEN** an enabled entity has the components `a`, `b`, and `c`, and `b` has `enabled: false`
- **THEN** the function gives `a` and then `c`

#### Scenario: A disabled asset

- **WHEN** an asset has `enabled: false`, and each of its components has `enabled: true`
- **THEN** the function gives no component for that asset

### Requirement: The ID of a component is unique in the model

The ID of a component SHALL be unique in the model, not only in its entity or its asset. A component of an entity and a component of an asset SHALL NOT have the same ID. An input addresses a component by this ID alone.

#### Scenario: Two components of different entities with one ID

- **WHEN** a component of the first entity and a component of the second entity have the same ID
- **THEN** the model is not correct, and the problem names the second entity and the ID

#### Scenario: A component of an entity and a component of an asset with one ID

- **WHEN** a component of an entity and a component of an asset have the same ID
- **THEN** the model is not correct, and the problem names the asset and the ID

### Requirement: An asset has an ID and an ordered list of components

The `assets` of a model SHALL be a list of assets. An asset SHALL have the form of an entity: an `id`, an optional `enabled`, and a `components` list. Each component of an asset SHALL follow the rules of a component of an entity. When model data has no `assets` key, the model SHALL have no asset, and the validated model SHALL hold `assets: []`. The order of the assets SHALL be part of the model.

#### Scenario: An asset with one component

- **WHEN** `assets` holds `{ "id": "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f", "components": [{ "id": "c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a", "type": "<ID of Image>", "fields": {} }] }`
- **THEN** the model is correct, and the validated asset holds `enabled: true` and the component with `enabled: true`

#### Scenario: No assets key

- **WHEN** model data holds `definitions` and `entities` and no `assets`
- **THEN** the model is correct, and the validated model holds `assets: []`

#### Scenario: Assets that are not a list

- **WHEN** `assets` is an object
- **THEN** the model is not correct, and the problem names `assets`

#### Scenario: A component of an asset of a type that is not defined

- **WHEN** a component of an asset has a `type` that is not the ID of a component type of the model
- **THEN** the model is not correct, and the problem names the asset, the component, and the `type`, at a path that starts with `assets` and the index of the asset

#### Scenario: Two models with the assets in a different order

- **WHEN** two models are the same, except that their two assets are in the other order
- **THEN** `isEqual` gives `false` for the two models

#### Scenario: Two assets with one ID

- **WHEN** two assets have the same ID
- **THEN** the model is not correct, and the problem names the second asset and the ID

### Requirement: A value of a bytes field is a content hash

A value of a `bytes` field SHALL be a string: `sha256-` and 64 hexadecimal digits in lowercase. The value SHALL NOT be the bytes. The validation SHALL NOT check that bytes with that hash exist. The core package SHALL give one function that tells whether a value has this form.

#### Scenario: A content hash

- **WHEN** a `bytes` field holds `sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`
- **THEN** the model is correct

#### Scenario: A hash in uppercase

- **WHEN** a `bytes` field holds `sha256-E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855`
- **THEN** the model is not correct, and the problem names the entity or the asset, the field, and the form `sha256-`

#### Scenario: A value that is not a string

- **WHEN** a `bytes` field holds `42`
- **THEN** the model is not correct, and the problem names the field and the type `bytes`

#### Scenario: A hash of a different length

- **WHEN** a `bytes` field holds `sha256-e3b0c442`
- **THEN** the model is not correct

### Requirement: A bytes field has a list of the media types that it accepts

The definition of a `bytes` field SHALL have `accept`, a list of one media type or more. Each media type SHALL be `<type>/<subtype>`, `<type>/*`, or `*/*`, in lowercase. The core package SHALL give one function that tells whether a list `accept` accepts one media type, so that each consumer applies the same rule.

#### Scenario: A field that accepts each image

- **WHEN** a `bytes` field has `accept: ["image/*"]`
- **THEN** the model is correct, the function gives `true` for `image/png`, and `false` for `audio/ogg`

#### Scenario: Each media type

- **WHEN** a list `accept` is `["*/*"]`
- **THEN** the function gives `true` for `image/png` and for `audio/ogg`

#### Scenario: One media type

- **WHEN** a list `accept` is `["image/png"]`
- **THEN** the function gives `true` for `image/png` and `false` for `image/jpeg`

#### Scenario: No list accept

- **WHEN** a `bytes` field has no `accept`, or `accept: []`
- **THEN** the model is not correct, and the problem names the field and `accept`

#### Scenario: A media type of the wrong form

- **WHEN** a `bytes` field has `accept: ["image"]`, `["*/png"]`, or `["Image/PNG"]`
- **THEN** the model is not correct, and the problem names the field and the index of the media type in `accept`

### Requirement: A value of an asset field is the ID of an asset

A value of an `asset` field SHALL be the ID of an asset of the same model. An `asset` field SHALL be able to be a field of a component of an entity or of an asset. The asset that a value names MAY be the asset that holds the value.

#### Scenario: An entity that uses an asset

- **WHEN** an `asset` field of a component of an entity holds the ID of an asset of the model
- **THEN** the model is correct

#### Scenario: An ID that no asset has

- **WHEN** an `asset` field holds `a_00000000-0000-4000-8000-000000000000`, and no asset has that ID
- **THEN** the model is not correct, and the problem names the entity, the field, and the ID

#### Scenario: The ID of an entity

- **WHEN** an `asset` field holds the ID of an entity
- **THEN** the model is not correct, and the problem names the field and the prefix `a_`

#### Scenario: An asset that names an asset

- **WHEN** an `asset` field of a component of the asset `sheet` holds the ID of the asset `palette`
- **THEN** the model is correct

### Requirement: An asset field can require a component type

The definition of an `asset` field MAY have `requires`, the ID of a component type of the model. When it has `requires`, the asset that a value names SHALL have a component of that type. The flag `enabled` of that component and of the asset SHALL NOT change this rule.

#### Scenario: An asset with an image

- **WHEN** an `asset` field requires the component type `Image`, and its value names an asset that has an `Image` component
- **THEN** the model is correct

#### Scenario: An asset with no image

- **WHEN** an `asset` field requires the component type `Image`, and its value names an asset that has no `Image` component
- **THEN** the model is not correct, and the problem names the entity, the field, the asset, and the label `Image`

#### Scenario: A disabled image

- **WHEN** an `asset` field requires the component type `Image`, and the `Image` component of the asset that it names has `enabled: false`
- **THEN** the model is correct

#### Scenario: A component type that is not defined

- **WHEN** an `asset` field has `requires` with an ID that is not the ID of a component type of the model
- **THEN** the model is not correct, and the problem names the field and `requires`

### Requirement: The keys accept and requires belong to their field types

Only a `bytes` field SHALL have `accept`, and only a field of the type `asset`, `asset-list`, `component`, or `component-list` SHALL have `requires`. For an `asset` field and an `asset-list` field, `requires` SHALL be the ID of a component type. For a `component` field and a `component-list` field, it SHALL be a list of requirement items. A different field with one of these keys SHALL make the model incorrect. The validated model SHALL hold `accept` and `requires` for their fields.

#### Scenario: A string field with accept

- **WHEN** a `string` field has `accept: ["image/*"]`
- **THEN** the model is not correct, and the problem names the field, `accept`, and the type `bytes`

#### Scenario: A reference field with requires

- **WHEN** a `reference` field has `requires`
- **THEN** the model is not correct, and the problem names the field, `requires`, and the types `asset`, `asset-list`, `component`, and `component-list`

#### Scenario: An asset field with a list

- **WHEN** an `asset` field has `requires: [{ "name": "image", "type": "bytes" }]`
- **THEN** the model is not correct, and the problem names the field and `requires`

#### Scenario: The validated model holds a requirement

- **WHEN** a `component` field has `requires: [{ "name": "image", "type": "bytes", "accept": "image/*" }]`, and the model is correct
- **THEN** the field of the validated model holds the same `requires`

#### Scenario: An asset-list field with a list

- **WHEN** an `asset-list` field has `requires: [{ "name": "image", "type": "bytes" }]`
- **THEN** the model is not correct, and the problem names the field and `requires`

#### Scenario: A component-list field with a list

- **WHEN** a `component-list` field has `requires: [{ "name": "output", "type": "image-list" }]`, and the model is correct
- **THEN** the field of the validated model holds the same `requires`

### Requirement: A use of an asset reads its enabled components

The core package SHALL give one function that gets a model, the ID of an asset, and the ID of a component type, and gives the first component of that type that takes part. A component of an asset SHALL take part only when the component and its asset have `enabled: true`. When the asset does not exist, is disabled, or has no such component that takes part, the function SHALL give no component.

#### Scenario: An enabled image

- **WHEN** an enabled asset has an enabled `Image` component
- **THEN** the function gives that component

#### Scenario: A disabled asset

- **WHEN** an asset with an enabled `Image` component has `enabled: false`
- **THEN** the function gives no component

#### Scenario: Two images, the first one disabled

- **WHEN** an enabled asset has two `Image` components, and the first one has `enabled: false`
- **THEN** the function gives the second component

### Requirement: An asset gets no event and takes no place in a construct

An asset SHALL get no event, SHALL have no place in the model order, and no renderer SHALL draw it. The model order SHALL be the order of the entities only. A component of an asset SHALL take part in a construct only through a field that names its asset.

#### Scenario: A handler for the type of a component of an asset

- **WHEN** a script has a handler for the component type `Counter`, and only an asset has a `Counter` component
- **THEN** the hub applies a tick, no handler gets an event, and the part of the store is the same object as before

#### Scenario: A view for the type of a component of an asset

- **WHEN** a renderer has a view for the component type `Image`, and only an asset has an `Image` component
- **THEN** the renderer draws nothing for that component

### Requirement: A value of a component field is the ID of a component

A value of a `component` field SHALL be a string with the prefix `c_` and a UUID in lowercase. A value of a different form SHALL make the model incorrect. A `component` field SHALL be able to be a field of a component of an entity or of an asset. The value MAY name a component of an entity or of an asset, and MAY name the component that holds the value.

#### Scenario: A reference to a component of an asset

- **WHEN** a `component` field of a component of an entity holds the ID of a component of an asset of the model
- **THEN** the model is correct, and the validation gives no warning for the field

#### Scenario: A reference to its own component

- **WHEN** a `component` field holds the ID of the component that holds the field
- **THEN** the model is correct

#### Scenario: The ID of an entity

- **WHEN** a `component` field holds the ID of an entity
- **THEN** the model is not correct, and the problem names the field and the prefix `c_`

#### Scenario: A value that is not a string

- **WHEN** a `component` field holds the value `42`
- **THEN** the model is not correct, and the problem names the field and the type `component`

### Requirement: A component field can require fields of its target

The `requires` of a `component` field SHALL be a list. Each item SHALL be an object with a `name` and a `type`. The `name` SHALL be a prop name: a letter, then letters and digits. No `name` SHALL be in one list two times. The `type` SHALL be a field type. An empty list SHALL be correct. A list that does not obey these rules SHALL make the model incorrect.

#### Scenario: A requirement of an image

- **WHEN** a `component` field has `requires: [{ "name": "image", "type": "bytes", "accept": "image/*" }]`
- **THEN** the model is correct

#### Scenario: A requirement that is not a list

- **WHEN** a `component` field has `requires: "image"`
- **THEN** the model is not correct, and the problem names the field and `requires`

#### Scenario: A name that is not a prop name

- **WHEN** an item of `requires` has the name `the image` or `2d`
- **THEN** the model is not correct, and the problem names the field, the index of the item, and the name

#### Scenario: A name two times

- **WHEN** two items of `requires` have the name `image`
- **THEN** the model is not correct, and the problem names the field and the name `image`

#### Scenario: A type that is not known

- **WHEN** an item of `requires` has the type `date`
- **THEN** the model is not correct, and the problem names the field, the index of the item, and each member of `FIELD_TYPES`

### Requirement: An item of the type bytes can have accept

An item of `requires` of the type `bytes` MAY have `accept`: one media type, `<type>/<subtype>`, `<type>/*`, or `*/*`, in lowercase. An item of a different type SHALL NOT have `accept`. An item that does not obey these rules SHALL make the model incorrect.

#### Scenario: accept on an item that is not bytes

- **WHEN** an item of `requires` has the type `string` and `accept: "image/*"`
- **THEN** the model is not correct, and the problem names the field, the index of the item, `accept`, and the type `bytes`

#### Scenario: A media type of the wrong form

- **WHEN** an item of `requires` has the type `bytes` and `accept: "image"`
- **THEN** the model is not correct, and the problem names the field, the index of the item, and the media type

### Requirement: A component meets a requirement by the names and the types of its fields

A component SHALL meet a requirement when, for each item, the matching field of its component type has the `type` of the item. The matching field SHALL be the first field whose label is equal to the `name`, character for character, and else the first field whose prop name (the sidecar name of the label, `tileSize` for `Tile size`) is equal to the `name`. The flag `enabled` of the target and of its owner SHALL NOT change this rule.

#### Scenario: A target with an image field

- **WHEN** a requirement is `[{ "name": "image", "type": "bytes", "accept": "image/*" }]`, and the component type of the target has the field `image` of the type `bytes` with `accept: ["image/*"]`
- **THEN** the target meets the requirement

#### Scenario: A field with a different name

- **WHEN** the field `image` of the target has the label `picture`
- **THEN** the target does not meet the requirement

#### Scenario: A field of a different type

- **WHEN** the field `image` of the target has the type `string`
- **THEN** the target does not meet the requirement

#### Scenario: A label with a space

- **WHEN** the requirement is `[{ "name": "tileSize", "type": "number" }]`, and the component type of the target has the field `Tile size` of the type `number`
- **THEN** the target meets the requirement, and the name `tileSize` maps to the ID of the field `Tile size`

#### Scenario: A label in a different case

- **WHEN** the requirement has the name `image`, and the field of the target has the label `Image` and the type `bytes`
- **THEN** the target meets the requirement, because the prop name of `Image` is `image`

#### Scenario: A name that is not the prop name of the label

- **WHEN** the requirement has the name `Image`, and the only field of the target has the label `image` and the type `bytes`
- **THEN** the target does not meet the requirement, because the label is not equal to the name and the prop name of the label is `image`

#### Scenario: An equal label comes before a prop name

- **WHEN** the requirement is `[{ "name": "tileSize", "type": "number" }]`, and the component type of the target has the field `Tile size` of the type `string` and then the field `tileSize` of the type `number`
- **THEN** the matching field is `tileSize`, and the target meets the requirement

#### Scenario: Two fields with one prop name

- **WHEN** the requirement is `[{ "name": "tileSize", "type": "number" }]`, and the component type of the target has the field `Tile size` of the type `string` and then the field `tile-size` of the type `number`
- **THEN** the matching field is `Tile size`, and the target does not meet the requirement

#### Scenario: A disabled target

- **WHEN** the target meets the requirement and has `enabled: false`
- **THEN** the target meets the requirement

### Requirement: An item with accept needs a field that accepts its media types

An item with `accept` SHALL match only a field whose `accept` holds an item that covers the `accept` of the item. `*/*` SHALL cover each media type. `<type>/*` SHALL cover `<type>/*` and each `<type>/<subtype>`. `<type>/<subtype>` SHALL cover only itself.

#### Scenario: A field that accepts less

- **WHEN** the field `image` of the target has `accept: ["image/png"]`, and the item has `accept: "image/*"`
- **THEN** the target does not meet the requirement

#### Scenario: A field that accepts more

- **WHEN** the field `image` of the target has `accept: ["*/*"]`, and the item has `accept: "image/*"`
- **THEN** the target meets the requirement

### Requirement: A reference that is not valid is a warning

A reference SHALL NOT be valid when no component of the model and of its targets has its ID, or when its target does not meet the requirement of the field. The validation SHALL give a warning for each such reference, and SHALL NOT give an error. The model SHALL be correct, and the validated model SHALL hold the value. The warning SHALL name the entity or the asset that holds the field, the field, and the ID, and, for a requirement, the first item that the target does not meet.

#### Scenario: A target that does not exist

- **WHEN** a `component` field holds `c_00000000-0000-4000-8000-000000000000`, and no component has that ID
- **THEN** the model is correct, the validated model holds the value, and one warning names the entity, the field, and the ID

#### Scenario: A target after a rename of its field

- **WHEN** a `component` field requires the field `image` of the type `bytes`, and the label of that field of the target is `picture`
- **THEN** the model is correct, and one warning names the entity, the field, the ID, the label of the component type of the target, and the item `image` of the type `bytes`

#### Scenario: The path of the warning

- **WHEN** the reference that is not valid is the field `target` of the first component of the second entity
- **THEN** the path of the warning is `["entities", 1, "components", 0, "fields", "<ID of the field target>"]`

### Requirement: The validation can check a reference against other models

The validation SHALL take an option `targets`: a list of other correct models. A `component` value SHALL find its target in the model first, and then in each model of `targets`, in their order. A reference whose target is in a model of `targets`, and meets the requirement, SHALL be valid. With no `targets`, the validation SHALL use only the model.

#### Scenario: A workbench reference to the product

- **WHEN** a field of the workbench model names a component of the product model, and the validation gets the product model in `targets`
- **THEN** the validation gives no warning for the field

#### Scenario: The same model with no targets

- **WHEN** the validation gets the same workbench model with no `targets`
- **THEN** the model is correct, and one warning names the field and the ID

### Requirement: The core gives the lookup of the target of a reference

The core package SHALL give a function that gets a list of named models, the definition of a `component` field, and a value. It SHALL give the target: the name of its model, its entity or asset, its component, and its component type, with a map from each name of the requirement to the ID of the field of the target. When the reference is not valid, it SHALL give the reason: no target, or the first item that the target does not meet.

#### Scenario: A valid reference into the product

- **WHEN** the list is the workbench model as `store` and the product model as `product`, and a field of the workbench names the `Sprite` component of an asset of the product
- **THEN** the function gives the model `product`, the asset, the component, the type `Sprite`, and the map from `image` to the ID of the field `image` of `Sprite`

#### Scenario: A reference after a rename

- **WHEN** the label of the field `image` of the target is `picture`
- **THEN** the function gives the reason "requirement" with the item `image` of the type `bytes`

### Requirement: The core gives the components that meet a requirement

The core package SHALL give a function that gets a list of named models and the definition of a `component` field, and gives each component of the models that meets the requirement of the field, in the order of the models and of their entities, assets, and components.

#### Scenario: The components that meet a requirement

- **WHEN** the product has a `Sprite` component with the field `image` of the type `bytes`, and a `Caption` component with the field `image` of the type `string`
- **THEN** the list of the components that meet the requirement `[{ "name": "image", "type": "bytes" }]` holds the `Sprite` component and not the `Caption` component

### Requirement: A value of an asset-list field is a list of asset IDs

A value of an `asset-list` field SHALL be a JSON list. Each item SHALL be the ID of an asset of the same model, by the rules of an `asset` value. No ID SHALL be in one list two times. An empty list SHALL be a correct value, and it SHALL be different from an omitted field. The order of the items SHALL be part of the value. The field SHALL be able to be a field of a component of an entity or of an asset.

#### Scenario: A list of two assets

- **WHEN** an `asset-list` field of the entity `generator` holds the IDs of the assets `first` and `second`
- **THEN** the model is correct, and the value holds the two IDs in that order

#### Scenario: An empty list

- **WHEN** an `asset-list` field holds `[]`
- **THEN** the model is correct, and the component holds the field with the value `[]`

#### Scenario: A value that is not a list

- **WHEN** an `asset-list` field holds the ID of one asset as a string
- **THEN** the model is not correct, and the problem names the entity, the field, and the type `asset-list`

#### Scenario: An item that is not an asset ID

- **WHEN** an `asset-list` field holds the ID of an entity at the index `0`
- **THEN** the model is not correct, and the problem names the entity, the field, the index `0`, and the prefix `a_`

#### Scenario: An item that is not a string

- **WHEN** an `asset-list` field holds the number `7` at the index `1`
- **THEN** the model is not correct, and the problem names the entity, the field, and the index `1`

#### Scenario: An item that names no asset

- **WHEN** an `asset-list` field holds `a_00000000-0000-4000-8000-000000000000` at the index `1`, and no asset of the model has that ID
- **THEN** the model is not correct, and the problem names the entity, the field, the ID, and the index `1`

#### Scenario: An ID two times

- **WHEN** an `asset-list` field holds the ID of `first` at the index `0` and at the index `2`
- **THEN** the model is not correct, and the problem names the entity, the field, the ID of `first`, and the index `2`

#### Scenario: A list in an asset that names itself

- **WHEN** an `asset-list` field of a component of the asset `sheet` holds the ID of `sheet`
- **THEN** the model is correct

### Requirement: An asset-list field can require a component type

The definition of an `asset-list` field MAY have `requires`, the ID of a component type of the model. When it has `requires`, each asset that an item names SHALL have a component of that type. The flag `enabled` of that component and of the asset SHALL NOT change this rule.

#### Scenario: Two images

- **WHEN** an `asset-list` field requires the component type `Image`, and each of its two items names an asset with an `Image` component
- **THEN** the model is correct

#### Scenario: One item with no image

- **WHEN** an `asset-list` field requires the component type `Image`, and its item at the index `1` names an asset with no `Image` component
- **THEN** the model is not correct, and the problem names the entity, the field, the index `1`, the asset, and the label `Image`

#### Scenario: A component type that is not defined

- **WHEN** an `asset-list` field has `requires` with an ID that is not the ID of a component type of the model
- **THEN** the model is not correct, and the problem names the field and `requires`

### Requirement: The time of the validation grows with the size of the model

The validation SHALL find the field definition of each value and the asset of each use in a time that does not grow with the number of fields of the type or with the number of assets. When two fields of a component type have one ID, or two assets have one ID, the validation SHALL use the first one, and the messages SHALL be the same as before.

#### Scenario: Many fields and many values

- **WHEN** a test calls `validateModel` for a model whose component type has 2000 fields and whose components hold 2000 values, with a spy that counts the items of each search (`find`, `some`, `filter`, `includes`, and the others) of an array with 100 items or more
- **THEN** the count is less than 5 times 2000, and a search of the 2000 fields for each value counts 2000 times 2000

#### Scenario: Many assets and many uses

- **WHEN** a test calls `validateModel` for a model with 2000 assets and 2000 uses that name them (one test with `asset` values, and one with `asset-list` items), with the same spy
- **THEN** the count is less than 5 times 2000, and a search of the 2000 assets for each use counts 2000 times 2000

### Requirement: A value of an image-list field is a list of image items

A value of an `image-list` field SHALL be a JSON list. Each item SHALL be an object with the key `image`, the key `notes`, and optionally the key `candidate`, and with no other key. An empty list SHALL be a correct value, and it SHALL be different from an omitted field. The order of the items SHALL be part of the value. Two items MAY be equal. The field SHALL be able to be a field of a component of an entity or of an asset.

#### Scenario: A list of two items

- **WHEN** an `image-list` field of the entity `snap` holds `[{ "image": H1, "candidate": first, "notes": {} }, { "image": H2, "notes": { "changed": 12 } }]`
- **THEN** the model is correct, and the value holds the two items in that order

#### Scenario: An empty list

- **WHEN** an `image-list` field holds `[]`
- **THEN** the model is correct, and the component holds the field with the value `[]`

#### Scenario: A value that is not a list

- **WHEN** an `image-list` field holds one item object, not in a list
- **THEN** the model is not correct, and the problem names the entity, the field, and the type `image-list`

#### Scenario: An item that is not an object

- **WHEN** an `image-list` field holds the hash `H1` as a string at the index `0`
- **THEN** the model is not correct, and the problem names the entity, the field, and the index `0`

#### Scenario: An item with a different key

- **WHEN** the item at the index `1` has the key `reason`
- **THEN** the model is not correct, and the problem names the entity, the field, the index `1`, and the key `reason`

#### Scenario: The same item two times

- **WHEN** an `image-list` field holds two items with the same `image`, the same `candidate`, and the same `notes`
- **THEN** the model is correct

### Requirement: The image of an item is a content hash

The `image` of an item SHALL be a content hash, by the rules of a `bytes` value. The validation of the model SHALL NOT check that bytes with the hash exist.

#### Scenario: A hash in uppercase

- **WHEN** the item at the index `0` has an `image` with uppercase hexadecimal digits
- **THEN** the model is not correct, and the problem names the entity, the field, the index `0`, and `image`

#### Scenario: No image

- **WHEN** the item at the index `0` has no key `image`
- **THEN** the model is not correct, and the problem names the entity, the field, the index `0`, and `image`

### Requirement: The candidate of an item is an asset of the same model

The `candidate` of an item SHALL be the ID of an asset of the same model, by the rules of an `asset` value. An item with no `candidate` SHALL be correct. Each item with a `candidate` SHALL be one use of that asset.

#### Scenario: A candidate that names no asset

- **WHEN** the item at the index `1` has `candidate` `a_00000000-0000-4000-8000-000000000000`, and no asset of the model has that ID
- **THEN** the model is not correct, and the problem names the entity, the field, the index `1`, `candidate`, and the ID

#### Scenario: A candidate with the value undefined

- **WHEN** the item at the index `0` has the key `candidate` with the value `undefined`
- **THEN** the model is correct, and the item of the model has no key `candidate`

#### Scenario: A candidate that is an entity ID

- **WHEN** the item at the index `0` has the ID of an entity as `candidate`
- **THEN** the model is not correct, and the problem names the index `0`, `candidate`, and the prefix `a_`

#### Scenario: Two items of one candidate

- **WHEN** two items name the asset `first` as `candidate`
- **THEN** the model is correct

### Requirement: The notes of an item are a record of simple values

The `notes` of an item SHALL be an object. Each key SHALL be a text that is not empty. Each value SHALL be a string, a finite number, or a boolean. An empty object SHALL be correct. The order of the keys SHALL NOT be part of the value.

#### Scenario: A note with a number and a note with a text

- **WHEN** the item has `notes` `{ "changed": 12, "dropped": "fills 40 %" }`
- **THEN** the model is correct

#### Scenario: A note with an object

- **WHEN** the item at the index `0` has `notes` `{ "size": { "width": 32 } }`
- **THEN** the model is not correct, and the problem names the entity, the field, the index `0`, and the note `size`

#### Scenario: A note named **proto**

- **WHEN** the item has `notes` with the own key `__proto__` and the value `1`
- **THEN** the model is correct, and the notes of the item of the model have the own key `__proto__` with the value `1`

#### Scenario: No notes

- **WHEN** the item at the index `0` has no key `notes`
- **THEN** the model is not correct, and the problem names the index `0` and `notes`

#### Scenario: Notes in a different key order

- **WHEN** a value holds `{ "a": 1, "b": 2 }` as notes, and a second value is equal except for `{ "b": 2, "a": 1 }`
- **THEN** `isEqual` gives `true` for the two values

### Requirement: An image-list field has no accept and no requires

An `image-list` field SHALL NOT have `accept` or `requires`. A field with one of them SHALL make the model incorrect, with the problem of a field of a type that does not have that key.

#### Scenario: An image-list field with requires

- **WHEN** an `image-list` field has `requires` with the ID of a component type
- **THEN** the model is not correct, and the problem names the field, `requires`, and the types `asset`, `asset-list`, and `component`

#### Scenario: An image-list field with accept

- **WHEN** an `image-list` field has `accept: ["image/png"]`
- **THEN** the model is not correct, and the problem names the field, `accept`, and the type `bytes`

### Requirement: A list of images and one image do not meet each other

A requirement item of a `component` field MAY have the type `image-list`, and SHALL have no `accept`. Such an item SHALL match only an `image-list` field. An item of the type `bytes` SHALL NOT match an `image-list` field. A reference whose target does not meet its requirement for this reason SHALL be a reference that is not valid.

#### Scenario: A list into one image

- **WHEN** a `component` field requires `[{ "name": "images", "type": "image-list" }]`, and it names an `Image` component whose field `images` has the type `bytes`
- **THEN** the model is correct with a warning that names the component and `"images" of the type "image-list"`

#### Scenario: One image into a list

- **WHEN** a `component` field requires `[{ "name": "image", "type": "bytes", "accept": "image/*" }]`, and it names a component whose field `image` has the type `image-list`
- **THEN** the model is correct with a warning that names the component and `"image" of the type "bytes" that accepts "image/*"`

#### Scenario: A list into a list

- **WHEN** a `component` field requires `[{ "name": "images", "type": "image-list" }]`, and it names a component whose field `images` has the type `image-list`
- **THEN** the model is correct with no warning

#### Scenario: An image-list item with accept

- **WHEN** a requirement item has the type `image-list` and `accept: "image/*"`
- **THEN** the model is not correct, and the problem names the item and `accept`

### Requirement: A cycle of component references is a warning

The validation SHALL give one warning for each group of components whose `component` fields refer, in a cycle, to components of the same model, also a component that refers to itself. It SHALL NOT give an error. The model SHALL be correct. The warning SHALL name the field of the first component of the group in the model order, and the components of one cycle, in the format of `describeComponentCycle`.

#### Scenario: Two components refer to each other

- **WHEN** the field `next` of the component `A` holds `B`, and the field `next` of `B` holds `A`
- **THEN** the model is correct, and one warning says `Entity <entity of A> has the field "next" of "Stage", which refers to the component "B", and the component references make a cycle: A -> B -> A`

#### Scenario: A component refers to itself

- **WHEN** the field `next` of the component `A` holds `A`
- **THEN** the model is correct, and one warning ends with `make a cycle: A -> A`

#### Scenario: A chain with no cycle

- **WHEN** `A` refers to `B`, `B` refers to `C`, and `C` has no value in `next`
- **THEN** the validation gives no warning of a cycle

#### Scenario: Two cycles

- **WHEN** `A` and `B` refer to each other, and `C` and `D` refer to each other
- **THEN** the validation gives two warnings of a cycle

#### Scenario: A reference to a different model

- **WHEN** a component refers to a component of a model of the option `targets`
- **THEN** that reference is not part of a cycle

### Requirement: The text of a long cycle is short

`describeComponentCycle(ids)` SHALL join the IDs with `->` and one space on each side of it. For a list of more than 6 IDs, it SHALL give the first 5 IDs, then `... (<n> components) ->`, and the last ID, where `<n>` is the number of distinct components.

#### Scenario: A cycle of 20000 components

- **WHEN** a cycle has the components `c1` to `c20000`
- **THEN** the text is `c1 -> c2 -> c3 -> c4 -> c5 -> ... (20000 components) -> c1`

### Requirement: The cycle check of a large model is linear

The validation SHALL look up the target of each `component` reference in one map of the component IDs, SHALL visit each component and each `component` reference a fixed number of times for the reference check and the cycle check, and SHALL use no recursion that grows with the length of a chain.

#### Scenario: A ring of 20000 components

- **WHEN** a model has 20000 entities with one component each, and each `next` refers to the next component, and the last to the first
- **THEN** the validation gives one warning of a cycle, throws no `RangeError`, and ends in the time limit of the test

#### Scenario: The time grows with the size

- **WHEN** the validation runs for a ring of 5000 and for a ring of 20000 components
- **THEN** the time for 20000 is at most 12 times the time for 5000

### Requirement: A number field can be smooth

A field of the type `number` MAY have the key `smooth` with the value `true` or `false`. A field with `smooth: true` is a smooth field: a renderer MAY draw its value between two ticks. A field with no key `smooth`, or with `smooth: false`, jumps: a renderer draws each new value at once. The validated model SHALL hold `smooth: true` for a smooth field, and SHALL hold no key `smooth` for each other field.

#### Scenario: A smooth number field

- **WHEN** the `number` field `x` of the type `Ball` has `smooth: true`, and the model is otherwise correct
- **THEN** the model is correct, and the field `x` of the validated model holds `smooth: true`

#### Scenario: A field that is not smooth

- **WHEN** the `number` field `x` has `smooth: false`
- **THEN** the model is correct, and the field `x` of the validated model has no key `smooth`

### Requirement: The key smooth is correct only on a number field

A field of a different type with the key `smooth`, and a key `smooth` whose value is not `true` or `false`, SHALL make the model incorrect. The key SHALL NOT change which values the field can hold.

#### Scenario: A string field with smooth

- **WHEN** a `string` field `name` has `smooth: true`
- **THEN** the model is not correct, and the problem names the field `name`, `smooth`, and the type `number`

#### Scenario: A value that is not true or false

- **WHEN** a `number` field `x` has `smooth: "yes"`
- **THEN** the model is not correct, and the problem names the field `x`, `smooth`, and the value `"yes"`

#### Scenario: The values of a smooth field

- **WHEN** the field `x` has `smooth: true`, and a component holds `12.5` for `x`
- **THEN** the model is correct, and a component that holds the text `"12"` for `x` makes the model incorrect, as for each `number` field

### Requirement: The problem of two owners with one ID names the second owner

When two entities, or two assets, have the same ID, the path of the problem SHALL name the second entity or the second asset as a whole: the list and the index, with no `id` after them. The message SHALL stay as it is.

#### Scenario: Two entities with one ID

- **WHEN** the entities at the index 0 and the index 1 have the same ID
- **THEN** the model is not correct, and the problem has the path `['entities', 1]` and the message that names the entity and the ID

#### Scenario: Two assets with one ID

- **WHEN** the assets at the index 0 and the index 2 have the same ID
- **THEN** the problem has the path `['assets', 2]`

#### Scenario: The thing of the problem

- **WHEN** two entities have the same ID
- **THEN** the thing of the problem has the kind `entity` and the label of the second entity

### Requirement: A value of a component-list field is a list of component IDs

A value of a `component-list` field SHALL be a list of strings, each with the prefix `c_` and a UUID in lowercase. The list SHALL keep its order, and MAY be empty. A value that is not a list, an item of a different form, and one ID two times in a list SHALL make the model incorrect. A `component-list` field SHALL be able to be a field of a component of an entity or of an asset. An item MAY name a component of an entity or of an asset.

#### Scenario: A list of two components

- **WHEN** a `component-list` field holds the IDs of two components of entities of the model
- **THEN** the model is correct, and the validated value holds the two IDs in the same order

#### Scenario: One ID two times

- **WHEN** a `component-list` field holds the same ID two times
- **THEN** the model is not correct, and the problem names the field and the ID

#### Scenario: A value that is not a list

- **WHEN** a `component-list` field holds the ID of one component as a string
- **THEN** the model is not correct, and the problem names the field and the type `component-list`

### Requirement: An item of a component-list that is not valid is a warning

The `requires` of a `component-list` field SHALL obey the rules of the `requires` of a `component` field. An item whose target is not in the model or in the models of `targets`, and an item whose target does not meet the requirement, SHALL be a warning of the validation, and SHALL NOT make the model incorrect. The warning SHALL name the field, the place of the item, and the reason. The check of a cycle of component references SHALL NOT follow a `component-list` value.

#### Scenario: An item with no target

- **WHEN** the second item of a `component-list` value names no component
- **THEN** the model is correct, and the validation gives one warning that names the field and the item 1

#### Scenario: An item that does not meet the requirement

- **WHEN** a `component-list` field requires the field `output` of the type `image-list`, and an item names a component with no such field
- **THEN** the model is correct, and the validation gives one warning that names the field `output`

### Requirement: The store accepts and keeps a component-list value

The store SHALL accept a correct `component-list` value in each input that sets a field, and SHALL refuse a value that makes the model incorrect. A removal of a component SHALL NOT depend on a `component-list` value that names it, and SHALL NOT change that value.

#### Scenario: A removed component

- **WHEN** a `component-list` value names the component `C`, and an input removes `C`
- **THEN** the input applies, and the value still holds the ID of `C`

#### Scenario: A duplicate in a write

- **WHEN** an input sets a `component-list` field to a list with one ID two times
- **THEN** the store refuses the input
