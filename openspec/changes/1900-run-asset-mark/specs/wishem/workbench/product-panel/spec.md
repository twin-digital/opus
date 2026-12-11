## ADDED Requirements

### Requirement: The assets section shows the run-only assets during a run

In the run mode (see "The inspector shows the live values during a run"), the assets section SHALL show each run-only asset after the assets of the saved model, in the order of the live model. A run-only asset SHALL be an asset of the live model whose ID the saved model does not have. Its item SHALL have the badge `Added in run`, the label, the short ID, a thumbnail, and the number of uses in the live model. The header count SHALL include it.

#### Scenario: A task adds an asset during a run

- **WHEN** the product runs, and a task result of a script adds the asset `glow` with an `Image` component to the live model
- **THEN** the assets section shows the item of `glow` after the saved assets, with the badge `Added in run`, and the header count is one more than the number of saved assets

#### Scenario: The uses of a run-only asset

- **WHEN** the same task result sets an `asset` field of one live entity to `glow`
- **THEN** the item of `glow` shows `1 use`

#### Scenario: Paused

- **WHEN** the designer presses `Pause` after the task adds `glow`
- **THEN** the item of `glow` stays, with the badge `Added in run`

#### Scenario: Stop

- **WHEN** the designer presses `Stop`
- **THEN** the item of `glow` goes away, and the section shows the assets of the saved model only

#### Scenario: An asset of the saved model

- **WHEN** the live model and the saved model both have the asset `ring`
- **THEN** the item of `ring` has no badge `Added in run`

### Requirement: No run-only asset with no run mode

With no run mode, and with the model `Workbench (tools)`, the assets section SHALL show no run-only asset.

#### Scenario: The workbench model

- **WHEN** the product runs, a task adds `glow`, and the designer selects `Workbench (tools)`
- **THEN** the section shows no item of `glow`

### Requirement: A run-only asset cannot be selected

An item of a run-only asset SHALL be an option of the list with `aria-disabled="true"`. The arrow keys, Home, and End SHALL move the focus to it. A click, Enter, or Space on it SHALL NOT select it, and the inspector SHALL NOT show it.

#### Scenario: A click on a run-only asset

- **WHEN** the designer clicks the item of `glow`
- **THEN** the selection does not change, and the focus goes to the item of `glow`

#### Scenario: The keyboard

- **WHEN** the focus is on the last saved asset, and the designer presses the down arrow and then Enter
- **THEN** the focus goes to the item of `glow`, and the selection does not change

### Requirement: The run mark tells that Stop removes a run-only asset

When the assets section shows one or more run-only assets, the run mark SHALL also have the text `An asset with the badge Added in run is in the running game only. Stop removes it.`. With no run-only asset, the run mark SHALL NOT have this text.

#### Scenario: The text with a run-only asset

- **WHEN** the product runs, and a task adds `glow`
- **THEN** the run mark has the text `An asset with the badge Added in run is in the running game only. Stop removes it.`

#### Scenario: No run-only asset

- **WHEN** the product runs, and the live model has no run-only asset
- **THEN** the run mark does not have that text
