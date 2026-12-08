## MODIFIED Requirements

### Requirement: The renderer only reads

The renderer SHALL send an input only when a view calls `stopTask()` of its tools, and only through the input port that it gets. It SHALL attach no subsystem, and SHALL NOT close a port. The code that gives the ports attaches them and closes them.

#### Scenario: The record after the renderer draws

- **WHEN** the renderer draws from a direct port of a hub, and the hub applies inputs from a different subsystem
- **THEN** the record of the hub holds no input that the renderer sent

#### Scenario: A stop of a view

- **WHEN** the renderer has an input port, and a view calls `tools.stopTask()` in a pointer handler after its `update`
- **THEN** the record holds one `tasks/stop` with the component of the view, from that input port

### Requirement: The display objects follow the part store

After each event of the port, the renderer SHALL read the part `store`. When the part is a different object, the renderer SHALL make a display object for each new component, SHALL set each display object again from its props, and SHALL remove and destroy the display object of each component that is gone or that is not enabled now. When the part is the same object, the renderer SHALL change nothing, except at the end of a load of a texture and when the part `tasks` is a different object.

#### Scenario: An input that changes the color

- **WHEN** an input subsystem sends `store/set-field` that sets the color to `#b91c1c`
- **THEN** the display object of the component has the color `#b91c1c`, and it is the same object as before

#### Scenario: An input of a different model subsystem

- **WHEN** the hub applies an input after which the part `store` and the part `tasks` are the same objects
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

#### Scenario: A rewind of the hub

- **WHEN** the hub goes back to an earlier event, which is an `applied` event of the port
- **THEN** the renderer draws the part `store` of that event, and it needs no other signal for the rewind

#### Scenario: A texture is loaded

- **WHEN** the part `store` is the same object, and the load of a texture ends
- **THEN** the renderer sets each display object again as the requirement "The end of a load sets the display objects again" gives, and it makes and removes no display object

## ADDED Requirements

### Requirement: A PixiJS view gets the tools of a task

The fourth argument of `update` SHALL also have `task`, `stopTask()`, and `taskOf(component)`, with the values and the outcomes that the requirements "A view reads the status of its own task", "stopTask sends tasks/stop for the component of the view", and "A view reads the status of a different component" of `wishem/renderer-html/views` give. `stopTask` and `taskOf` SHALL stay valid after the `update`. With no input port in `RendererOptions`, `stopTask()` SHALL give `not-permitted`.

#### Scenario: A working task

- **WHEN** the entry of the component of a view is `working`
- **THEN** `tools.task.status` in `update` is `working`

#### Scenario: No input port

- **WHEN** the page gives the renderer no input port, and a view calls `tools.stopTask()`
- **THEN** the outcome is `{ ok: false, reason: 'not-permitted', problems: [] }`

### Requirement: The display objects follow the part tasks

When the part `tasks` is a different object after an event of the port, the renderer SHALL call `update` of each drawn view again, also when the part `store` is the same object. It SHALL make and remove no display object for it.

#### Scenario: A progress message

- **WHEN** the hub applies `tasks/progress` for a component of a view, and the part `store` is the same object
- **THEN** the renderer calls `update` of that view again with `tools.task.progress` set to the message, and the display object is the same object
