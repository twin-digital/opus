## ADDED Requirements

### Requirement: The system prompt gives the tool duplicateEntity

The system prompt SHALL name `duplicateEntity` in its list of tools, after `removeEntity`, with the text that it adds a copy of an entity directly after it, with new IDs, and that a component field that names a component of the same entity names the copy. The system prompt SHALL tell the agent to use `duplicateEntity` to make a copy of an entity, and not `addEntity` with the values of the original.

#### Scenario: The list of tools

- **WHEN** a test reads `prompt/system.md`
- **THEN** the line of `duplicateEntity` is directly after the line of `removeEntity`, and it names the copy of a component field of the same entity

#### Scenario: The rule of a copy

- **WHEN** a test reads `prompt/system.md`
- **THEN** the text tells the agent to call `duplicateEntity` for a copy of an entity, and not `addEntity` with the values of the original
