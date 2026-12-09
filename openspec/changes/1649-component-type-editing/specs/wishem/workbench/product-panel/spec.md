# Spec Delta

## ADDED Requirements

### Requirement: New component type makes a component type

The product panel SHALL have the button `New component type` below the select `Model`. It SHALL show a form with the text field `Label` and the buttons `Make` and `Cancel`. `Make` SHALL send one `add-component-type` input to the store of the model of the panel, with the ID `ct_` and a new UUID in lowercase, the label with no space at the start or the end, and no field. When the store accepts it, the component type panel of the new type SHALL open.

#### Scenario: Make Player

- **WHEN** the product model has no component type, and the person presses `New component type`, types `Player`, and presses `Make`
- **THEN** the product store gets one `product/add-component-type` input whose definition has the label `Player`, an ID that matches `ct_` and a UUID, and the fields `[]`, and the component type panel of `Player` shows with the focus on its heading

#### Scenario: Enter and Escape

- **WHEN** the field `Label` holds `Player` and has the focus
- **THEN** Enter does the same as `Make`, and Escape closes the form with no input and moves the focus to `New component type`

#### Scenario: The workbench model

- **WHEN** the select `Model` shows `Workbench`, and the person makes the type `Panel`
- **THEN** the input is `store/add-component-type`, and the component type panel of `Panel` opens for the workbench model

### Requirement: The form of a new component type refuses a label

`Make` SHALL be disabled while the label is empty or only spaces. When a component type of the model has the same label, the form SHALL send no input and SHALL show `A component type has the label "<label>".` under the field. When the store refuses the input, the form SHALL stay open with its text and SHALL show the refusal text of the store.

#### Scenario: A label that exists

- **WHEN** the product model has the type `Player`, and the person types `Player` and presses `Make`
- **THEN** no input is sent, and the form shows `A component type has the label "Player".`

#### Scenario: Not connected

- **WHEN** the page has no input port
- **THEN** `New component type` is disabled
