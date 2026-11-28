## MODIFIED Requirements

### Requirement: A Godot view is attached by a sidecar

A Godot view SHALL be a GDScript file `<name>.gd` with the functions `create()` and `update(node, props, viewport)`. Its sidecar `<name>.view.json` SHALL hold `{ "kind": "godot", "componentType": "<ID>" }`. The renderer SHALL draw each component whose component type has a view, with one node for each component, and SHALL draw no component of a type with no view.

#### Scenario: A component type with a view

- **WHEN** the folder of views holds `ClearColor.gd` and `ClearColor.view.json` with the ID of the component type `Clear color`, and the store holds one entity with that component
- **THEN** the renderer makes one node for that component

#### Scenario: A sidecar of a different kind

- **WHEN** the folder of views holds a sidecar with the kind `pixi`
- **THEN** the renderer ignores that sidecar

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

### Requirement: The renderer gives the entity at a point

The renderer SHALL give the entity, the component, and the component type of the top visible node whose rectangle holds a point of the viewport, and no value when no visible node holds the point.

#### Scenario: A point on the clear color

- **WHEN** the renderer draws one `ClearColor` component and code asks for the point 10, 10
- **THEN** the renderer gives the ID of the entity, the ID of the component, and the ID of the component type `Clear color`

## ADDED Requirements

### Requirement: The Godot renderer draws each enabled component

The renderer SHALL make one node for each component, also for two components of one type in one entity. It SHALL make no node for a component that has `enabled: false`, and no node for a component of an entity that has `enabled: false`.

#### Scenario: Two components of one type

- **WHEN** the store holds one entity with two `Clear color` components
- **THEN** the renderer makes two nodes, one for each component

#### Scenario: A disabled entity or component

- **WHEN** an entity has `enabled: false`, or one of its components has `enabled: false`
- **THEN** the renderer makes no node for each component of that entity, or for that component
