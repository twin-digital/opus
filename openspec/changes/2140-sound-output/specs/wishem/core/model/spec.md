## ADDED Requirements

### Requirement: A component type can have the mark sound

A component type MAY have the key `sound` with the value `music` or `effect`. A type with `sound` `music` SHALL have a field of the type `asset`. A type with `sound` `effect` SHALL have a field of the type `asset` and a field of the type `number`. The mark SHALL NOT change the rules of the fields or of the values.

#### Scenario: A music type

- **WHEN** a definition is `{ "id": "ct_492f929a-9168-483c-9c3c-f175743e87d1", "label": "Music", "sound": "music", "fields": [{ "id": "fld_cd139417-43ff-484b-afb1-f5b564612eb9", "label": "track", "type": "asset" }] }`
- **THEN** the model is correct, and the component type has the mark `sound` `music`

#### Scenario: A value that is not known

- **WHEN** a component type has `sound` `"voice"`
- **THEN** the model is not correct, and the problem names the component type and the two values `music` and `effect`

#### Scenario: An effect type with no number field

- **WHEN** a component type has `sound` `effect` and only one field, of the type `asset`
- **THEN** the model is not correct, and the problem names the component type and the field type `number`

#### Scenario: The mark stays in the definition file

- **WHEN** the store writes the definition file of a type with `sound` `effect`, and the workbench starts again
- **THEN** the definition has the mark `sound` `effect`
