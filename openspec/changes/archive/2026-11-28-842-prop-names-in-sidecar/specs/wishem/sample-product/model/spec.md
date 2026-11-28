## ADDED Requirements

### Requirement: The sidecars of the sample product have prop maps

Each sidecar of `views/react/` of the sample product SHALL hold a prop map. The prop map of `ClearColor.view.json` SHALL map `color` to the field `color` (`fld_694d6cb2-97e8-444e-961e-aa76744837fb`). The prop map of `Count.view.json` SHALL map `count` to the field `count` (`fld_ef085a2e-22ef-4409-bac4-9cd5648d0705`).

#### Scenario: The prop maps

- **WHEN** a test reads `views/react/ClearColor.view.json` and `views/react/Count.view.json`
- **THEN** the first has the prop map `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`, and the second has the prop map `{ "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" }`

#### Scenario: A new label of the count

- **WHEN** the label of the field `count` of the component type `Counter` changes to `Total`, and the React renderer draws a `Counter` component with the value `42`
- **THEN** the view `Count` gets the prop `count` with `42`, and it shows the text `Count 42`
