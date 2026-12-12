## ADDED Requirements

### Requirement: The label of the thing of an entity with a name

When the entity of the thing of a model problem has a name in the model data, the label SHALL start with the name, a space, and the first 10 characters of the ID in round brackets, in the place of `Entity <first 10 characters of the ID>`. An entity with no name SHALL keep `Entity <first 10 characters of the ID>`. A value of the wrong type in the model data SHALL give no name. The label of an asset SHALL NOT change.

#### Scenario: A field of a named entity

- **WHEN** the model source reports a value of the wrong type in the field `Max` of the component type `Health` of an entity whose `Name` component holds `Gold coin`
- **THEN** the label of the thing is `Gold coin (<first 10 characters of the ID>) · Health · Max`

#### Scenario: An entity with no name

- **WHEN** the model source reports a problem of an entity that has no `Name` field with a value
- **THEN** the label of the thing starts with `Entity <first 10 characters of the ID>`

#### Scenario: A Name value of the wrong type

- **WHEN** the `Name` field of the entity holds the number `5` in `state.json`, and the model source reports a problem of that entity
- **THEN** the label of the thing starts with `Entity <first 10 characters of the ID>`
