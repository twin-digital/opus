## ADDED Requirements

### Requirement: A view on the stage sends a custom event to the product construct

The stage SHALL give the React renderer an input port that accepts only `update/send`. The port SHALL send it to `play` as `constructs/send` through the link of the workbench, and SHALL reject each other input type with `not-permitted`. The link of the stage SHALL keep no input subsystem. The outcome of `wishem.send` SHALL be the result of the product construct. The record of `play` SHALL hold the input with the source `construct-manager`.

#### Scenario: A button of a product view

- **WHEN** a product view on the stage calls `wishem.send('generate')`, and the script of its component type has the handler `generate`
- **THEN** the record of `play` holds `update/send` with the source `construct-manager`, the component of the view, and the name `generate`, and the stage shows the change that the handler wrote

#### Scenario: A refusal of the product construct

- **WHEN** a product view on the stage calls `wishem.send('generate')`, and `play` holds a fault of a script
- **THEN** the outcome is a rejection with the reason `invalid` and the problem `A fault of the script <name> holds the construct.`

#### Scenario: A field input from the stage

- **WHEN** a product view on the stage calls `wishem.setField('count', 5)`
- **THEN** the outcome is a rejection with the reason `not-permitted`, and the record of `play` holds no input

#### Scenario: The link of the stage

- **WHEN** the stage draws `play`
- **THEN** the link of the stage has one output subsystem and no input subsystem, and the record of the workbench holds one `constructs/send` for each call of `wishem.send`

#### Scenario: A product that does not run

- **WHEN** `play` does not run, and no stage is drawn
- **THEN** no view can call `wishem.send`
