## ADDED Requirements

### Requirement: The style guide shows the edit controls of a component type

The components section SHALL show the edit controls of the component type panel and the section `Component types` of the product panel in each state, in light mode and in dark mode. They SHALL use the catalog components `Button`, `Callout`, `Field`, `TextInput`, and `Select`, no raw colour, and no new token.

#### Scenario: The specimens

- **WHEN** a person opens the components section
- **THEN** the group `type-panel` also shows "Component type panel, fields", "Component type panel, add field", "Component type panel, add bytes field", "Component type panel, add asset field", "Component type panel, add field error", "Component type panel, rename field", "Component type panel, remove field check", "Component type panel, rename type", "Component type panel, remove type check", "Component type panel, remove type refused", "Component type panel, saving", and "Component type panel, edit disabled", and the group `product` also shows "Component types", "Component types, new type form", "Component types, label error", "Component types, creating", and "Component types, disabled"

#### Scenario: The screenshot and the axe check

- **WHEN** the style guide tests run in the pinned browser image
- **THEN** the screenshots of the groups `type-panel` and `product` in both themes match the baselines, and the axe check of the section finds no violation

### Requirement: The roles of the edit controls

`Add field`, `Add`, `Create`, `New component type`, and `Save` SHALL use the maker role. `Remove` of a check SHALL use the danger variant. A check SHALL be a warning `Callout`, and a refused removal of a type a danger `Callout`.

#### Scenario: The roles

- **WHEN** a person looks at the specimens
- **THEN** `Add field` uses the maker role, `Remove` of the check "Component type panel, remove field check" uses the danger variant, and "Component type panel, remove type refused" is a danger callout
