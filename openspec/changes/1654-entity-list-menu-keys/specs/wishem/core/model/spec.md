## ADDED Requirements

### Requirement: The core gives the copy of an entity

The core SHALL give the copy of an entity as a new entity for an `add-entity` input. The copy SHALL have a new entity ID, and one component for each component of the original, in the same order, each with a new component ID, the same component type, the same flag `enabled`, and the same field values. The IDs SHALL come from a function that the caller gives. The core SHALL NOT change the original.

#### Scenario: An entity with two components

- **WHEN** the caller copies an entity with the components `Counter` (`count` 3) and `Color` (`color` `#b91c1c`, disabled)
- **THEN** the copy has a new entity ID, two new component IDs, `Counter` with `count` 3 and `enabled` `true`, then `Color` with `color` `#b91c1c` and `enabled` `false`, and the original is the same as before

#### Scenario: The flag of the entity

- **WHEN** the caller copies a disabled entity
- **THEN** the copy is disabled

### Requirement: The copy of a component reference to the same entity names the copy

In the copy of an entity, the value of a `component` field and each item of a `component-list` value that is the ID of a component of the original entity SHALL be the ID of the copy of that component. Each other value SHALL stay: a component of a different entity or of an asset, a `reference`, `reference-list`, `asset`, `asset-list`, `bytes`, or `image-list` value, and each value of a component whose type the definitions do not hold.

#### Scenario: A link inside the entity

- **WHEN** the component `Link` of the entity has the field `to` with the ID of the `Counter` component of the same entity, and the caller copies the entity
- **THEN** the field `to` of the copy of `Link` holds the ID of the copy of `Counter`

#### Scenario: A component list inside the entity

- **WHEN** a `component-list` field of the entity holds the IDs of the `Counter` component of the same entity and of a component of a different entity, and the caller copies the entity
- **THEN** the list of the copy holds the ID of the copy of `Counter` and the same ID of the component of the different entity, in the same order

#### Scenario: A link to a different entity

- **WHEN** the field `to` of the component `Link` names the `Counter` component of a different entity, and the caller copies the entity
- **THEN** the field `to` of the copy names the same `Counter` component

#### Scenario: A reference to the original entity

- **WHEN** a `reference` field of the entity names the entity itself, and the caller copies the entity
- **THEN** the field of the copy names the original entity
