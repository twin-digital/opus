# Spec Delta

## ADDED Requirements

### Requirement: The topic script-api gives the reads and the writes through a reference

The topic `script-api` SHALL give `ref(name)` of the context, the key `through` of a result with the names of the requirement, the reserved name `through`, the order of the writes, that a write through a reference sends no `changed`, and what a write through a reference that is not valid does in a product construct and in the workbench construct. Its code examples SHALL pass the check of the guide.

#### Scenario: A write through a reference

- **WHEN** an agent reads `script-api`
- **THEN** the topic has a `ts` example of a handler that reads `ref('target')` and returns `through`, and the check of the guide passes for it

#### Scenario: The errors

- **WHEN** an agent reads `script-api`
- **THEN** the topic says that a write through a reference that is not valid pauses a product construct with a fault, and that the workbench refuses the input
