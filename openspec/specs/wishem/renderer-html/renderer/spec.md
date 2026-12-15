# wishem/renderer-html/renderer Specification

## Purpose

Defines the React renderer package: what it draws from the joined state that it reads through a port, how the picture follows the part `store`, how each drawn element gives its entity, and what the renderer leaves to the page that uses it.

## Requirements

### Requirement: The React renderer is a package

The React renderer SHALL be the private package `@thrashplay/wishem-renderer-react` in `nodejs/wishem/renderer-react`. Its root entry SHALL use no Node.js API, so that it runs in a web browser. The root entry SHALL NOT know the address of a hub, a link, a folder of views, or the workbench. The generator of the prop types SHALL be the separate entry `@thrashplay/wishem-renderer-react/view-types`.

#### Scenario: The workbench page uses the package

- **WHEN** the page of the workbench draws the base workbench
- **THEN** the page imports the renderer and the table of views from `@thrashplay/wishem-renderer-react`, and it shows the app bar with the title `Wishem`

#### Scenario: A module of the root entry imports a Node.js module

- **WHEN** a source file of the package, other than the generator and the tests, imports a `node:` module
- **THEN** the lint of the package fails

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

### Requirement: The renderer draws each component that has a view

The renderer SHALL draw at the top level one picture for each enabled component, of each entity in the part `store` that is not held, whose component type has a view in the table of views. The order SHALL be the order of the entities, and for one entity the order of its components. The renderer SHALL draw nothing for a component type that has no view, and this SHALL NOT be an error.

#### Scenario: Two entities

- **WHEN** the part `store` has two entities that each have an `AppBar` component
- **THEN** the renderer draws two app bars, in the order of the entities

#### Scenario: A joined state with no part store

- **WHEN** the joined state of the port has no part `store`
- **THEN** the renderer draws nothing and reports no error

#### Scenario: A held entity

- **WHEN** the entity `list` has a component with a view whose reference field names the entity `task`
- **THEN** the renderer draws `task` in the picture of `list` only, and not at the top level

#### Scenario: The order of the components

- **WHEN** an entity has a `Count` component first and a `Color` component second, and each type has a view
- **THEN** the picture of the `Count` component is before the picture of the `Color` component

### Requirement: The picture follows the part store

After each event of the port, the renderer SHALL read the part `store`, the part `tasks`, and the part `time`. It SHALL draw again when the part `store` or the part `tasks` is a different object, and at each frame while a smooth value moves (see "The renderer draws a smooth value between two ticks"). A rewind is an `applied` event, so the renderer SHALL need no other signal for it.

#### Scenario: An input that changes the store

- **WHEN** an input subsystem sends `store/set-field` that sets the title to `Hello`
- **THEN** the renderer draws the title `Hello`

#### Scenario: The link of a remote port ends

- **WHEN** the renderer draws from a remote port and the link ends
- **THEN** the renderer keeps the last picture

#### Scenario: A change of the status of a task

- **WHEN** the hub applies `tasks/progress` for the component of a view, and the part `store` is the same object
- **THEN** the renderer draws the view again, and `wishem.task.progress` is the new message

#### Scenario: An input of a different model subsystem

- **WHEN** the hub applies an input after which the part `store` and the part `tasks` are the same objects
- **THEN** no view is called again

#### Scenario: A tick that changes the time and no smooth value

- **WHEN** the hub applies `time/advance`, the part `store` is a different object, and no smooth value changes
- **THEN** the renderer draws again, and it asks for no frame

### Requirement: Each drawn element gives its entity

The renderer SHALL mark the picture of each component with the ID of its entity, the ID of the component, and the ID of its component type. The renderer SHALL add the mark. A view SHALL NOT need to add it. For each element in the picture of a component, a program SHALL be able to find the entity ID from the element.

#### Scenario: Find the entity of the app bar

- **WHEN** the page shows the app bar of the entity `e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2`
- **THEN** the heading of the app bar is in an element that is marked with that entity ID and with the ID of the `AppBar` component

#### Scenario: The mark does not change the layout

- **WHEN** the page draws the app bar with its mark
- **THEN** the app bar has the same size and position as the app bar of the style guide at the same width

### Requirement: The renderer sends an input only for a view

The renderer SHALL get an optional input port, which has the operation `submit`. It SHALL send an input through that port only when a view calls `wishem.setField`, `wishem.send`, or `wishem.submit`. It SHALL send no input when it draws. It SHALL send each input one time, and SHALL NOT send an input again after its outcome.

