# Spec Delta

## ADDED Requirements

### Requirement: The view error

The catalog SHALL have `ViewError`, which shows that one view cannot be drawn. It SHALL be a `Callout` of the variant `danger` with the title `The view <file> cannot be drawn.` and the first line of the message, at most 300 characters. Its root SHALL have `role="group"` with its title as the accessible name, and SHALL have no live region and no control. It SHALL use only the tokens and the components of the catalog, and add no token.

#### Scenario: A view that throws

- **WHEN** `ViewError` gets the file `Note.tsx` and the message `The note is broken.`
- **THEN** it shows the title `The view Note.tsx cannot be drawn.` and the text `The note is broken.`, in a group with the accessible name `The view Note.tsx cannot be drawn.`

#### Scenario: A long message

- **WHEN** the message has two lines, and the first line has 400 characters
- **THEN** it shows the first 300 characters of the first line and `…`, and not the second line

#### Scenario: A narrow column

- **WHEN** `ViewError` with a long file name and a long word in the message is shown in a container 320 pixels wide
- **THEN** the text wraps, and no part needs a horizontal scroll

### Requirement: The style guide shows the view error

The components section SHALL show `ViewError` in a group `views`, in light mode and in dark mode, with the specimens "View error", "View error, long message", and "View error, narrow".

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots `components-views-light.png` and `components-views-dark.png` match the baselines, and the axe check of the group finds no violation
