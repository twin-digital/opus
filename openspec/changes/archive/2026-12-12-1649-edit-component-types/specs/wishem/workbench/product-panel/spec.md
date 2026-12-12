## ADDED Requirements

### Requirement: The section Component types

The left column of the product panel SHALL have a section with the name `Component types`, below the entity list and above the assets section, with the button `New component type`. With no input port, the button SHALL be disabled.

#### Scenario: The section

- **WHEN** the product panel shows
- **THEN** the section `Component types` with `New component type` is between the entity list and the section `Assets`

### Requirement: New component type makes a type and opens its panel

`New component type` SHALL open a form with the field `Label` and the buttons `Create` and `Cancel`. `Create` SHALL send one `add-component-type` input to the store of the select `Model`, with a new ID `ct_<UUID>`, the trimmed label, and no field. On success, the component type panel of the new type SHALL open, and the model folder SHALL get `definitions/<ID>.json`. The checks of a label are the checks of the component type panel. Enter SHALL press `Create`.

#### Scenario: Make Player

- **WHEN** a new project shows, and the designer presses `New component type`, types `Player`, and presses `Create`
- **THEN** the component type panel of `Player` shows with `No fields` and `No entity`, and the model folder of the product has a definition file with the label `Player`

#### Scenario: The workbench model

- **WHEN** the select `Model` is `Workbench`, and the designer makes the type `Note`
- **THEN** the store `store` gets the input, and the panel of `Note` of the workbench shows

#### Scenario: A label that exists

- **WHEN** the model has the type `Color`, and the designer types `Color` and presses `Create`
- **THEN** the form shows `A component type has the label Color.`, and the store gets no input

#### Scenario: While the product runs

- **WHEN** the product runs, and the designer makes the type `Player` and adds the field `x`
- **THEN** the product runs on, and the running product has the type `Player` with the field `x`

### Requirement: The form of a new type closes

Escape and `Cancel` SHALL close the form with no input, and the focus SHALL go to `New component type`. A refusal of the store SHALL show its text in the form, which SHALL stay open. After `Back to the product panel` of a panel that `New component type` opened, the focus SHALL go to `New component type`.

#### Scenario: Back from a new type

- **WHEN** the panel of a type that `New component type` made is open, and the designer presses `Back to the product panel`
- **THEN** the product panel shows, and the focus is on `New component type`
