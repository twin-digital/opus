## ADDED Requirements

### Requirement: The style guide shows a failed reload

The style guide SHALL show the run bar with the line of a failed reload, and the run bar with the line of a fault after a reload, in light and dark mode, at the full width and at a width of 390 pixels. The lines SHALL use the state "a line of a refusal or of a failure" of the run bar, with no new token and no new component. The screenshot tests and the accessibility tests of the components section SHALL cover them.

#### Scenario: The specimens

- **WHEN** a person opens the components section of the style guide
- **THEN** it shows a run bar with the line `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: SyntaxError: Unexpected token. The construct runs the earlier code.`, and a run bar with the line `The script Color failed at the event time/advance: boom. The construct has the new code. Press Resume to continue.`

#### Scenario: A narrow viewport

- **WHEN** the run bar with the line of a failed reload shows at a width of 390 pixels
- **THEN** the line wraps, and the page needs no horizontal scroll
