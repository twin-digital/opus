# Spec Delta

## ADDED Requirements

### Requirement: The style guide shows the components of the secrets

The components section SHALL show the secret key form, the remove check of a secret, the secret list, the settings panel, and the row `Secrets` of the component type panel, each in light mode and in dark mode. They SHALL use the components of the catalog (`Panel`, `Field`, `TextInput`, `Button`, `Badge`, `Callout`, `Spinner`) and no raw colour, and SHALL add no token.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** it shows the specimens "Secret key form", "Secret key form, refused", "Secret key form, saving", "Remove check of a secret", "Remove check of a secret, removing", "Settings panel", "Settings panel, empty", "Settings panel, loading", "Settings panel, error", "Settings panel, narrow", "Component type panel, needs a key", "Component type panel, key stored", "Component type panel, reading the store", and "Component type panel, store error"

#### Scenario: The roles

- **WHEN** a person looks at the specimens
- **THEN** `Save key` uses the maker role, `Remove` of the check uses the danger variant, `Stored` is a success badge, and `Needs a key` is a warning badge

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots `components-secrets-light.png` and `components-secrets-dark.png` match the baselines, and the axe check of the section finds no violation
