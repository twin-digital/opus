# Spec Delta

## MODIFIED Requirements

### Requirement: The field row of an asset field

The field row of an `asset` field SHALL use the select of the field row of a `component` field, with one option for each asset that it gets and no group label. The states SHALL be those of a select of the field row. The closed select SHALL show the label, cut with an ellipsis, and then the short ID as a mono label in `fg-muted`. The short ID SHALL be cut in no select of 128 pixels or more. A disabled select SHALL show the label in `fg-muted`.

#### Scenario: An asset

- **WHEN** the row gets two assets and the ID of the second
- **THEN** the select shows the text of the second, for example `Image · a_5f0e1d2c`

#### Scenario: A value that is not an option

- **WHEN** the row holds an ID that no option has
- **THEN** the select shows one disabled option that is selected, with the text of the value, or its short ID when the row has no text for it

#### Scenario: A refused change

- **WHEN** the change function gives a refusal
- **THEN** the line below the select shows `The value is not saved.` and the reason in `danger-text`, in an element with the role `alert`

#### Scenario: A long label in the style guide

- **WHEN** the style guide shows the specimen "Field row, asset, long name" in a box of 384 pixels (a select of about 278 pixels), in light mode and in dark mode
- **THEN** the closed select shows the start of the label `Portrait of the old king of the northern ring` (cut with an ellipsis), and the short ID `a_5f0e1d2c` as a mono label inside the select, the native arrow of the select stays visible, and the axe check of the section finds no violation