#### Scenario: The record after the renderer draws

- **WHEN** the renderer draws from a direct port of a hub, and no view sends an input
- **THEN** the record of the hub holds no input

#### Scenario: A view sets a field

- **WHEN** the view of the app bar calls `wishem.setField('title', 'Hello')`, and the renderer has an input port of the subsystem `page-input`
- **THEN** the record holds one `store/set-field` input with the source `page-input`, the ID of the component of the app bar, and the field of the title, and the renderer draws `Hello`

#### Scenario: A view sends a custom event

- **WHEN** the view of the app bar calls `wishem.send('reset-title')`, and the renderer has an input port of the subsystem `page-input`
- **THEN** the record holds one `update/send` input with the source `page-input`, the ID of the component of the app bar, and the name `reset-title`

#### Scenario: No input port

- **WHEN** the renderer has no input port, and a view calls `wishem.setField('title', 'Hello')`
- **THEN** the outcome is a rejection with the reason `not-permitted`, and the record holds no input

### Requirement: The renderer does not attach or close a port

The renderer SHALL attach no subsystem, and SHALL NOT close a port that it gets. The code that gives the ports attaches them and closes them. When the renderer is removed from the page, it SHALL remove each listener that it registered on the port.

#### Scenario: The renderer is removed

- **WHEN** the renderer is removed from the page
- **THEN** the port has no listener of the renderer and is still open, and a later event of the port causes no error

#### Scenario: A view sends an input after the renderer is removed

- **WHEN** a view keeps `wishem`, the renderer is removed, and the view calls `wishem.setField`
- **THEN** the input goes to the input port that the renderer had, and the outcome is the result of that port

### Requirement: A different input port

When the renderer gets a different input port, each later call of `wishem` SHALL use the new port. A call before the change SHALL keep the port of its time.

#### Scenario: A new link

- **WHEN** a view has an input that waits on the input port of a link, the link ends, and the renderer gets the input port of a new link
- **THEN** the outcome of the first input comes from the first port, and the next call of `wishem.setField` sends its input through the new port

### Requirement: A held entity is drawn in the place of its holder

An entity SHALL be held when a `reference` field or a `reference-list` field of a component of a different entity names it, and the component type of that component has a view. The renderer SHALL give the picture of a held entity to the view of its holder, and SHALL NOT draw the held entity at the top level. An entity that two holders name SHALL be drawn in the place of each holder.

#### Scenario: Two holders

- **WHEN** the entities `a` and `b` each have a component with a view whose reference field names `task`
- **THEN** the renderer draws `task` in the picture of `a` and in the picture of `b`, and each picture of `task` is in an element marked with the ID of `task`

#### Scenario: A reference field of a component type with no view

- **WHEN** the only reference that names `task` is in a component whose component type has no view
- **THEN** the renderer draws `task` at the top level

#### Scenario: The reference changes

- **WHEN** the renderer draws `task` in the picture of `list`, and an input sets the reference field of `list` to the entity `other`
- **THEN** the renderer draws `other` in the picture of `list`, and draws `task` at the top level

#### Scenario: The entities of a list are held

- **WHEN** a `reference-list` field of a component with a view of `deck` holds the IDs of `goat` and `owl`
- **THEN** the renderer draws `goat` and `owl` in the picture of `deck`, and does not draw them at the top level

#### Scenario: An entity leaves the list

- **WHEN** the renderer draws `goat` in the picture of `deck`, and the store applies `remove-reference` of `goat` from that list
- **THEN** the renderer draws `goat` at the top level, and not in the picture of `deck`

### Requirement: A cycle of references draws each entity one time on its path

When a held entity holds, through its own reference fields, an entity that is already on the path from the top level, the renderer SHALL draw nothing for that reference. The renderer SHALL give one warning in the browser console for each set of such cycles, by the rule of the other warnings of the views. An entity that holds itself SHALL count as a cycle.

#### Scenario: Two entities that hold each other

- **WHEN** the entity `root` holds `a`, `a` holds `b`, and `b` holds `a`
- **THEN** the renderer draws `root`, then `a` in `root`, then `b` in `a`, and nothing for the reference of `b`, and the browser console has one warning that names `b`, the field, and `a`

#### Scenario: A cycle with no entity at the top level

