# Spec Delta

## ADDED Requirements

### Requirement: The stage frame shows the focus look in each mode

The stage frame SHALL show the focus look while the focus is on the frame or on an element of its picture, with `takesKeys` and with none. The look SHALL NOT change the size of the frame.

#### Scenario: The focus in the picture

- **WHEN** a stage frame that does not take the keys holds a button of the picture, and the button has the focus
- **THEN** the frame shows the focus look, and the frame has the same size as before

## MODIFIED Requirements

### Requirement: The stage frame

The stage frame SHALL be a region with the name `Stage` on `ground`, with a 1-pixel border in `line` and the radius of 4 pixels. It SHALL hold the picture that it gets, or the zero state with the label `Stage` and the text that it gets. Its picture SHALL NOT get a color, a font, or a size from the frame. The picture keeps its layout size when the frame scales it. With `takesKeys`, it SHALL have `tabIndex` `0`. Else `wishem/workbench/stage` sets its `tabIndex`. Notes form a list.

#### Scenario: No picture

- **WHEN** the stage frame gets the text `Stopped. Press Run to start the product.` and no picture
- **THEN** it shows the zero state with the label `Stage` and that text

#### Scenario: Taking keys

- **WHEN** a person clicks a stage frame that takes the keys
- **THEN** the frame has `tabIndex` `0`, the border is `maker-text`, a second pixel in `maker-text` is inside the border (the focus look, for each focus), and the frame has the same size as before

#### Scenario: Two notes

- **WHEN** the stage frame gets a picture and two notes
- **THEN** it shows the two lines in order, in one element below the picture

### Requirement: The run controls are in the style guide

The components section of the style guide SHALL show the button, the run bar, and the stage frame in each state, in light mode and in dark mode.

#### Scenario: The specimens of the run controls

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Button", "Button, maker", "Button, disabled", "Run bar, stopped", "Run bar, starting", "Run bar, running", "Run bar, paused", "Run bar, paused at the start", "Run bar, failed", "Run bar, not done", "Run bar, no link", "Stage, stopped", "Stage, connecting", "Stage, no views", "Stage, not reachable", "Stage, a picture", "Stage, refused input", "Stage, a picture scaled to fit", "Stage, a picture larger than the stage", "Stage, taking keys", "Stage, an input map that is not correct", "Stage, the game has the keys", and "Stage, no part of the game takes the keys"
