## ADDED Requirements

### Requirement: The style guide shows the components of the Packages panel

The components section SHALL show the package list, the add package form, the remove check, the install status, and the Packages panel, each in light mode and in dark mode. The components SHALL use the tokens and the components of the catalog (`Panel`, `Field`, `TextInput`, `Select`, `Button`, `Badge`, `Callout`, `Spinner`) and no raw colour. They SHALL add no token.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows, in light mode and in dark mode, the specimens "Package list", "Package list, empty", "Package list, not installed", "Package list, not valid", "Package list, disabled", "Add package", "Add package, problems", "Add package, sending", "Add package, not added", "Add package, disabled", "Remove check, scripts", "Remove check, no script", "Remove check, removing", "Install status, installing", "Install status, needs install", "Install status, failed", "Install status, restart", "Install status, disabled", "Packages panel", "Packages panel, installing", "Packages panel, disabled", and "Packages panel, narrow"

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots of the components section in both themes match the baselines, and the axe check of the section finds no violation

#### Scenario: The roles

- **WHEN** a person looks at the specimens
- **THEN** `Add package` uses the maker role (the designer acts), `Remove` of the check uses the danger variant, `Installed` is a success badge, `Installing` an info badge with the spinner, `Needs install` a warning badge, and `Install failed` a danger badge
