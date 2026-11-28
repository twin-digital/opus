## MODIFIED Requirements

### Requirement: A Godot view is attached by a sidecar

A Godot view SHALL be a GDScript file `<name>.gd` with the functions `create()` and `update(node, props, viewport)`. Its sidecar `<name>.view.json` SHALL hold `{ "kind": "godot", "componentType": "<ID>", "props": { … } }`, with the prop map of `wishem/renderer-html/views`. The renderer SHALL draw each component whose component type has a view, with one node for each component, and SHALL draw no component of a type with no view.

#### Scenario: A component type with a view

- **WHEN** the folder of views holds `ClearColor.gd` and `ClearColor.view.json` with the ID of the component type `Clear color` and its prop map, and the store holds one entity with that component
- **THEN** the renderer makes one node for that component

#### Scenario: A sidecar of a different kind

- **WHEN** the folder of views holds a sidecar with the kind `pixi`
- **THEN** the renderer ignores that sidecar

### Requirement: A Godot sidecar that is not correct is an error

The renderer SHALL report an error that names the file and SHALL draw no view for a sidecar that is not JSON, that has no text `componentType`, that has no prop map, whose entry `props` is not a correct prop map, whose view file is missing, or whose view has no `create` or no `update`. It SHALL report an error for two sidecars with one component type.

#### Scenario: A view file is missing

- **WHEN** the folder holds `Box.view.json` and no `Box.gd`
- **THEN** the renderer reports an error that names `Box.view.json`, and draws the other views

#### Scenario: A sidecar with no prop map

- **WHEN** the folder holds `Box.gd` and `Box.view.json` with the kind `godot`, a `componentType`, and no entry `props`
- **THEN** the renderer reports an error that names `Box.view.json` and the generator, and draws the other views

#### Scenario: A value that is not text

- **WHEN** the prop map of `Box.view.json` is `{ "size": 7 }`
- **THEN** the renderer reports an error that names `Box.view.json`, and draws the other views

### Requirement: A view gets one prop for each field

The renderer SHALL give a view one prop for each name of the prop map of its sidecar whose field holds a value in the component, with the value of that field. A name whose field has no value, or whose field the definition does not have, SHALL give no prop. The renderer SHALL NOT use the label of a field to name a prop, and a field that the map does not name SHALL give no prop.

#### Scenario: A label of two words

- **WHEN** a field has the label `Max health` and the value `10`, and the prop map maps `maxHealth` to that field
- **THEN** the view gets the prop `maxHealth` with the value `10`

#### Scenario: A label that gives an empty name

- **WHEN** the label of the field of the prop `title` changes to `???`, and the component holds a value in that field
- **THEN** the view gets the prop `title` with that value

#### Scenario: A label that starts with a digit

- **WHEN** the label of the field of the prop `title` is `2nd line`
- **THEN** the view gets the prop `title`, and the renderer gives no warning for it

#### Scenario: A field that the map does not name

- **WHEN** a component type has the fields `title` and `size`, the component holds a value in each field, and the prop map names only the field `title`
- **THEN** the view gets the prop `title`, and it gets no other prop

## ADDED Requirements

### Requirement: The Godot renderer warns about a name whose field does not exist

For each name of the prop map of a view in the table of views whose field the definition of its component type does not have, the renderer SHALL write one warning to the output of Godot, and SHALL continue to draw. The warning SHALL name the sidecar file, the name, the field ID, and the component type ID, with the same text as the warning of the React renderer. The renderer SHALL write the warnings again only when their text changes, and again after a new link of the application.

#### Scenario: A name whose field does not exist

- **WHEN** the prop map of `ClearColor.view.json` maps `alpha` to `fld_00000000-0000-4000-8000-000000000000`, which the definition of `Color` does not have
- **THEN** the output of Godot has one warning that names `ClearColor.view.json`, `alpha`, the field ID, and the component type ID, and the view draws with the prop `color`

#### Scenario: An input that leaves the definitions as they were

- **WHEN** the renderer wrote the warning for the name `alpha`, and an input then changes the value of the field `color`
- **THEN** the output of Godot gets no new warning

#### Scenario: A component type with no component

- **WHEN** a prop map has a name whose field does not exist, and no entity has a component of its type
- **THEN** the output of Godot has one warning for that name

#### Scenario: A new link of the application

- **WHEN** the Godot application wrote the warning for a name whose field does not exist, the construct stops, and the application connects to the construct again
- **THEN** the output of Godot has the warning one more time, after the line `wishem-godot: connected (link 2)`

## REMOVED Requirements

### Requirement: The Godot renderer warns about a label that gives an empty name

**Reason**: A label no longer gives the name of a prop, so a label that gives an empty name does not change the props of a Godot view.
**Migration**: The generator of `wishem/renderer-html/view-types` refuses such a label when it writes a new prop map. A name of a prop map that is empty makes the sidecar not correct.

### Requirement: The Godot renderer warns about two labels that give the same name

**Reason**: A label no longer gives the name of a prop. Two labels that give one name do not change the props of a Godot view.
**Migration**: The generator of `wishem/renderer-html/view-types` refuses two such labels when it writes a new prop map. The scenario "A new link of the application" moves to the requirement "The Godot renderer warns about a name whose field does not exist".
