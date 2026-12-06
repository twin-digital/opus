# Spec Delta

## MODIFIED Requirements

### Requirement: The topic model-contract gives the component field

The topic `model-contract` SHALL name the field type `component`, the form of its value, the form of `requires` with an example, the rule by which a component meets a requirement, and a reference that is not valid: a warning, not an error, a value that stays, and a removal that the store does not refuse. It SHALL say that a reference of the workbench can name a component of the product, and that a reference of the product names only the product.

#### Scenario: The field types

- **WHEN** a person compares `model-contract` with `FIELD_TYPES` of `@thrashplay/wishem-core`
- **THEN** the topic names each member of `FIELD_TYPES`, also `component`

#### Scenario: The example of a requirement

- **WHEN** the check of the code examples of the guide runs
- **THEN** the example of a model with a `component` field and `requires` passes the type check

## ADDED Requirements

### Requirement: The guide gives the field type image-list

The topic `model-contract` SHALL give the type `image-list` in its table of the field types, with the item form. The topic `assets` SHALL give the item form, that the image of an item is a hash of an image with an entry in the byte index, that a `candidate` names an asset of the same model and is a use of it, and that an item image has no asset file. The topic `view-api` SHALL give the type of an `image-list` prop.

#### Scenario: The table of model-contract

- **WHEN** a test reads the topic `model-contract`
- **THEN** the table has one row for each member of `FIELD_TYPES`, and the row `image-list` names `image`, `candidate`, and `notes`

#### Scenario: The topic assets

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic gives an example item `{ "image": "sha256-…", "candidate": "a_…", "notes": { "changed": 12 } }`, says that `notes` is required and can be `{}`, and says that `add-reference` does not apply to a list of images

#### Scenario: The type of a prop in view-api

- **WHEN** a test reads the table of the type of a prop in the topic `view-api`
- **THEN** the table has one row for each member of `FIELD_TYPES`, and the row `image-list` gives the list type of the items

### Requirement: The topic script-api gives the write of a list of images

The topic `script-api` SHALL say that a write through a reference to an `image-list` field replaces the whole list of the target, and that a requirement item of the type `image-list` matches only an `image-list` field, so that a list cannot go into a `bytes` field and one image cannot go into a list. Its example SHALL pass the type check.

#### Scenario: The rule of a list

- **WHEN** an agent reads the topic `script-api`
- **THEN** the section of a write through a reference says that the written list replaces the list of the target, and that a select step is necessary before a field of one image

#### Scenario: The example of a list

- **WHEN** the test of the code examples of the guide checks the topic `script-api`
- **THEN** the example that writes a list of images through a reference passes the type check
