## ADDED Requirements

### Requirement: addComponentType takes the mark sound

The tool `addComponentType` SHALL take an optional `sound` with the value `music` or `effect`, and SHALL put it in the new definition. With no `sound`, the definition SHALL have no mark. The store checks the fields of a marked type.

#### Scenario: A music type from a wish

- **WHEN** a client calls `addComponentType` with the label `Theme`, `sound` `music`, and one field `song` of the type `asset`
- **THEN** the new definition has the mark `sound` `music`

#### Scenario: A marked type with no asset field

- **WHEN** a client calls `addComponentType` with `sound` `music` and one field of the type `string`
- **THEN** the tool gives the problem of the store, and the model does not change
