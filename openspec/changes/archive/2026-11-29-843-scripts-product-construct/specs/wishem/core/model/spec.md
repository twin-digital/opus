## REMOVED Requirements

### Requirement: An asset is not live

**Reason**: A script replaces the native behavior, so the scenario of a native behavior becomes the scenario of a handler.
**Migration**: See "An asset gets no event and takes no place in a construct".

## ADDED Requirements

### Requirement: An asset gets no event and takes no place in a construct

An asset SHALL get no event, SHALL have no place in the model order, and no renderer SHALL draw it. The model order SHALL be the order of the entities only. A component of an asset SHALL take part in a construct only through a field that names its asset.

#### Scenario: A handler for the type of a component of an asset

- **WHEN** a script has a handler for the component type `Counter`, and only an asset has a `Counter` component
- **THEN** the hub applies a tick, no handler gets an event, and the part of the store is the same object as before

#### Scenario: A view for the type of a component of an asset

- **WHEN** a renderer has a view for the component type `Image`, and only an asset has an `Image` component
- **THEN** the renderer draws nothing for that component