- **WHEN** the entities `a` and `b` hold each other, and no other entity holds them
- **THEN** the renderer draws neither of them, and the browser console has one warning

### Requirement: The renderer draws only enabled components

The renderer SHALL draw one picture for each component, also for two components of one type in one entity. It SHALL draw nothing for a component that has `enabled: false`, and nothing for each component of an entity that has `enabled: false`. A held entity with `enabled: false` SHALL be drawn nowhere.

#### Scenario: Two components of one type

- **WHEN** an entity has two `Color` components with the colors `#1d4ed8` and `#b91c1c`
- **THEN** the renderer draws two pictures of the `Color` view, the one of `#1d4ed8` first, each marked with the ID of its own component

#### Scenario: A disabled component

- **WHEN** an input sets `enabled` of the second `Color` component to `false`
- **THEN** the renderer draws only the picture of the first `Color` component, and when an input sets `enabled` to `true` again, the renderer draws the two pictures in their order

#### Scenario: A disabled entity

- **WHEN** an entity has `enabled: false`
- **THEN** the renderer draws no picture of its components, and reports no error

#### Scenario: A disabled entity that a different entity holds

- **WHEN** a reference field of the entity `list` names the entity `task`, and `task` has `enabled: false`
- **THEN** the renderer draws `task` nowhere: not in the picture of `list`, and not at the top level

### Requirement: The React renderer draws no asset

The renderer SHALL draw no picture for a component of an asset, also when the component type has a view. The assets SHALL NOT change the order of the pictures of the entities.

#### Scenario: An asset with a component that has a view

- **WHEN** the part `store` has one entity with a `Color` component and one asset with a `Color` component, and `Color` has a view
- **THEN** the renderer draws one picture of the `Color` view, marked with the ID of the component of the entity

#### Scenario: A new asset

- **WHEN** an input adds an asset to the part `store`
- **THEN** the pictures of the entities do not change, and the renderer reports no error

### Requirement: A React view gets the value of a bytes field or of an asset field

The renderer SHALL give a view the value of a `bytes` field, the content hash, and the value of an `asset` field, the ID of the asset, as a string prop. A field with no value SHALL give the prop with no value. An `asset` field SHALL NOT make the asset a held entity.

#### Scenario: An asset field

- **WHEN** a component with a view has an `asset` field whose value is `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`, and the prop map maps `image` to that field
- **THEN** the view gets the prop `image` with the value `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`

#### Scenario: A bytes field

- **WHEN** a component with a view has a `bytes` field whose value is `sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`, and the prop map maps `bytes` to that field
- **THEN** the view gets the prop `bytes` with that hash

### Requirement: The renderer draws a smooth value between two ticks

When the new state is the next tick and a smooth field changes to a different number, the renderer SHALL queue a blend from the end value of the running blend (or the last value) to the new value, of the length of the new `now` minus the last `now`. The blend SHALL start at the arrival, or at the end of the running blend when that is later. A chain SHALL hold at most 3 blends, and a new blend beyond that SHALL drop the oldest. The view SHALL get the new value at the end.

#### Scenario: The end of a tick

- **WHEN** the frame source gives a frame 50 ms or more after the arrival of the same tick
- **THEN** the view gets `x` `3`, and the renderer asks for no next frame

#### Scenario: A field that jumps

- **WHEN** a field `label` of the type `number` has no key `smooth`, and the next tick changes it from `0` to `3`
- **THEN** the view gets `3` in the commit of the tick, with no frame

### Requirement: A blend moves the value in the time of its length

At the frame time `t`, the value SHALL be `from + (to - from) × min(1, max(0, (t - start) / length))`, where `start` is the time of the frame source at the arrival, or the end of the blend before it. The renderer SHALL send no input for a blend, and the joined state SHALL NOT change.

#### Scenario: Half of a tick

- **WHEN** the smooth field `x` holds `0`, the hub applies one `time/advance` of 50 ms after which `x` holds `3`, and the frame source gives a frame 25 ms after the arrival
- **THEN** the view gets `x` `1.5` at that frame, and the part `store` of the hub still holds `3`

#### Scenario: A tick that arrives during a blend

- **WHEN** the next tick, with `x` `6`, arrives 30 ms after the start of a blend from `0` to `3` of 50 ms
- **THEN** the new blend starts 50 ms after the start of the first one, at `3`, and the view gets `3.3` 25 ms after the arrival

#### Scenario: Two ticks that arrive together

