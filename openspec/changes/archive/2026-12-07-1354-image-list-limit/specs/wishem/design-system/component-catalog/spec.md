## MODIFIED Requirements

### Requirement: The field row of a list of images

The control of an `image-list` field SHALL be an ordered list in the third column of the field row. Each item SHALL show the thumbnail, and beside it the candidate text and the notes. The mono label of the type SHALL be `IMAGE-LIST`. The row SHALL have the button `Clear`, the button of a long list above the limit, and no other control. No new token and no new component SHALL be added.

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

- **WHEN** the designer moves the focus with Tab through a row of 8 items or fewer
- **THEN** the focus goes to the button `Clear` and to no item

## ADDED Requirements

### Requirement: The control of a long list

Above the limit, the row of an `image-list` field and the list control of an `asset-list` field SHALL show one line above the items: the count text in `text-ui` and `fg-muted`, and the button `Show all <count>` or `Show the last 8` in the `quiet` variant of `Button`. The control SHALL use only the tokens and the components of the catalog. The line SHALL wrap in a container 320 pixels wide.

#### Scenario: The line of a long list

- **WHEN** the row of the field `images` holds 20 items
- **THEN** the line above the list shows `8 of 20 shown` and the quiet button `Show all 20`, and the list starts at the number 13

#### Scenario: A narrow column

- **WHEN** the row of a long list is shown in a container 320 pixels wide
- **THEN** the button of the long list and the button `Clear` stay in view, and no part needs a horizontal scroll

### Requirement: The control of a long list with a keyboard and a screen reader

The button SHALL be a native button with `aria-expanded` (`false` for the last 8, `true` for all) and `aria-controls` that names the list. Its accessible name SHALL be its text and the label of the field, for example `Show all 20 images`. The list SHALL have the count text as its description. After an activation, the focus SHALL stay on the button. When the button goes away while it has the focus, the focus SHALL go to the button `Clear` of the row.

#### Scenario: Activation with the keyboard

- **WHEN** the button `Show all 20 images` has the focus and the designer presses Enter
- **THEN** the list shows 20 items, the button has the name `Show the last 8 images` and `aria-expanded="true"`, and the focus stays on it

#### Scenario: The Tab order

- **WHEN** the designer moves the focus with Tab through the row of a long list of images
- **THEN** the focus goes to the button of the long list, then to the button `Clear`, and to no item

#### Scenario: The button goes away

- **WHEN** the button `Show the last 8 images` has the focus, and a client of the link sets the value to 3 items
- **THEN** the row shows the 3 items and no button of a long list, and the focus is on the button `Clear images`

### Requirement: The style guide shows the control of a long list

The components section SHALL have the group `long-lists`, in light mode and in dark mode, with ten specimens of the control of a long list. The specimens SHALL use images of `data:` URLs.

#### Scenario: The specimens of a long list

- **WHEN** a person opens the components section
- **THEN** the screenshot of the group `long-lists` holds the ten specimens "Field row, image list, eight", "Field row, image list, nine", "Field row, image list, long", "Field row, image list, long, all shown" (10 items), "Field row, asset list, long", "Field row, asset list, long, all shown" (10 items), "Field row, asset list, long, disabled", "Field row, asset list, long, saving", "Field row, image list, long, narrow", and "Field row, asset list, long, narrow", axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host

#### Scenario: The narrow specimens

- **WHEN** a test sets the viewport to 390 pixels wide
- **THEN** the two narrow specimens need no horizontal scroll, and the button of the long list and the button `Clear` of each are in view
