## ADDED Requirements

### Requirement: The pixel view

The pixel view SHALL show the label `Pixel view`, the size text, and the column and row numbers as mono labels in `fg-muted`. The grid SHALL be on `ground` with a border in `line`, and the lines between the pixels SHALL be in `control-border`. The image SHALL be decorative for a screen reader, and the browser SHALL NOT start a drag of it.

#### Scenario: The grid of a 2 by 2 image

- **WHEN** the pixel view gets an image of 2 by 2 pixels and a grid area of 400 pixels
- **THEN** it shows a grid of 64 by 64 pixels with no smoothing, one line between the columns and one between the rows in `control-border`, and the numbers `0` and `1` above and at the start

#### Scenario: The name for a screen reader

- **WHEN** a screen reader reads the pixel view of an image of 48 by 48 pixels
- **THEN** it reads `Pixel view` and `48 × 48 px`, and it reads no text for the image

#### Scenario: A narrow viewport

- **WHEN** the pixel view of an image of 48 by 48 pixels is shown in a viewport 390 pixels wide
- **THEN** the grid and its numbers are in the width of the viewport, and no part needs a horizontal scroll

### Requirement: The states of the pixel view look

The states of the pixel view SHALL be loading, shown, no image, not shown, size unknown, and too large. Loading SHALL show the grid box at its size with no visible image. Each other state with no grid SHALL show its text as UI text in `fg-muted`, below the label row.

#### Scenario: The text of a state

- **WHEN** the pixel view gets no hash
- **THEN** it shows the label row `Pixel view` and the UI text `no image` in `fg-muted`, and no grid box

### Requirement: The style guide shows the pixel view

The components section SHALL show, in light mode and in dark mode, the specimens "Pixel view" (48 by 48 pixels), "Pixel view, two pixels", "Pixel view, large image", "Pixel view, no image", "Pixel view, not shown", "Pixel view, size unknown", and "Pixel view, narrow" (a column of at most 358 pixels), with images of `data:` URLs. The screenshot and accessibility tests of the section SHALL cover them, at the full width and at 390 pixels.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows each specimen, axe finds no violation in light mode and in dark mode, and the page requests nothing from a different host

#### Scenario: The numbers of the 48 by 48 specimen

- **WHEN** a person looks at "Pixel view, narrow"
- **THEN** the first column number is `0`, the last column number is `47`, and the specimen needs no horizontal scroll
