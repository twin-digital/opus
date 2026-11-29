# Spec Delta

## ADDED Requirements

### Requirement: The change tools take a component field with a requirement

The tools `addField` and `addComponentType` SHALL take a field of the type `component`, with an optional `requires` that is a list of items with a `name`, a `type`, and an optional `accept`. The key `requires` of an `asset` field SHALL stay the ID of a component type. The store checks the field.

#### Scenario: A component field with a requirement

- **WHEN** a client calls `addField` for the target `workbench` with the type `component` and `requires: [{ "name": "image", "type": "bytes", "accept": "image/*" }]`
- **THEN** the result is `ok`, and the field of the part `store` holds the same `requires`

#### Scenario: A requirement that the store refuses

- **WHEN** a client calls `addField` with the type `component` and an item of `requires` with the name `the image`
- **THEN** the result is an error result with the problem of the store, and the model does not change

### Requirement: The tool query gives the warnings of the component references

The result of `query` SHALL hold in `warnings` one line for each reference of the target that is not valid, with the text of the warning of the validation. For the target `workbench`, the check SHALL use the part `product` as a target model. For the target `product`, it SHALL use no other model. Each field in the result SHALL hold its key `requires` when the field has one.

#### Scenario: A reference that is not valid in the workbench

- **WHEN** a field of the workbench names a component of the product whose field `image` has the label `picture`, and a client calls `query` for the target `workbench`
- **THEN** `warnings` holds the line of that reference, and the field in `componentTypes` holds its `requires`

#### Scenario: A valid reference into the product

- **WHEN** the same field names a component of the product that meets the requirement
- **THEN** `warnings` holds no line for that reference
