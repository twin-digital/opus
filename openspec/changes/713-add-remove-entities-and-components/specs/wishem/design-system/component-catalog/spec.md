# Spec Delta

## MODIFIED Requirements

### Requirement: The zero state

The zero state SHALL show a label and a line of text in the center of the space that it gets. The label SHALL be a mono label. The two texts SHALL use `fg-muted`. With an action, the zero state SHALL show the action below the text, in the center.

#### Scenario: The zero state of the workbench

- **WHEN** the zero state is shown with the label `Workbench` and the text `Nothing to show yet.`
- **THEN** the two texts are in the center of the space, and the label is in uppercase in JetBrains Mono

#### Scenario: The zero state with an action

- **WHEN** the zero state is shown with the label `Entities`, the text `No entities yet.`, and the button `Create entity` as its action
- **THEN** the button is below the text, in the center, and the Tab key reaches it

## ADDED Requirements

### Requirement: The structure controls of the entity list and the inspector

With an action, the header of the entity list SHALL show it after the count, and its zero state SHALL show it below the text. With a remove function, the heading of the inspector and each legend SHALL end with a quiet button `Remove`. With an add function, the row `Add component` SHALL be after the last group.

#### Scenario: The button Create entity in the header

- **WHEN** the entity list shows two entities and gets the action `Create entity`
- **THEN** the header shows the mono label `Entities`, the count `2`, and the button `Create entity` at the end of the header

#### Scenario: The structure controls of the sample entity

- **WHEN** the inspector gets the sample entity, a remove function, and an add function
- **THEN** the heading and each legend end with a quiet button `Remove`, and the row `Add component` with the select `Component type` and the button `Add` is after the group `Color`

### Requirement: The removal check

The removal check SHALL be a warning callout with the title `Remove <name>?`, a list for each kind of loss that has an item (`Values that go`, `References that are cleared`, `References that stop being valid`), the neutral button `Cancel`, and the danger button `Remove`. At its open, the focus SHALL go to `Cancel`. Escape SHALL act as `Cancel`. The lists SHALL scroll when the height is short, and the title and the buttons SHALL stay in view.

#### Scenario: Values and references

- **WHEN** the removal check gets the name `Room`, the value `Room · name`, and the cleared reference `Pointer · e_1a2b3c4d · target`
- **THEN** it shows the title `Remove Room?`, the lists `Values that go` and `References that are cleared` with these items, and no list `References that stop being valid`

#### Scenario: The busy state

- **WHEN** the removal check waits for the outcome of its removal
- **THEN** `Remove` shows its loading state, and `Cancel` and `Remove` are disabled

#### Scenario: A refusal

- **WHEN** the removal check gets the alert `The entity is not removed. The link is closed.`
- **THEN** it shows the alert in the danger color above the buttons, with the role `alert`
