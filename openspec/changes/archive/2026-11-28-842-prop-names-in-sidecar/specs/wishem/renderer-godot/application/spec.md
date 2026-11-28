## MODIFIED Requirements

### Requirement: The application draws the construct through the link

The application SHALL open one link with one output subsystem with the prefix `godot-screen`, and SHALL draw the part `store` with the Godot renderer and the `ClearColor` view. The sidecar of the view SHALL attach it to the component type `Color` of the sample product, and its prop map SHALL map the name `color` to the field `color` of that component type. The application SHALL send no input.

#### Scenario: One tick

- **WHEN** the application draws the sample construct at tick 0 and the clock sends one tick
- **THEN** the picture has the color `#b91c1c`

#### Scenario: The sidecar

- **WHEN** a test reads `godot/views/ClearColor.view.json`
- **THEN** it has the kind `godot`, the component type `ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512`, and the prop map `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`
