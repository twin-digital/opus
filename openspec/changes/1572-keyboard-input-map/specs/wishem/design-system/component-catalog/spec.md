## ADDED Requirements

### Requirement: The stage frame that takes the keys

A stage frame that takes the keys SHALL have `tabIndex` `0`. Focus SHALL change the color of its border to `maker-text` and draw a second pixel in the same color inside the border, for each focus, also after a click. The focus look SHALL NOT change the size of the frame.

#### Scenario: Taking keys

- **WHEN** a person clicks a stage frame that takes the keys
- **THEN** the border is `maker-text`, a second pixel in `maker-text` is inside the border, and the frame has the same size as before

## MODIFIED Requirements

### Requirement: The stage frame

The stage frame SHALL be a region with the name `Stage` on `ground`, with a 1-pixel border in `line` and the radius of 4 pixels. It SHALL hold the picture that it gets, or the zero state with the label `Stage` and the text that it gets. Its picture SHALL NOT get a color, a font, or a size from the frame. A scale of the picture by the stage frame is not a size from the frame: the picture keeps its layout size.

#### Scenario: No picture

- **WHEN** the stage frame gets the text `Not running. Press Run to start the product.` and no picture
- **THEN** it shows the zero state with the label `Stage` and that text

### Requirement: The run controls are in the style guide

The components section of the style guide SHALL show the button, the run bar, and the stage frame in each state, in light mode and in dark mode.

#### Scenario: The specimens of the run controls

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Button", "Button, maker", "Button, disabled", "Run bar, not running", "Run bar, starting", "Run bar, running", "Run bar, paused", "Run bar, paused at the start", "Run bar, failed", "Run bar, not done", "Run bar, no link", "Stage, not running", "Stage, connecting", "Stage, no views", "Stage, not reachable", "Stage, a picture", "Stage, refused input", "Stage, a picture scaled to fit", "Stage, a picture larger than the stage", "Stage, taking keys", and "Stage, an input map that is not correct"