- **WHEN** two next ticks arrive less than 1 ms apart
- **THEN** the view draws the two blends one after the other, each at the speed of one tick

#### Scenario: Two values of the model in a sequence

- **WHEN** the renderer draws 10 ticks of the field `x`, each with a frame at 25 ms after its arrival
- **THEN** after the last frame the part `store` of the hub holds the same object as with no renderer, and the record holds no input from the renderer

### Requirement: A smooth value jumps when the new state is not the next tick

When the new state is not the next tick, the renderer SHALL draw each changed smooth value at once, with no blend. These cases SHALL each give a jump: a rewind or a step back, a state whose `ticks` is the last `ticks` plus 2 or more, a write that is not a tick, a new port, a joined state with no part `time`, a component that the last state does not have, and a field that had no number value.

#### Scenario: A step back

- **WHEN** a blend of `x` from `3` to `6` runs, and the hub applies `hub/rewind` to the position after the first tick, where `x` holds `3` and `ticks` holds `1`
- **THEN** the view gets `x` `3` in the commit of the rewind, and the renderer asks for no frame

#### Scenario: A write while the time is paused

- **WHEN** the time is paused at `x` `6`, and an input `store/set-field` sets `x` to `40`
- **THEN** the view gets `x` `40` in the commit of the input, with no blend

#### Scenario: A stop and a start

- **WHEN** the renderer drew `x` `90` at the tick 30, and gets a new port of a new start whose part `time` holds `ticks` `0` and `x` `0`
- **THEN** the view gets `x` `0` at once, and the renderer starts no blend until the next tick of the new port

#### Scenario: No part time

- **WHEN** the joined state has no part `time`, and an input changes the smooth field `x` from `0` to `3`
- **THEN** the view gets `x` `3` at once

### Requirement: The next tick keeps the blend of a value that does not change

A tick is the next tick when the part `time` of the last state and of the new state each hold the numbers `now` and `ticks`, the new `ticks` is the last `ticks` plus 1, and the new `now` is greater than the last `now`. A smooth value that does not change in the new state SHALL keep its blend.

#### Scenario: A write of a different component during a blend

- **WHEN** a blend of `x` of the ball runs, and an input `store/set-field` changes a field of a different component
- **THEN** the blend of `x` goes on, and the view of the ball gets the blended value at the next frame

### Requirement: The renderer asks for a frame only while a value moves

The renderer SHALL ask the frame source for a frame only while one blend or more has not ended. It SHALL cancel its frame request when it gets a new port, when its views change, and when it unmounts. At each frame, the renderer SHALL call again only the views of the components that have a blend.

#### Scenario: No motion

- **WHEN** the renderer draws a model with no smooth field, and the hub applies 10 ticks
- **THEN** the renderer asks the frame source for no frame

#### Scenario: An unmount during a blend

- **WHEN** a blend runs, and the page unmounts the renderer
- **THEN** the renderer cancels its frame request, and the frame source calls no callback of the renderer after the unmount

#### Scenario: A frame calls only the moving view

- **WHEN** a blend of the ball runs, and the model also holds a room with a view
- **THEN** at each frame the view of the ball is called again, and the view of the room is not

### Requirement: A page can give the frame source

The prop `frames` of `Renderer` SHALL be optional. A frame source SHALL give the time in milliseconds (`now`), and a request and a cancel of a callback before the next frame. With no prop `frames`, the renderer SHALL use `requestAnimationFrame`, `cancelAnimationFrame`, and `performance.now()` of the browser. The renderer SHALL commit the values of a frame in the task of the frame callback, before the browser paints the frame.

#### Scenario: A fake frame source

- **WHEN** a test gives a frame source whose time it sets
- **THEN** the renderer reads the time only from that source, and each blended value follows from the times that the test sets

#### Scenario: The default

- **WHEN** the page gives no prop `frames`
- **THEN** the renderer asks `requestAnimationFrame` of the browser for each frame of a blend

### Requirement: A view with the same props is not called again

When the renderer draws again, it SHALL NOT call again a view whose view, component, definition, prop map, input port, assets, function `bytesUrl`, part `tasks`, and the value of each prop are the same objects or the same values as at its last call. The prop of a `reference` field and of a `reference-list` field is a new picture at each draw, so the view of a holder SHALL be called again.

#### Scenario: A tick that moves one entity

