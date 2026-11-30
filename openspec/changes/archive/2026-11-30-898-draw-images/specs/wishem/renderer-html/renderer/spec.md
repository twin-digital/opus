# Spec Delta

## MODIFIED Requirements

### Requirement: The renderer reads the joined state through a port

The renderer SHALL get a port and SHALL read the joined state only through its `read` and `subscribe` operations. The port MAY have `bytesUrl`, and the renderer SHALL use it only for the function `bytesUrl` of the prop `wishem`. A direct port of a hub in the same process and a remote port of a link SHALL give the same picture for the same joined state.

#### Scenario: A direct port

- **WHEN** a hub with the store holds one entity with an `AppBar` component whose title is `Wishem`, and the renderer gets a port of that hub
- **THEN** the renderer draws one app bar with the title `Wishem`

#### Scenario: A remote port

- **WHEN** the same hub serves a link, and the renderer gets the remote port of an output subsystem of that link
- **THEN** the renderer draws one app bar with the title `Wishem`

#### Scenario: A different port

- **WHEN** the renderer draws from one port, and then it gets a different port whose part `store` has the title `Hello`
- **THEN** the renderer draws the title `Hello`, it no longer listens to the first port, and the next event of the first port does not change the picture

#### Scenario: A port with no bytesUrl

- **WHEN** the renderer draws a view that calls `wishem.bytesUrl`, and the port has only `read` and `subscribe`
- **THEN** the renderer draws the view, and the function gives no value
