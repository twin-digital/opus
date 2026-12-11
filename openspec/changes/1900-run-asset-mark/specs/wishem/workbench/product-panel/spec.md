## MODIFIED Requirements

### Requirement: The assets section shows its last assets

When the model of the panel holds more than `LIST_LIMIT` (8) assets, the assets section SHALL show the last 8 assets in the order of the model. A line above the items SHALL show the text `<shown> of <count> shown` and the button `Show all <count>`. With 8 assets or fewer, the section SHALL show each asset and no such line. The header SHALL show the number of all assets of the model, plus the run-only assets in the run mode. The run-only assets count as the last items of the list.

#### Scenario: Twenty-three assets

- **WHEN** the workbench model holds 23 assets, and the designer selects `Workbench (tools)`
- **THEN** the section shows the assets 16 to 23, the header number `23`, the text `8 of 23 shown`, and the button `Show all 23`

#### Scenario: Eight assets

- **WHEN** the model of the panel holds 8 assets
- **THEN** the section shows the 8 items, and no count text and no button `Show all`

#### Scenario: Nine assets

- **WHEN** the model of the panel holds 9 assets
- **THEN** the section shows the assets 2 to 9, the text `8 of 9 shown`, and the button `Show all 9`

#### Scenario: A new asset of a long model

- **WHEN** the section shows the last 8 of 23 assets, and a client of the link sends `store/add-asset` for a new asset
- **THEN** the section shows the new asset last, the first of the 8 earlier shown assets goes out of view, and the text is `8 of 24 shown`, with no reload

#### Scenario: A run-only asset in a long list

- **WHEN** the model holds 8 assets and the run adds `glow`
- **THEN** the section shows the assets 2 to 8 and `glow`, the text `8 of 9 shown`, and the button `Show all 9`

### Requirement: A click on an asset selects it

A click on an item of the assets section, or Enter or Space while the item has the focus, SHALL select its asset, except an item of a run-only asset (see "A run-only asset cannot be selected"). The item of the selected asset SHALL be marked as selected. A second selection of the same asset SHALL keep it selected. A selection SHALL send no input.

#### Scenario: A click on the row

- **WHEN** the designer clicks the item `ring` of the assets section
- **THEN** the item `ring` is marked as selected, the inspector shows the asset `ring`, and the hub records no input

#### Scenario: Enter on the row

- **WHEN** the item `ring` has the focus, and the designer presses Enter
- **THEN** the item `ring` is marked as selected, and the focus stays on it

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
