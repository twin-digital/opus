## ADDED Requirements

### Requirement: The inspector shows the fault of a script on its component

While the part `update` of the stage link of `play` holds a fault, and the selected entity has the component of the fault, the group of that component SHALL show a callout of the variant `danger` with the title `Script error` and the text `The script <name> failed at the event <event>: <message>`. The callout SHALL come after the checkbox `Enabled` of the group and before its rows. No other group SHALL show it.

#### Scenario: A fault of the color

- **WHEN** the handler of `time/advance` of `Color` throws `Error('boom')` for the `Color` component of the sample entity, and the designer selects the sample entity
- **THEN** the group of the `Color` component shows the callout `Script error` with the text `The script Color failed at the event time/advance: boom`, and the group of the `Counter` component shows no callout

#### Scenario: The fault goes

- **WHEN** the callout shows, and the designer presses `Resume` or `Stop`
- **THEN** the callout goes

#### Scenario: No stage link

- **WHEN** `play` does not run
- **THEN** no group shows the callout

### Requirement: The list marks the entity of a fault

While the part `update` of the stage link of `play` holds a fault, the item of the entity of the fault SHALL show the badge `Script error` of the variant `danger`, after the name. The name of the item SHALL hold the text of the badge, so that a screen reader reads it.

#### Scenario: The sample entity

- **WHEN** the part `update` of `play` holds a fault of the component `c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94`
- **THEN** the item `Counter, Color` shows the badge `SCRIPT ERROR`, and the accessible name of the item holds `Script error`
