# Spec Delta

## ADDED Requirements

### Requirement: The React renderer draws no asset

The renderer SHALL draw no picture for a component of an asset, also when the component type has a view. The assets SHALL NOT change the order of the pictures of the entities.

#### Scenario: An asset with a component that has a view

- **WHEN** the part `store` has one entity with a `Color` component and one asset with a `Color` component, and `Color` has a view
- **THEN** the renderer draws one picture of the `Color` view, marked with the ID of the component of the entity

#### Scenario: A new asset

- **WHEN** an input adds an asset to the part `store`
- **THEN** the pictures of the entities do not change, and the renderer reports no error

### Requirement: A React view gets the value of a bytes field or of an asset field

The renderer SHALL give a view the value of a `bytes` field, the content hash, and the value of an `asset` field, the ID of the asset, as a string prop. A field with no value SHALL give the prop with no value. An `asset` field SHALL NOT make the asset a held entity.

#### Scenario: An asset field

- **WHEN** a component with a view has an `asset` field whose value is `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`, and the prop map maps `image` to that field
- **THEN** the view gets the prop `image` with the value `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`

#### Scenario: A bytes field

- **WHEN** a component with a view has a `bytes` field whose value is `sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`, and the prop map maps `bytes` to that field
- **THEN** the view gets the prop `bytes` with that hash
