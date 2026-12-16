## MODIFIED Requirements

### Requirement: The name of an entity and the text of an asset

The name of an entity SHALL be its text by the requirement "The text of each entity" of `wishem/core/store`. The text of an asset SHALL be its label, `·`, and its short ID, for example `iron-ring · a_5f0e1d2c`. A change of a field value or of the part of the asset files SHALL change the name and the text with no reload.

#### Scenario: No name and no file

- **WHEN** an entity has only a `Door` component with no name field, and an asset has only a `Palette` component with no `bytes` field
- **THEN** the list shows the entity as `Door`, and the assets section shows the asset as `Palette`

#### Scenario: Two coins with no name

- **WHEN** the model of the panel has two entities with only a `Coin` component and no name
- **THEN** the list shows `Coin` and `Coin 2`, and the options of a `reference` field show `Coin · <short ID>` and `Coin 2 · <short ID>`

## ADDED Requirements

### Requirement: F2 and a double click start the rename of an entity

When the panel has an input port, F2 on a focused entity row, or a double click on an entity row, SHALL change the row to a text box with the accessible name `Name of <name of the entity>`. The text box SHALL hold the name of the entity, or be empty when the entity has no name, with the name of the entity as its placeholder. The text SHALL be selected. With no input port, F2 and a double click SHALL do nothing.

#### Scenario: F2 on an entity with no name

- **WHEN** the focus is on the row `Coin 2`, and the person presses F2
- **THEN** the row shows an empty text box with the placeholder `Coin 2`, and the focus is in the text box

#### Scenario: A double click on a named entity

- **WHEN** the person double-clicks the row `Gold coin`
- **THEN** the entity is selected, and the row shows a text box that holds `Gold coin`, with all text selected

### Requirement: Enter saves the name of an entity

Enter, or a blur of the text box, SHALL send one `set-entity-name` input with the text, and new IDs for a component type, a field, and a component. When the trimmed text is equal to the name, or is empty and the entity has no name, the box SHALL close with no input. After the store accepts the input, the row SHALL show the new name, and the focus SHALL go back to the row after Enter.

#### Scenario: A new name

- **WHEN** the person selects an entity with no name, presses F2, types `Gold coin`, and presses Enter
- **THEN** the list shows `Gold coin`, and `state.json` holds a `Name` component with `Gold coin` in that entity

#### Scenario: One undo

- **WHEN** the person gives an entity the name `Gold coin` and then rewinds the workbench by one step
- **THEN** the list shows the name of the entity before the rename

### Requirement: Escape keeps the name of an entity

Escape in the text box SHALL close it with no input, and the focus SHALL go back to the row.

#### Scenario: Escape

- **WHEN** the person double-clicks the row `Gold coin`, types `Silver coin`, and presses Escape
- **THEN** the list shows `Gold coin`, and the hub got no input

### Requirement: An empty name gives the default name of an entity

When the person clears the text of a named entity and commits, the panel SHALL send `set-entity-name` with the empty text, and the list SHALL show the default name of the entity, which includes the label of the empty `Name` component.

#### Scenario: A clear

- **WHEN** the entity `Gold coin` has only a `Coin` component and a `Name` component, and the person clears its text and presses Enter
- **THEN** the list shows `Coin, Name` for the entity (the empty `Name` component keeps its type label)

### Requirement: A refused rename shows its reason

While the input waits, the text box SHALL be read-only and the row SHALL show `Saving`. When the store refuses the input, the text box SHALL stay open with the text, and the panel SHALL show the alert `The name is not saved. <reason>`.

#### Scenario: A Name type with no Name field

- **WHEN** the only type with the label `Name` has no `string` field `Name`, and the person gives an entity with no `Name` field a name
- **THEN** the alert says `The name is not saved.` and the reason of the store, and the text box keeps the text

### Requirement: A key in the rename box stays in the box

A key event in the text box SHALL NOT reach a key handler of the entity list.

#### Scenario: Delete in the box

- **WHEN** the text box is open with the text `Gold coin` and the caret at its end, and the person presses Delete or an arrow key
- **THEN** the text box handles the key, the entity is not removed, and the selection of the list does not move
