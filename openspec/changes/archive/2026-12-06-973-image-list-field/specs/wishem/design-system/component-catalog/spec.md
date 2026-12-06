# Spec Delta

## ADDED Requirements

### Requirement: The field row of a list of images

The control of an `image-list` field SHALL be an ordered list in the third column of the field row. Each item SHALL show the thumbnail, and beside it the candidate text and the notes. The mono label of the type SHALL be `IMAGE-LIST`. The row SHALL have the button `Clear` and no other control. No new token and no new component SHALL be added.

#### Scenario: The accessible names

- **WHEN** the row of the field `images` shows two items
- **THEN** the list has the accessible name `images`, each thumbnail is decorative, and the only control of the row is the button `Clear images`

### Requirement: The text of an item of a list of images

The candidate text SHALL be the labels of the components of the asset in `fg` and the short ID in the mono label style, or `no candidate` in `fg-muted`. The notes SHALL be a description list below the candidate text: each name in the mono label style and each value in `fg`, or `no notes` in `fg-muted`.

#### Scenario: An item with two notes

- **WHEN** an item has no candidate and the notes `{ "changed": 12, "dropped": "fills 40 %" }`
- **THEN** the item shows `no candidate` in `fg-muted`, and a description list with the names `changed` and `dropped` in the mono label style and the values `12` and `fills 40 %` in `fg`

#### Scenario: A narrow column

- **WHEN** the row is shown in the specimen "Field row, image list, narrow" of `Narrow.tsx`, a container 320 pixels wide, with a note whose value is longer than the column
- **THEN** the value wraps beside the thumbnail, the item number stays beside the thumbnail, the button `Clear` stays in view, and no part needs a horizontal scroll

#### Scenario: The keyboard

- **WHEN** the designer moves the focus with Tab through the row
- **THEN** the focus goes to the button `Clear` and to no item

### Requirement: The style guide shows the field row of a list of images

The components section SHALL show the field row of a list of images in each state, in light mode and in dark mode. The specimens SHALL use images of `data:` URLs.

#### Scenario: The states with items

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Field row, image list" (two items: one with a candidate and no notes, one with no candidate and two notes), "Field row, image list, clearing" (the button disabled and `Saving`), "Field row, image list, not cleared" (the alert line), and "Field row, image list, disabled" (no clear function)

#### Scenario: The states with no item

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Field row, image list, empty" and "Field row, image list, no value"

#### Scenario: The states of the images

- **WHEN** a person opens the components section
- **THEN** it shows the specimen "Field row, image list, image states" with an item whose image is not shown and an item whose image is loading

#### Scenario: The specimens of a list of images

- **WHEN** a person opens the components section
- **THEN** the screenshot of the group `product` holds the seven specimens, the narrow specimen is in `Narrow.tsx`, axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host
