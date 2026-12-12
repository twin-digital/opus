# Spec Delta

## ADDED Requirements

### Requirement: The guide and the system prompt give the edit tools

The topics `script-api`, `view-api`, and `sidecars` and the system prompt SHALL name `editScript` and `editView`, and SHALL say that an edit checks the code first and writes nothing when the check finds a problem. The system prompt and the topics `script-api` and `view-api` SHALL tell the agent to use an edit for a small change of a file of the state, and a write for a new file or a large change.

#### Scenario: The topics and the prompt name the edit tools

- **WHEN** an agent reads `script-api`, `view-api`, `sidecars`, and the system prompt
- **THEN** each one names `editScript` and `editView`, and says that an edit writes nothing when the check finds a problem

#### Scenario: The argument wish of an edit

- **WHEN** an agent reads the system prompt and the topic `workbench-and-product`
- **THEN** each one says to give the argument `wish` for each script that the agent writes or edits for a component type that has no stored wish of the designer

#### Scenario: The rule of an edit

- **WHEN** an agent reads `script-api`, `view-api`, and the system prompt
- **THEN** each one says to use `editScript` or `editView` for a small change of a file of the state, and `writeScript` or `writeView` for a new file or a large change
