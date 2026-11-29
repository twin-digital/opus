# Spec Delta

## ADDED Requirements

### Requirement: A native behavior does not run for a component of an asset

The update subsystem SHALL run a behavior only for the components of the entities. It SHALL NOT run a behavior for a component of an asset, also when the asset and the component have `enabled: true`.

#### Scenario: An asset with a component of the type of a behavior

- **WHEN** a behavior for `Counter` adds 1 to `count`, the sample entity has a `Counter` component with the count `0`, an asset has a `Counter` component with the count `5`, and the hub applies one tick
- **THEN** the count of the entity is `1`, and the count of the asset stays `5`

#### Scenario: Only an asset

- **WHEN** a behavior for `Counter` adds 1 to `count`, no entity has a `Counter` component, an asset has one, and the hub applies one tick
- **THEN** the part of the store is the same object as before
