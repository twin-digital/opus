# wishem/renderer-godot/renderer Specification

## Purpose

Defines the Godot renderer: how it draws Godot views from a port, how a Godot view and its sidecar attach to a component type, the props of a view, the `ClearColor` view, the entity at a point, and the stop.

## Requirements

### Requirement: The renderer reads only through the port

The renderer SHALL read the joined state through `read` and get the events through `subscribe` of the port that it gets. It SHALL send no input and SHALL NOT close the port. It SHALL draw at once from `read()`, and again after each event when the part `store` is a different object.

#### Scenario: A field changes

- **WHEN** the renderer draws an entity and the port gives an `applied` event with a new part `store` in which a field of that entity changed
- **THEN** the node of that component has the new value, and the record of the hub holds no input of the renderer

#### Scenario: An event that leaves the part store the same

- **WHEN** the port gives an `applied` event and the part `store` is the same object
- **THEN** the renderer calls no view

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

### Requirement: The renderer orders and removes nodes

The renderer SHALL put the nodes in the order of the entities, and then in the order of the components of each entity. It SHALL make a node for a new component, and SHALL remove and free the node of a component that is gone or that is not enabled now. It SHALL call `update` with the size of the viewport at each update.

#### Scenario: An entity is removed

- **WHEN** the store removes an entity that the renderer draws
- **THEN** its node leaves the tree and is freed

#### Scenario: The order of two components

- **WHEN** an entity has the `Clear color` components `a` and then `b`
- **THEN** the node of `b` is after the node of `a`

#### Scenario: A component is disabled and enabled again

- **WHEN** an input sets `enabled` of a component to `false`, and a later input sets it to `true`
- **THEN** after the first input its node leaves the tree and is freed, and after the second input the renderer makes a new node for it, in the order of the components

### Requirement: The ClearColor view fills the viewport

The view `ClearColor` SHALL make one rectangle node that covers the full viewport, with the color of the prop `color`, as the requirement "A color of the sample construct is #rrggbb" of `wishem/renderers/sample-construct` gives it. When the prop has no value or is not a color, the node SHALL have the fallback color `#ff00ff`. The node SHALL stay visible.

#### Scenario: A color

- **WHEN** the prop `color` is `#b91c1c` and the viewport is 640 by 360 pixels
- **THEN** the node is visible, covers 640 by 360 pixels, and has the color `#b91c1c`

#### Scenario: A value that is not a color

- **WHEN** the prop `color` is `not a color`
- **THEN** the node is visible, covers the viewport, and has the color `#ff00ff`

#### Scenario: No value

- **WHEN** the props have no `color`
- **THEN** the node is visible and has the color `#ff00ff`

#### Scenario: A color that Godot reads and the rule refuses

- **WHEN** the prop `color` is `1d4ed8` or `#1d4ed880`
- **THEN** the node has the color `#ff00ff`, with an alpha of 1

### Requirement: The renderer gives the entity at a point

The renderer SHALL give the entity, the component, and the component type of the top visible node whose rectangle holds a point of the viewport, and no value when no visible node holds the point.

#### Scenario: A point on the clear color

- **WHEN** the renderer draws one `ClearColor` component and code asks for the point 10, 10
- **THEN** the renderer gives the ID of the entity, the ID of the component, and the ID of the component type `Clear color`

### Requirement: The renderer can stop

When the renderer stops, it SHALL remove its listener from the port and free its nodes. It SHALL NOT close the port. A second stop SHALL do nothing.

#### Scenario: An event after the stop

- **WHEN** the renderer stopped and the port gives an `applied` event
- **THEN** no view is called and no error occurs

### Requirement: The Godot renderer warns about a sidecar whose component type has no definition

For each view in the table of views whose component type has no definition in the part `store`, the renderer SHALL write one warning to the output of Godot, and SHALL continue to draw the other views. The warning SHALL name the sidecar file and the component type ID, with the same text as the warning of the React renderer. When the joined state has no part `store`, the renderer SHALL write no warning.

#### Scenario: A sidecar for a component type that is not defined

- **WHEN** the sidecar `ClearColor.view.json` names a component type ID that no definition of the part `store` has
- **THEN** the output of Godot has one warning that names `ClearColor.view.json` and the ID, and the renderer draws the other views

#### Scenario: The definition is added

- **WHEN** the renderer wrote the warning for a sidecar whose component type has no definition, and an input then adds the definition of that component type
- **THEN** the output of Godot gets no new warning, and the renderer draws the components of that type

#### Scenario: An input that leaves the definitions as they were

- **WHEN** the renderer wrote the warning for a sidecar whose component type has no definition, and an input then changes the value of a field
- **THEN** the output of Godot gets no new warning

#### Scenario: A joined state with no part store

- **WHEN** the joined state of the port has no part `store`, and the table of views has a view
- **THEN** the output of Godot gets no warning from the renderer

### Requirement: A Godot view gets a list of references as a list of IDs

The prop of a `reference-list` field SHALL be an `Array` of the entity IDs of its value, in the order of the value. The Godot renderer SHALL hold no entity: it SHALL draw each entity that a list names by the rules of an entity that nothing names.

#### Scenario: A deck of two cards

- **WHEN** the `reference-list` field `Cards` of the component of a view holds the IDs of `goat` and `owl`
- **THEN** the view gets the prop `cards` with an `Array` of the two IDs, the ID of `goat` first

#### Scenario: An empty list

- **WHEN** the field `Cards` holds `[]`
- **THEN** the view gets the prop `cards` with an empty `Array`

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

### Requirement: The Godot renderer draws each enabled component

The renderer SHALL make one node for each component, also for two components of one type in one entity. It SHALL make no node for a component that has `enabled: false`, and no node for a component of an entity that has `enabled: false`.

#### Scenario: Two components of one type

- **WHEN** the store holds one entity with two `Clear color` components with the colors `#1d4ed8` and `#b91c1c`
- **THEN** the renderer makes two nodes, the node of `#b91c1c` after the node of `#1d4ed8`, each with the color of its own component

#### Scenario: A disabled entity or component

- **WHEN** an entity has `enabled: false`, or one of its components has `enabled: false`
- **THEN** the renderer makes no node for each component of that entity, or for that component

### Requirement: The Godot renderer draws no asset

The renderer SHALL make no node for a component of an asset, also when the component type has a view. A view SHALL get the value of a `bytes` field or of an `asset` field as a string prop.

#### Scenario: An asset with a component that has a view

- **WHEN** the store holds one entity with a `Clear color` component and one asset with a `Clear color` component
- **THEN** the renderer makes one node, the node of the component of the entity

#### Scenario: An asset field

- **WHEN** a component with a view has an `asset` field whose value is `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`, and the prop map maps `image` to that field
- **THEN** the view gets the prop `image` with the value `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`
