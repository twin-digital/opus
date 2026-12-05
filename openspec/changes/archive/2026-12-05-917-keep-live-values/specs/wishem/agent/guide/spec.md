# Spec Delta

## ADDED Requirements

### Requirement: The guide and the system prompt say that a change keeps the live values

The topic `script-api` SHALL say that each change tool keeps the live values of a running product, also a paused one: a removed field or component loses its value, a new field or component gets its authored value, or no value, and a field with a changed `type`, `accept`, or `requires` gets its authored value, or no value. Neither the topic nor the system prompt SHALL tell the agent to warn the designer that a change tool sets the live values back.

#### Scenario: The agent reads script-api

- **WHEN** an agent reads `script-api`
- **THEN** the section "Live values" says that `addComponentType`, `addField`, `addComponent`, and `removeComponent` keep the live values of the other components, and the topic does not say that a tool makes the product construct replace its model

#### Scenario: The agent reads the system prompt

- **WHEN** an agent reads the system prompt
- **THEN** it holds no rule that tells the agent to warn the designer before `addComponentType`, `addField`, `addComponent`, or `removeComponent`
