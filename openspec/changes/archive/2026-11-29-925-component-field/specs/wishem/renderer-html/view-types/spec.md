# Spec Delta

## ADDED Requirements

### Requirement: The type of a component field in a view is a string

The generated type `Props` SHALL give a member of a `component` field the type `string | undefined`, and the type `Values` SHALL give it the type `string`. The React renderer SHALL give a view the value of the field as it is: the ID of the component. A `component` field SHALL hold no entity.

#### Scenario: A view of a component type with a component field

- **WHEN** the generator runs for a sidecar whose prop map names a field of the type `component`
- **THEN** the member of that name in `Props` is `string | undefined`, and in `Values` it is `string`

#### Scenario: The value in a view

- **WHEN** the renderer draws a view whose component has the value `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a` for a `component` field
- **THEN** the view gets the string `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a` for its prop, and the renderer holds no entity for the field
