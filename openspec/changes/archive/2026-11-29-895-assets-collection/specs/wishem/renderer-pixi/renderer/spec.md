# Spec Delta

## ADDED Requirements

### Requirement: The PixiJS renderer draws no asset

The renderer SHALL keep no display object for a component of an asset, also when the component type has a view. A view SHALL get the value of a `bytes` field or of an `asset` field as a string prop.

#### Scenario: An asset with a component that has a view

- **WHEN** the part `store` has one entity with a `Clear color` component and one asset with a `Clear color` component
- **THEN** the container holds one display object, the object of the component of the entity, and the renderer reports no error

#### Scenario: An asset field

- **WHEN** a component with a view has an `asset` field whose value is `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`, and the prop map maps `image` to that field
- **THEN** the view gets the prop `image` with the value `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`
