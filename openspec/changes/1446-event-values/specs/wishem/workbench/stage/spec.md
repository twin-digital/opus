## ADDED Requirements

### Requirement: A view on the stage sends the values of a custom event

The input port of the stage SHALL send an `update/send` with values to `play` as it is. The record of `play` SHALL hold the values in the payload. The stage SHALL need no other input type for a value of a player input.

#### Scenario: A button that sends a number

- **WHEN** `play` runs, the count is 3, and a product view on the stage calls `wishem.send('add', { by: 5 })`, and the script of its component type has the handler `add` that adds `context.event.values.by` to the count
- **THEN** the outcome is accepted, the record of `play` holds `update/send` with the name `add` and the values `{ by: 5 }`, and the stage shows the count 8

#### Scenario: Values that are not correct

- **WHEN** a product view on the stage sends `update/send` with the values `{ by: [5] }` through `wishem.submit`
- **THEN** the outcome is a rejection with the reason `invalid` and the problem of the product construct, and the count does not change
