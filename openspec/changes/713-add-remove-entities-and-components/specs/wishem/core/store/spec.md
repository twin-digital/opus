# Spec Delta

## MODIFIED Requirements

### Requirement: An input removes an entity

The input `remove-entity` SHALL hold the ID of one entity. The store SHALL remove that entity. The store SHALL refuse the input when no entity has that ID. When the input has no `clearReferences` key, or `false`, the store SHALL also refuse the input when a `reference` field or a `reference-list` field of a different entity or of an asset names that entity. With `clearReferences: true`, see "A removal of an entity clears the references to it on request".

#### Scenario: An entity is removed

- **WHEN** the store holds two entities and gets `remove-entity` with the ID of the first one
- **THEN** the part holds only the second entity

#### Scenario: An ID that does not exist

- **WHEN** the store gets `remove-entity` with an ID that no entity has
- **THEN** the store refuses the input with a problem that names the ID

#### Scenario: An entity that a different entity refers to

- **WHEN** a reference field of the entity `list` names the entity `task`, and the store gets `remove-entity` for `task`
- **THEN** the store refuses the input with a problem that names `list`, the field, and the ID of `task`, and the part is the same object as before

#### Scenario: An entity that refers only to itself

- **WHEN** a reference field of an entity names that same entity, and the store gets `remove-entity` for it
- **THEN** the store removes the entity

#### Scenario: An entity in a list of a different entity

- **WHEN** a `reference-list` field of the entity `deck` holds the ID of `goat`, and the store gets `remove-entity` for `goat`
- **THEN** the store refuses the input with a problem that names `deck`, the field, and the ID of `goat`, and the part is the same object as before

#### Scenario: An entity after its removal from the list

- **WHEN** the store applied `remove-reference` of `goat` from the only list that names `goat`, and then gets `remove-entity` for `goat`
- **THEN** the store removes `goat`

#### Scenario: An entity that an asset refers to

- **WHEN** a reference field of a component of the asset `map` names the entity `room`, and the store gets `remove-entity` for `room`
- **THEN** the store refuses the input with a problem that names `map`, the field, and the ID of `room`, and the part is the same object as before

#### Scenario: A key clearReferences that is not a boolean

- **WHEN** the store gets `remove-entity` with `clearReferences` `"yes"`
- **THEN** the store refuses the input with a problem at the path `payload`, `clearReferences`, and the part is the same object as before

## ADDED Requirements

### Requirement: A removal of an entity clears the references to it on request

With `clearReferences: true`, the input `remove-entity` SHALL remove the entity, clear each `reference` value that names it, and remove its ID from each `reference-list` value, in the entities and in the assets of the same model. Each other value SHALL keep its value, also a `component` value that names a component of the entity. The change SHALL be one input of the record.

#### Scenario: A reference and a list item

- **WHEN** the field `target` of the entity `list` names `task`, the `reference-list` field `cards` of the entity `deck` holds `goat`, `task`, and `elf`, and the store gets `remove-entity` for `task` with `clearReferences: true`
- **THEN** the part has no `task`, `target` has no value, and `cards` holds `goat` and `elf` in this order

#### Scenario: A reference from an asset

- **WHEN** a reference field of a component of the asset `map` names the entity `room`, and the store gets `remove-entity` for `room` with `clearReferences: true`
- **THEN** the part has no `room`, and the field of `map` has no value

#### Scenario: A component value keeps its value

- **WHEN** a `component` field of the entity `camera` names a component of the entity `hero`, and the store gets `remove-entity` for `hero` with `clearReferences: true`
- **THEN** the part has no `hero`, and the `component` field of `camera` keeps its value

#### Scenario: A rewind restores the entity and the references

- **WHEN** a hub with a store applies `remove-entity` for `task` with `clearReferences: true`, where `target` named `task` and `cards` held `goat`, `task`, `elf`, and then `hub/rewind` to the sequence number before that input
- **THEN** the part holds `task` at its earlier position, `target` names `task`, and `cards` holds `goat`, `task`, and `elf`

#### Scenario: No reference names the entity

- **WHEN** no value names the entity `task`, and the store gets `remove-entity` for `task` with `clearReferences: true`
- **THEN** the part has no `task`, and each other entity and each asset is the same object as before
