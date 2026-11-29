# Spec Delta

## MODIFIED Requirements

### Requirement: Definitions are data

A component type SHALL be declared as data with an `id`, a `label`, and a list of `fields`. Each field SHALL have an `id`, a `label`, and a `type`. The field types SHALL be `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, and `component`. A `bytes` field SHALL also have `accept`, and an `asset` field and a `component` field MAY also have `requires`. A definition SHALL NOT need program code.

#### Scenario: A component type with one field

- **WHEN** a definition is `{ "id": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34", "label": "AppBar", "fields": [{ "id": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62", "label": "title", "type": "string" }] }`
- **THEN** the model has a component type with the label `AppBar` and one string field with the label `title`

#### Scenario: A component type with each field type

- **WHEN** a component type has eight fields with the types `string`, `number`, `boolean`, `reference`, `reference-list`, `bytes`, `asset`, and `component`
- **THEN** the model is correct, and each field has its type

#### Scenario: A field type that is not known

- **WHEN** a field has the type `date`
- **THEN** the model is not correct, and the problem names the component type, the field, and the eight field types

### Requirement: The keys accept and requires belong to their field types

Only a `bytes` field SHALL have `accept`, and only an `asset` field or a `component` field SHALL have `requires`. The `requires` of an `asset` field SHALL be the ID of a component type, and the `requires` of a `component` field SHALL be a list of requirement items. A different field with one of these keys SHALL make the model incorrect. The validated model SHALL hold `accept` and `requires` for their fields.

#### Scenario: A string field with accept

- **WHEN** a `string` field has `accept: ["image/*"]`
- **THEN** the model is not correct, and the problem names the field, `accept`, and the type `bytes`

#### Scenario: A reference field with requires

- **WHEN** a `reference` field has `requires`
- **THEN** the model is not correct, and the problem names the field, `requires`, and the types `asset` and `component`

#### Scenario: An asset field with a list

- **WHEN** an `asset` field has `requires: [{ "name": "image", "type": "bytes" }]`
- **THEN** the model is not correct, and the problem names the field and `requires`

#### Scenario: The validated model holds a requirement

- **WHEN** a `component` field has `requires: [{ "name": "image", "type": "bytes", "accept": "image/*" }]`, and the model is correct
- **THEN** the field of the validated model holds the same `requires`

## ADDED Requirements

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
- **THEN** the model is not correct, and the problem names the field, the index of the item, and the eight field types

### Requirement: An item of the type bytes can have accept

An item of `requires` of the type `bytes` MAY have `accept`: one media type, `<type>/<subtype>`, `<type>/*`, or `*/*`, in lowercase. An item of a different type SHALL NOT have `accept`. An item that does not obey these rules SHALL make the model incorrect.

#### Scenario: accept on an item that is not bytes

- **WHEN** an item of `requires` has the type `string` and `accept: "image/*"`
- **THEN** the model is not correct, and the problem names the field, the index of the item, `accept`, and the type `bytes`

#### Scenario: A media type of the wrong form

- **WHEN** an item of `requires` has the type `bytes` and `accept: "image"`
- **THEN** the model is not correct, and the problem names the field, the index of the item, and the media type

### Requirement: A component meets a requirement by the names and the types of its fields

A component SHALL meet a requirement when, for each item, its component type has a field whose label is equal to the `name` of the item, character for character, and whose type is the `type` of the item. When two fields have that label, the first field SHALL count. The flag `enabled` of the target and of its owner SHALL NOT change this rule.

#### Scenario: A target with an image field

- **WHEN** a requirement is `[{ "name": "image", "type": "bytes", "accept": "image/*" }]`, and the component type of the target has the field `image` of the type `bytes` with `accept: ["image/*"]`
- **THEN** the target meets the requirement

#### Scenario: A field with a different name

- **WHEN** the field `image` of the target has the label `picture`
- **THEN** the target does not meet the requirement

#### Scenario: A field of a different type

- **WHEN** the field `image` of the target has the type `string`
- **THEN** the target does not meet the requirement

#### Scenario: A label in a different case

- **WHEN** the requirement has the name `image`, and the field of the target has the label `Image` and the type `bytes`
- **THEN** the target does not meet the requirement, because the label is not equal to the name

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
