## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: The renderer draws a smooth value between two ticks

When the new state is the next tick, and a smooth field of a component (the same component ID and type in the two states) changes from one number to a different number, the renderer SHALL queue a blend: from the end value of the running blend (or the last value, with no running blend), to the new value, in a length of the new `now` minus the last `now`, in milliseconds of the frame source. The blend SHALL start at the arrival of the event, or at the end of the running blend when that is later. A chain of blends SHALL hold at most 3 blends, and a new blend beyond that SHALL drop the oldest one. The view SHALL get the new value of the model when the blend ends.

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

When the new state is not the next tick, the renderer SHALL draw each changed smooth value at once, with no blend. These cases SHALL each give a jump: a rewind and a step back (`ticks` is smaller), a state whose `ticks` is the last `ticks` plus 2 or more, a write that is not a tick (`ticks` is the same), a new port, a joined state with no part `time`, a component that the last state does not have, and a field that had no number value.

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
