# Spec Delta

## ADDED Requirements

### Requirement: The select Model of the product panel

The product panel SHALL show the catalog select with the visible label `Model` above the entity list, in the column of the list, with the full width of the column. The select SHALL have the accessible name `Model`. At a viewport width below 768 pixels, the select SHALL be above the list, with the full width of the panel.

#### Scenario: A wide viewport

- **WHEN** the product panel is shown in a viewport 1280 pixels wide
- **THEN** the select `Model` is above the list, in the column of 288 pixels

#### Scenario: A narrow viewport

- **WHEN** the product panel is shown in a viewport 390 pixels wide
- **THEN** the select `Model` is above the list, and no part of the panel needs a horizontal scroll

### Requirement: The field row of a component field

The field row of a `component` field SHALL show the mono label `COMPONENT` and a select with the colors, the border, and the focus ring of the select of a `reference` field. A field of the workbench SHALL group the options under the labels `Workbench` and `Product`. The select SHALL have the label of the field as its accessible name.

#### Scenario: The specimen of a valid reference

- **WHEN** a person opens the specimen "Field row, component"
- **THEN** it shows the label `target`, the mono label `COMPONENT`, a select whose selected option is `Sprite · c_9d8c7b6a in asset a_5f0e1d2c`, and a button `Clear`

#### Scenario: A row while a change waits

- **WHEN** a change of the select waits for its outcome
- **THEN** the select is disabled, it has `aria-busy="true"`, and the mono label `Saving` shows beside it

### Requirement: The field row shows a reference that is not valid

A row with a reference that is not valid SHALL give the select `aria-invalid="true"` and a border in `danger-text`, and SHALL show the reason line below the control in UI text in `danger-text`. The select SHALL name the reason line with `aria-describedby`. The reason line SHALL NOT have the role `alert`, because it is a state and not the outcome of an action. A rejected change SHALL show its `alert` line below the reason line.

#### Scenario: The specimen of a missing target

- **WHEN** a person opens the specimen "Field row, component, not valid"
- **THEN** the select shows `c_00000000 (not valid)`, the select has a border in `danger-text`, and the line `The reference is not valid: no component has the ID c_00000000-0000-4000-8000-000000000000. Select a different component.` is below it in `danger-text`

#### Scenario: Contrast in the two themes

- **WHEN** the axe check of the style guide runs in the light theme and in the dark theme
- **THEN** the reason line and the border of the select pass the contrast check

### Requirement: The style guide shows the field row of a component field

The style guide SHALL show the field row of a `component` field in each state: a valid reference, no value, a target that does not exist, a target that does not meet the requirement, a change that waits, a rejected change, and a row with no input port. The screenshot tests and the axe tests of the style guide SHALL cover each specimen in the light theme and in the dark theme. The style guide SHALL show the product panel with the select `Model` at `Workbench`.

#### Scenario: The specimens

- **WHEN** a person opens the section of the product panel of the style guide
- **THEN** it shows one specimen of the field row of a `component` field for each state of the requirement, and a product panel with the select `Model`
