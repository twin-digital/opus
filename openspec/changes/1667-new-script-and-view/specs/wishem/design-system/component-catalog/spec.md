# Spec Delta

## ADDED Requirements

### Requirement: The look of the controls of new code

`New script` and `New view` SHALL be `Button` components of the `maker` variant in one row that wraps. The question for a name SHALL be a `Field` with a `TextInput` and the error line of the field, with `Create` (`maker`) and `Cancel`. The prop map message SHALL be a `Callout` of the variant `info` with `Add to the prop map` (`maker`). The status line SHALL be `text-small` in `fg`. The controls SHALL use no raw colour and SHALL add no token and no component.

#### Scenario: The colors in dark mode

- **WHEN** a person opens the specimen "New code, no file" in dark mode
- **THEN** each color of the controls comes from a token of the dark theme

### Requirement: The style guide shows the controls of new code

The group `type-panel` of the components section SHALL show the specimens "New code, no file", "New code, no view", "New code, name in use", "New code, making", "New code, not made", "Prop map, missing fields", "Prop map, adding", and "Prop map, not added", in light mode and in dark mode, with screenshot tests and the axe check.

#### Scenario: The states of the controls

- **WHEN** a person opens the components section
- **THEN** it shows each specimen of new code and of the prop map in light mode and in dark mode, and the axe check finds no violation
