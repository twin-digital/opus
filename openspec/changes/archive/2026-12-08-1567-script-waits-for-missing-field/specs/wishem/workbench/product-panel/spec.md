## ADDED Requirements

### Requirement: The inspector shows a waiting script on its component

While `waiting` of the part `update` of the stage link of `play` holds an item, and the select `Model` is `Product`, each group of a component of the type of that item SHALL show a callout of the variant `warning` with the title `Script waits` and the text of the wait. The callout SHALL come after the checkbox `Enabled` of the group, and after the callout `Script error` when the group has both. With no stage link, no group SHALL show it.

#### Scenario: The text of the wait

- **WHEN** the script `Color` waits for the field `fld_22222222-2222-4222-8222-222222222222` of the prop `phase`, and the designer selects the sample entity
- **THEN** the group of the `Color` component shows the callout `Script waits` with the text `The script Color waits for the field fld_22222222-2222-4222-8222-222222222222 of the prop "phase". The component type Color does not have it. The script runs again when the field comes back or when the script changes.`, and the group of the `Counter` component shows no callout

#### Scenario: Two missing fields

- **WHEN** the item of `Color` has the props `phase` and `speed` in `missing`
- **THEN** the text names both clauses, joined with `, `, and the second sentence is `The component type Color does not have them.`

#### Scenario: The wait ends

- **WHEN** the callout shows, and a reload gives a prop map with no missing field
- **THEN** the callout goes with no reload of the page

### Requirement: The list marks the entity of a waiting script

While `waiting` of the part `update` of the stage link of `play` holds an item, and the select `Model` is `Product`, the item of each entity with a component of the type of that item SHALL show the badge `Script waits` of the variant `warning`, after the name and after the badge `Script error` when the entity has both. The accessible name of the item SHALL hold the text of the badge.

#### Scenario: The sample entity

- **WHEN** the script `Color` waits
- **THEN** the item `Counter, Color` shows the badge `SCRIPT WAITS`, and the accessible name of the item holds `Script waits`

#### Scenario: The workbench model

- **WHEN** the script `Color` waits, and the select `Model` is `Workbench`
- **THEN** no item shows the badge `Script waits`
