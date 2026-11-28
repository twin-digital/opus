## ADDED Requirements

### Requirement: The sidecar of the ClearColor view has its prop map

The sidecar of the PixiJS view `ClearColor` of the page SHALL hold a prop map that maps the name `color` to the field `color` of the component type `Color` of the sample product.

#### Scenario: The prop map

- **WHEN** a test reads `src/views/ClearColor.view.json`
- **THEN** it has the kind `pixi`, the component type `ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512`, and the prop map `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`
