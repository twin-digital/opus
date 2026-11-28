## MODIFIED Requirements

### Requirement: The renderer draws each component that has a view

The renderer SHALL keep one display object for each enabled component, of each entity in the part `store`, whose component type has a view in the table of views. The order of the display objects in the container SHALL be the order of the entities, and for one entity the order of its components. A later display object SHALL be drawn over an earlier one. The renderer SHALL draw nothing for a component type that has no view, and this SHALL NOT be an error.

#### Scenario: Two entities

- **WHEN** the part `store` has two entities that each have a `Clear color` component
- **THEN** the container holds two display objects, and the object of the second entity is after the object of the first entity

#### Scenario: A component type with no view

- **WHEN** an entity has a component whose type has no view
- **THEN** the renderer adds no display object for it and reports no error

#### Scenario: A joined state with no part store

- **WHEN** the joined state of the port has no part `store`
- **THEN** the container holds no display object of the renderer, and the renderer reports no error

### Requirement: The display objects follow the part store

After each event of the port, the renderer SHALL read the part `store`. When the part is a different object, the renderer SHALL make a display object for each new component, SHALL set each display object again from its props, and SHALL remove and destroy the display object of each component that is gone or that is not enabled now. When the part is the same object, the renderer SHALL change nothing. A rewind is an `applied` event, so the renderer SHALL need no other signal for it.

#### Scenario: An input that changes the color

- **WHEN** an input subsystem sends `store/set-field` that sets the color to `#b91c1c`
- **THEN** the display object of the component has the color `#b91c1c`, and it is the same object as before

#### Scenario: An input of a different model subsystem

- **WHEN** the hub applies an input after which the part `store` is the same object
- **THEN** the renderer does not set a display object again

#### Scenario: An entity is removed

- **WHEN** an input removes an entity that has a `Clear color` component
- **THEN** the container no longer holds its display object, and that object is destroyed

#### Scenario: A component is disabled and enabled again

- **WHEN** an input sets `enabled` of a `Clear color` component to `false`, and a later input sets it to `true`
- **THEN** after the first input its display object is removed and destroyed, and after the second input the container holds a new display object for it, in the order of the components

#### Scenario: The link of a remote port ends

- **WHEN** the renderer draws from a remote port and the link ends
- **THEN** the display objects stay as they were

### Requirement: The renderer gives the entity at a point

The renderer SHALL give the entity ID, the component ID, and the component type ID of the top display object that contains a point of the viewport. A point that no visible display object of the renderer contains SHALL give no value.

#### Scenario: A point on the clear-color view

- **WHEN** the clear-color view of the entity `e_5b0e2c4a-9d13-4f7e-8a26-3c1d4e5f6a7b` fills the viewport
- **THEN** the point (10, 10) gives that entity, its `Clear color` component, and the `Clear color` component type

#### Scenario: A point outside each display object

- **WHEN** no display object of the renderer contains the point
- **THEN** the renderer gives no value

## ADDED Requirements

### Requirement: The PixiJS renderer draws each enabled component

The renderer SHALL keep one display object for each component, also for two components of one type in one entity. It SHALL keep no display object for a component that has `enabled: false`, and none for a component of an entity that has `enabled: false`.

#### Scenario: Two components of one type

- **WHEN** an entity has two `Clear color` components with the colors `#1d4ed8` and `#b91c1c`
- **THEN** the container holds two display objects, the object of `#b91c1c` is after the object of `#1d4ed8`, and it is drawn over it

#### Scenario: A disabled entity or component

- **WHEN** an entity has `enabled: false`, or a component has `enabled: false`
- **THEN** the container holds no display object for each component of that entity, or for that component, and the renderer reports no error
