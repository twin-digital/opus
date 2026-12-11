## ADDED Requirements

### Requirement: The structure controls of the entity list

The entity list SHALL show the maker button `Create entity` at the end of its header, after the count, and below the zero state when it has no item. A refusal SHALL show as a line in `danger-text` with the role `alert` below the button.

#### Scenario: The zero state with the button

- **WHEN** the entity list gets no item and a create function
- **THEN** it shows the label `Entities`, the text `No entities yet.`, and the enabled maker button `Create entity`

### Requirement: The structure controls of the inspector

The inspector SHALL show the quiet button `Remove entity` at the end of the heading line, the quiet button `Remove` at the end of the legend line of each group, and, after the last group, the row `Add component`: a field with the label `Component type` that holds a select, and the neutral button `Add component`. With no component type, the row SHALL show `The model has no component types.` in `fg-muted`. A refusal SHALL show as a line in `danger-text` with the role `alert`.

#### Scenario: The inspector with two groups

- **WHEN** the inspector gets an entity with the components `Counter` and `Color`
- **THEN** it shows `Remove entity` on the heading line, one `Remove` on the legend line of each group, and the row `Add component` after the group `Color`

### Requirement: The structure controls in a narrow viewport

Below a viewport width of 768 pixels, a button of the list header or of a heading line that does not fit SHALL go to the next line, and the row `Add component` SHALL put its button below the select.

#### Scenario: A narrow inspector

- **WHEN** the inspector with two groups and the row `Add component` is shown in a viewport 390 pixels wide
- **THEN** each `Remove` is visible, the button `Add component` is below the select, and the inspector needs no horizontal scroll

### Requirement: The remove check

The remove check SHALL be a warning callout with the question, the line of the values, the list of the fields that the removal leaves not valid, and the list of the fields that block the removal as quiet buttons. With a blocking field, it SHALL show only the neutral button `Cancel`, else `Cancel` and the danger button `Remove`. Escape in the check SHALL call its cancel function. Long names SHALL wrap, with no horizontal scroll at 390 pixels.

#### Scenario: Values and a field that is not valid after the removal

- **WHEN** the check gets a component with 2 values and one `component` value of the workbench that names it
- **THEN** it shows the question, `It loses 2 values.`, one field line that ends with `(Workbench)`, `Cancel`, and `Remove` in the danger variant

#### Scenario: A blocking field

- **WHEN** the check gets an entity that the field `to` of `Link` names
- **THEN** it shows the quiet button `to of Link · <short ID>` with that text as its accessible name, and `Cancel` only

### Requirement: The states of the remove check

While the removal waits, `Remove` of the check SHALL show its loading state. A refusal SHALL show as a line in `danger-text` with the role `alert` above the buttons.

#### Scenario: A refusal

- **WHEN** the check gets the error text `No entity has the ID "e_00000000-0000-4000-8000-000000000000"`
- **THEN** it shows that text in an element with the role `alert`, above `Cancel` and `Remove`

### Requirement: The style guide shows the structure controls

The style guide SHALL have the group `structure`, with a screenshot in each theme and an axe check. Its specimens SHALL be the list header and the zero state with `Create entity`; the row `Add component` with types, with no type, with no input port, while it waits, and with a refusal; the inspector with the remove buttons; the check with values, with a field that it breaks, with a blocking field, while it waits, and with a refusal; and the inspector and the check at 390 pixels.

#### Scenario: The group in each theme

- **WHEN** the style guide test opens the group `structure` in the light theme and in the dark theme
- **THEN** the screenshot of each theme matches its baseline, and axe finds no violation

## MODIFIED Requirements

### Requirement: The status roles

The status fills SHALL be `success` `#8FCB3A`, `warning` `#E8D44D`, `danger` `#E8555A`, and `info` `#7C9CF5`, in each theme. The status text roles SHALL be, as light mode then dark mode: `success-text` `#44700C` / `#8FCB3A`; `warning-text` `#735F00` / `#E8D44D`; `danger-text` `#C62828` / `#F47377`; `info-text` `#2F52C4` / `#7C9CF5`.

#### Scenario: The status swatches

- **WHEN** the style guide shows the tokens section
- **THEN** it shows a swatch for each of the four status fills and a sample for each of the four status text roles
