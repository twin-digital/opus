## ADDED Requirements

### Requirement: The event of a task of a custom name holds the values

The mark of a task of a custom name SHALL hold the event `{ type: name, values }` with the values of the input `update/send`, or an empty object. The context of the task SHALL give that event.

#### Scenario: A task with a value

- **WHEN** the handler `generate` of `Generator` is a task, and an input `update/send` names its component, `generate`, and the values `{ size: 64 }`
- **THEN** the mark and the entry of the component in the part `tasks` hold the event `{ type: 'generate', values: { size: 64 } }`, and the task reads `context.event.values.size` as 64

#### Scenario: A task with no values

- **WHEN** an input `update/send` for a task has no `values`
- **THEN** the event of the mark is `{ type: 'generate', values: {} }`
