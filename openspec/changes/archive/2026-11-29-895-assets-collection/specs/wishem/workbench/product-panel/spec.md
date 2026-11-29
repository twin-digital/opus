# Spec Delta

## ADDED Requirements

### Requirement: A bytes field and an asset field have a text field

A row of a `bytes` field and a row of an `asset` field SHALL have the text field of a `string` field. A commit SHALL send the text as a string in one `product/set-field` input. The store checks the value.

#### Scenario: An asset field

- **WHEN** the selected entity has an `asset` field that holds the ID of the asset `ring`
- **THEN** the row of the field shows a text field with the ID of `ring`

#### Scenario: An asset that does not exist

- **WHEN** the designer types `a_00000000-0000-4000-8000-000000000000` in the row of an `asset` field, no asset has that ID, and the designer presses Enter
- **THEN** the page sends one `product/set-field` input with that text, the store refuses it, and the row shows `The value is not saved.` and the problem of the store

#### Scenario: A bytes field

- **WHEN** the selected entity has a `bytes` field, and the designer commits `sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`
- **THEN** the hub applies one `product/set-field` input with that string
