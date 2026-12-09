# Spec Delta

## ADDED Requirements

### Requirement: The style guide shows the controls of a component type

The components section SHALL show the form of a new component type, the form of a field, the label form, the remove check of a field, and the remove controls of a component type, each in light mode and in dark mode. They SHALL use the components of the catalog (`Field`, `TextInput`, `Select`, `Button`, `Callout`) and no raw colour, and SHALL add no token. The remove checks SHALL use the warning callout and the danger button, as the remove check of a secret does.

#### Scenario: The specimens

- **WHEN** the style guide shows the components section
- **THEN** it shows the specimens "New component type", "New component type, form", "New component type, label exists", "New component type, refused", "New component type, saving", "New component type, disabled", "Field form", "Field form, bytes", "Field form, asset", "Field form, label exists", "Field form, refused", "Field form, saving", "Label form", "Label form, label exists", "Label form, refused", "Label form, saving", "Remove check of a field", "Remove check of a field, removing", "Remove check of a field, refused", "Remove component type, used", "Remove component type, check", "Remove component type, removing", "Remove component type, refused", "Component type panel, fields", "Component type panel, no fields", "Component type panel, disabled controls", and "Component type panel, fields, narrow"

#### Scenario: The screenshot and axe tests

- **WHEN** the screenshot tests and the accessibility tests of the style guide run
- **THEN** each new specimen has a baseline in light mode and in dark mode, and axe finds no violation in it
