## MODIFIED Requirements

### Requirement: The asset list

The asset list SHALL show the mono label `Assets` and the number of assets in `fg-muted`, and one list item for each shown asset: the thumbnail, the label of the asset (`wishem/workbench/product-panel`) in `fg` UI text, the badge `Disabled` for a disabled asset, and the short ID and the number of uses as mono labels in `fg-muted`. Each item SHALL be an option of a listbox with the name `Assets`. With no asset, it SHALL show the zero state with the label `Assets` and the text `No assets yet.`

#### Scenario: Two assets

- **WHEN** the list gets an asset with one use and a disabled asset with no use
- **THEN** it shows `Assets` and `2`, `1 use`, `0 uses`, and one badge `Disabled`

#### Scenario: A long name

- **WHEN** the label of an asset is longer than the column
- **THEN** the text wraps, and the list needs no horizontal scroll

#### Scenario: Twenty assets

- **WHEN** the list gets 20 assets
- **THEN** the header shows `Assets` and `20`, the number of all assets, and the list shows 8 items

### Requirement: The asset list with a keyboard

The asset list SHALL have one option in the Tab order: the selected option when it is shown, else the option that last had the focus when it is shown, else the first shown option. Down and Up SHALL move the focus to the next and the previous shown option, and SHALL stop at the ends. Home and End SHALL move the focus to the first and the last shown option. Enter and Space SHALL select the option with the focus, except an option with `aria-disabled="true"`. A move of the focus SHALL NOT select.

#### Scenario: Arrow keys and Enter

- **WHEN** the first of three options has the focus, and the designer presses Down two times and then Enter
- **THEN** the focus is on the third option, and the list calls its select function one time with the ID of the third asset

#### Scenario: The ends of the list

- **WHEN** the last option has the focus, and the designer presses Down, then Home
- **THEN** the focus stays on the last option after Down, and goes to the first option after Home

#### Scenario: The focused option goes away

- **WHEN** an option has the focus, and its asset goes out of the shown items
- **THEN** the focus goes to the option of the Tab order, or to the list when no option is shown

#### Scenario: Enter on a run-only option

- **WHEN** an option with `aria-disabled="true"` has the focus, and the designer presses Enter or Space
- **THEN** the list does not call its select function

## ADDED Requirements

### Requirement: The asset list shows a run-only item

The asset list SHALL show the badge `Added in run` (variant `info`) in the item of a run-only asset, and the option of that item SHALL have `aria-disabled="true"`.

#### Scenario: A run-only asset

- **WHEN** the list gets an asset with the field `runOnly`
- **THEN** its item shows the badge `Added in run`, and the option has `aria-disabled="true"`

### Requirement: The style guide shows the run-only asset

The style guide SHALL show the specimens `Asset list, run-only item` and `Asset list, run-only item, disabled`, and the specimen `Product panel, running` SHALL show one run-only asset, each in light and dark.

#### Scenario: The specimens

- **WHEN** the style guide shows the asset components
- **THEN** it shows these specimens, and the axe test of each has no violation
