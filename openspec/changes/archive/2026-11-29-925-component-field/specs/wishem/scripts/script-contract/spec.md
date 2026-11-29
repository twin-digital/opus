# Spec Delta

## ADDED Requirements

### Requirement: The type of a component field in a script is a string

The generated interface `Props` of a script SHALL give a member of a `component` field the type `string | undefined`. A handler SHALL get the value of the field as it is: the ID of the component, or no value.

#### Scenario: A script with a component field

- **WHEN** the generator runs for a script sidecar whose prop map names a field of the type `component`
- **THEN** the member of that name in `Props` is `readonly <name>: string | undefined`

#### Scenario: The value in a handler

- **WHEN** a handler runs for a component whose `component` field holds `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`
- **THEN** the prop of the field is the string `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`
