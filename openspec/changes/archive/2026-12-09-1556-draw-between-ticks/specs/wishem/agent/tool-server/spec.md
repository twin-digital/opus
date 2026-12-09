## ADDED Requirements

### Requirement: The agent can make a smooth field

The tools `addField` and `addComponentType` SHALL take the optional key `smooth` (`true` or `false`) for each new field, and SHALL put it in the definition of the field. The description of the key SHALL say that only a `number` field has it, and that a renderer draws a smooth value between two ticks. When the store refuses the key, the result SHALL be an error result with the problem of the store.

#### Scenario: A smooth field

- **WHEN** a client calls `addField` with the label `x`, the type `number`, and `smooth: true`
- **THEN** the result gives a field ID with the prefix `fld_`, and the definition of the target holds `x` with `smooth: true`

#### Scenario: A component type with a smooth field

- **WHEN** a client calls `addComponentType` with the label `Ball` and the fields `x` of type `number` with `smooth: true` and `name` of type `string`
- **THEN** the part of the target holds `x` with `smooth: true` and `name` with no key `smooth`

#### Scenario: A smooth string field

- **WHEN** a client calls `addField` with the type `string` and `smooth: true`
- **THEN** the result is an error result that names `smooth` and the type `number`, and the part of the target does not change
