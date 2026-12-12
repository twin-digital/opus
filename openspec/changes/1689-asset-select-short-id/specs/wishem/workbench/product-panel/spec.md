# Spec Delta

## ADDED Requirements

### Requirement: The closed asset select shows the short ID of the value

When the closed select of an `asset` field shows the text of an asset option, it SHALL show the label and the short ID as two parts. The label SHALL be cut with an ellipsis when it does not fit, and the short ID SHALL stay fully visible inside the select when the select is 128 pixels wide or more. Nothing SHALL draw over the native arrow or outside the select. The open list, the value, the accessible name, and the accessible value of the select SHALL NOT change.

#### Scenario: A long label in a narrow panel

- **WHEN** the field holds the ID of an asset with the label `portrait-of-the-old-king-of-the-northern-ring`, and the select is 240 pixels wide
- **THEN** the closed select shows the start of the label, an ellipsis, and the full short ID of the asset inside the select

#### Scenario: A very narrow select

- **WHEN** the field holds the ID of an asset, and the select is 100 pixels wide
- **THEN** the short ID can be clipped at the edge of the text area, and nothing draws over the native arrow or outside the select

#### Scenario: A short label

- **WHEN** the field holds the ID of an asset with the label `ring`
- **THEN** the closed select shows `ring` and the short ID, with no ellipsis

#### Scenario: The open list keeps the full text

- **WHEN** the designer opens the select of that field
- **THEN** each option shows its full text `<label> · <short ID>`, and the accessible value of the select is the full text of the selected option

#### Scenario: A value that a wish sets

- **WHEN** an agent tool or a hand edit of `state.json` sets the field to the ID of a different asset
- **THEN** the closed select shows the label and the short ID of that asset, with no reload

#### Scenario: A value with no asset text

- **WHEN** the field holds a string that no asset has as its ID, and the row has no text for it
- **THEN** the closed select shows the short ID of the string as the text of the native select, in one part
