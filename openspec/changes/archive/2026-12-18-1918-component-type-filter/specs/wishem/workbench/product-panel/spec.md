# Spec Delta

## ADDED Requirements

### Requirement: The list of the component types has a filter box

When the model of the panel has one or more component types, the section `Component types` SHALL show a search box with the name `Filter component types`, below `New component type` and above the rows of the types. The box SHALL be the filter box of the entity list. A row of a type SHALL show when the trimmed text is empty, or is in the label of the type, with upper case and lower case equal. The rows SHALL stay in the order of the labels. The filter SHALL send no input.

#### Scenario: The parts of the box

- **WHEN** the box `Filter component types` has the text `co`
- **THEN** it has a `searchbox` with the name `Filter component types`, a button `Clear filter`, and one element with the role `status` that does not show

#### Scenario: One of three types matches

- **WHEN** the model has the types `Coin`, `Image`, and `Item`, and the person types `co` in `Filter component types`
- **THEN** the list shows only the row `Coin`

#### Scenario: Upper case and lower case are equal

- **WHEN** the model has the type `Health bar`, and the person types `HEALTH`
- **THEN** the list shows the row `Health bar`

#### Scenario: The ID does not match

- **WHEN** the person types the first 6 characters of the ID of a type, and no label holds them
- **THEN** the list shows no row of a type

#### Scenario: A model with no type

- **WHEN** the model of the panel has no component type
- **THEN** the section shows no filter box

### Requirement: The filter of the component types shows its count

While the trimmed text of `Filter component types` is not empty, the count of the title row of the section SHALL be `<shown> of <total>`, and the status region SHALL hold the text `<shown> of <total> component types shown`. With an empty text, the count SHALL be the total, and the status region SHALL be empty. The count SHALL count only the rows of the types, not the files of the group `No component type`.

#### Scenario: The count after a change of the text

- **WHEN** the model has 3 types, and the person types `co`, which only `Coin` matches
- **THEN** the count is `1 of 3`, and the status region has the text `1 of 3 component types shown`

#### Scenario: The count follows the model

- **WHEN** the filter `co` shows 1 of 3 types, and a client of the link adds the type `Coin stack`
- **THEN** the list shows the rows `Coin` and `Coin stack` and the count `2 of 4`, with no reload

### Requirement: The filter of the component types has a message when no row matches

While the trimmed text of `Filter component types` is not empty and no type matches, the section SHALL show the text `No component type matches the filter.` in place of the rows of the types.

#### Scenario: No match

- **WHEN** the person types `zzz` in `Filter component types`, and no label holds it
- **THEN** the section shows `No component type matches the filter.`, the count `0 of 3`, and no row of a type

### Requirement: The filter of the component types clears

While `Filter component types` has text, the button `Clear filter` SHALL show next to it. The button and the key Escape in the box SHALL clear the text and keep the focus in the box. Escape in an empty box SHALL do nothing. A change of the select `Model` SHALL clear the text.

#### Scenario: The button Clear filter

- **WHEN** the filter `co` shows 1 of 3 types, and the person activates `Clear filter`
- **THEN** the list shows the 3 rows, the count `3`, the box is empty and has the focus, and the button `Clear filter` does not show

#### Scenario: Escape in the box

- **WHEN** the box has the text `it`, and the person presses Escape in it
- **THEN** the box is empty, and the list shows each row of a type

### Requirement: The group No component type stays with a filter

The filter SHALL NOT hide the group `No component type` or its files. The group SHALL show below the rows of the types, or below the message for no match.

#### Scenario: A script with no type and a filter

- **WHEN** the group `No component type` has the file `Orphan.ts`, and the person types `zzz`
- **THEN** the section shows `No component type matches the filter.` and, below it, the group with `Orphan.ts`

### Requirement: The keys of the list of the component types with a filter

While the filter hides rows, the arrow keys of the list SHALL move only between the shown rows, and Enter SHALL open the component type panel of the row with the focus. When the filter hides the row that has the tab stop of the list, the first shown row SHALL get the tab stop.

#### Scenario: The arrow keys skip a hidden row

- **WHEN** the model has the types `Coin`, `Image`, and `Item`, the row `Coin` has the tab stop, the person types `m`, which `Image` and `Item` match, and presses Tab to the list
- **THEN** the focus is on the row `Image`, and ArrowDown moves it to the row `Item`

#### Scenario: Enter on a shown row

- **WHEN** the filter `co` shows the row `Coin`, the focus is on that row, and the person presses Enter
- **THEN** the component type panel of `Coin` opens

### Requirement: The filter of the component types keeps its text

The text of `Filter component types` SHALL stay while the component type panel shows, and after `Back to the product panel`.

#### Scenario: Back to the filtered list

- **WHEN** the filter `co` shows the row `Coin`, the person opens the panel of `Coin`, and presses `Back to the product panel`
- **THEN** the box has the text `co`, and the list shows only the row `Coin`

## MODIFIED Requirements

### Requirement: The list of the component types with a keyboard

The rows SHALL have one tab stop: the row that last had the focus, else the first row. Tab SHALL move from `New component type` to the box `Filter component types`, from the box to `Clear filter` when the box has text, then to that row, and from that row to the next control after the list. ArrowDown and ArrowUp SHALL move the focus to the next and the previous row, with no wrap. Home and End SHALL move the focus to the first and the last row. A row with the focus SHALL show the focus ring.

#### Scenario: The arrow keys

- **WHEN** the rows are `Coin`, `Image`, and `Position`, the box `Filter component types` is empty and has the focus, and the person presses Tab, ArrowDown, and ArrowDown
- **THEN** the focus is on the row `Position`

#### Scenario: One tab stop

- **WHEN** the focus is on the row `Coin`, and the person presses Tab
- **THEN** the focus leaves the list of the component types

#### Scenario: Enter opens the row with the focus

- **WHEN** the focus is on the row `Image`, and the person presses Enter
- **THEN** the component type panel of `Image` shows

### Requirement: The section Component types

The left column of the product panel SHALL have a section with the name `Component types`, below the entity list and above the assets section. Its order SHALL be: the title row with the label `Component types` and the count (see "The filter of the component types shows its count"), the button `New component type`, the box `Filter component types` when the model has one or more types, the rows of the types, then the group `No component type`. With no input port, the button SHALL be disabled.

#### Scenario: The section

- **WHEN** the product panel shows
- **THEN** the section `Component types` with `New component type` is between the entity list and the section `Assets`

#### Scenario: The order of the section

- **WHEN** the model has the types `Coin` and `Image`
- **THEN** the section shows, in this order, the title row `Component types 2`, `New component type`, the rows `Coin` and `Image`

### Requirement: The list shows each component type of the model

While the trimmed text of the box `Filter component types` is empty, the section `Component types` SHALL show one row for each component type of the model of the select `Model`, also for a type that no entity and no asset uses. While the trimmed text is not empty, the list SHALL show only the matched types (see "The list of the component types has a filter box"). The rows SHALL be in the order of the labels, with upper case and lower case equal, and then in the order of the IDs. The list SHALL send no input.

#### Scenario: A new project

- **WHEN** a new project shows, with the types `Image` and `Position` and no entity
- **THEN** the section shows the rows `Image` and `Position`, in this order, and the title row shows `2`

#### Scenario: The order of the labels

- **WHEN** the model has the types `item`, `Coin`, and `Image`, in this order in the definitions
- **THEN** the rows are `Coin`, `Image`, `item`

#### Scenario: A model with no type

- **WHEN** the model of the panel has no component type
- **THEN** the section shows `No component types yet.` below `New component type`, and the title row shows `0`