- **WHEN** a tick changes only the field `x` of the ball, and the model also holds a room with 800 tiles in one field
- **THEN** the view of the ball is called again, and the view of the room is not

#### Scenario: A new value of a field of the room

- **WHEN** an input sets a field of the room
- **THEN** the view of the room is called again

### Requirement: A new draw calls only the changed views

A rewind is an `applied` event, so the renderer SHALL need no other signal for it. When it draws again, the renderer SHALL call again only the views whose props or tools changed (see "A view with the same props is not called again").

#### Scenario: A rewind

- **WHEN** the hub applies `hub/rewind`
- **THEN** the renderer draws again from the `applied` event, and calls again only the views whose props or tools changed

### Requirement: The renderer places an entity that has a position

A `Position` component is a component whose type has the ID `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159`. The label of the type does not matter. When a top-level entity has an enabled `Position` component and the model has the definition of the type, the renderer SHALL draw the views of the entity in one box at `x`, `y` px from the top left corner of the containing block. A value that is not a finite number SHALL count as 0. The view SHALL NOT need a `position` style.

#### Scenario: A coin at 200, 120

- **WHEN** an entity has an enabled `Position` component with `x` 200 and `y` 120, and a `Coin` component with a view that has no `position` style
- **THEN** the view of the coin is at 200, 120 from the top left corner of the containing block

#### Scenario: A script moves the entity

- **WHEN** the value of `x` changes from 200 to 210 in the part `store`
- **THEN** the view of the entity is at 210, 120 at the next draw

#### Scenario: A value that is not a number

- **WHEN** a `Position` component has no value for `y`
- **THEN** the view of the entity is at `x`, 0

#### Scenario: A disabled position

- **WHEN** the `Position` component of an entity is disabled
- **THEN** the views of the entity draw in the flow

### Requirement: The order of the entities is the paint order of the placed entities

The renderer SHALL draw the placed entities in the order of the entities of the model. Where two placed entities overlap, the later entity SHALL be on top.

#### Scenario: Two placed entities that overlap

- **WHEN** two entities with a `Position` overlap, and the second entity of the list has the larger index
- **THEN** the view of the second entity is on top

### Requirement: An entity with no position draws in the flow

The views of an entity with no enabled `Position` component SHALL draw in the normal flow, as before. A model with no definition of the `Position` type SHALL draw as before.

#### Scenario: An entity with no position

- **WHEN** an entity has a `Coin` component and no `Position` component
- **THEN** the view of the coin draws in the flow, with no box of a position around it

#### Scenario: An older project

- **WHEN** the model has no definition with the ID `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159`
- **THEN** the picture is the same as before this change

### Requirement: A held entity ignores its position

An entity that a holder holds through a `reference` field or a `reference-list` field SHALL draw in the picture of its holder, with no box of a position, also when it has an enabled `Position` component.

#### Scenario: A held coin with a position

- **WHEN** a board holds a coin through a `reference` field, and the coin has a `Position` with `x` 200
- **THEN** the view of the coin draws in the picture of the board, in the flow of the board

### Requirement: The renderer can draw a list of top-level entities

A page SHALL be able to give the renderer a list of entity IDs. With a list, the renderer SHALL draw at the top level only the entities of the list that it would draw with no list, in the order of the entities of the part `store`. A held entity SHALL still draw in the picture of its holder. With no list, the renderer SHALL draw each top-level entity (see "The renderer draws each component that has a view").

#### Scenario: A list of one entity

- **WHEN** the part `store` has the entities `a` and `b`, each with a component that has a view, and the page gives the list `b`
- **THEN** the renderer draws only the picture of `b`

#### Scenario: A held entity in the list

- **WHEN** the entity `list` holds the entity `task` through a reference field of its view, and the page gives the list `list`
- **THEN** the renderer draws `task` in the picture of `list`

#### Scenario: A held entity alone

- **WHEN** the page gives the list `task`, and `task` is held by `list`
- **THEN** the renderer draws nothing

### Requirement: The list of the drawn entities

The React renderer package SHALL give a function that takes the table of views and the part `store`, and gives the IDs of the top-level entities that the renderer draws with no list: each entity that is not held and that has at least one enabled component with a view, in the order of the entities.

#### Scenario: A disabled entity and a held entity

- **WHEN** the part `store` has the entities `a` (a view), `b` (disabled, a view), `list` (a view that holds `task`), `task` (a view), and `c` (no view)
- **THEN** the function gives `a` and `list`
