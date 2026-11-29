# Spec Delta

## ADDED Requirements

### Requirement: The style guide shows the fault of a write through a reference

The style guide SHALL show the run bar with the line of a fault of a write through a reference, and the inspector with the callout `Script error` of that fault, in light and dark. The specimens SHALL use only the tokens and the components of the catalog, and no new token.

#### Scenario: The run bar

- **WHEN** a person opens the components section of the style guide
- **THEN** the specimen "Run bar, reference fault" shows the status `Paused` and the line that ends with `Select a different component, or repair the target, then press Resume.`

#### Scenario: The inspector

- **WHEN** a person opens the components section of the style guide
- **THEN** the specimen "Inspector, reference fault" shows the callout `Script error` with the text of the fault in the group of the `Painter` component, and the axe check of the section finds no violation in light or dark
