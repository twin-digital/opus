# Spec Delta

## MODIFIED Requirements

### Requirement: The tool query gives the model of the target

The tool `query` SHALL give one JSON object with `componentTypes` (each with its ID, label, fields, scripts, views, and number of components) and `entities` (in the model order, each with its components and their field values). The optional argument `componentType` SHALL limit the result to that component type, to the entities that have a component of it, and to their components of it. design.md, "The result of query", gives the form.

#### Scenario: The product

- **WHEN** the workbench runs with the model, the views, and the scripts of the sample product, and a client calls `query` for the target `product`
- **THEN** the result holds the component types `Counter`, `Color`, `Image`, and `Sprite`, the view `Count` and the script `Count` under `Counter`, the view `ClearColor` and the script `Color` under `Color`, the view `Sprite` under `Sprite`, no view and no script under `Image`, and the one entity of the sample product with its two components in their order

#### Scenario: One component type

- **WHEN** a client calls `query` for the target `product` with `componentType` set to the ID of `Color`
- **THEN** the result holds only the component type `Color`, and the entity of the sample product with only its `Color` component

#### Scenario: A component type that does not exist

- **WHEN** a client calls `query` with a `componentType` that no component type of the target has
- **THEN** the result is an error result that names the ID
