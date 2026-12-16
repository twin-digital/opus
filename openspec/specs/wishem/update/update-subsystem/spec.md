# wishem/update/update-subsystem Specification

## Purpose

Defines the update subsystem of Wishem: the one model subsystem that runs the scripts of a construct, the events that it sends to their handlers, the order in which the handlers run, the faults and the reloads of the scripts, and the part `update` that holds their state, so that each rule of a tick has one owner (rule R22).

## Requirements

### Requirement: The update subsystem wraps the store one time

The package `@thrashplay/wishem-update` SHALL make two model subsystems from one store and one list of checked scripts: the update subsystem with the ID `update`, and the wrapped store with the ID and the first part of the store. The wrapped store SHALL apply each input type of the store as the store does, and then the writes of the handlers of that input whose store is the store of the wrapped store. A construct SHALL have one update subsystem.

#### Scenario: An input of the store

- **WHEN** a hub has the time subsystem and the two subsystems of the update of a store, and an input subsystem sends `store/set-field` with a correct value
- **THEN** the part `store` holds the value, as with the store alone

#### Scenario: An input that the store refuses

- **WHEN** an input subsystem sends `store/set-field` for a component that does not exist
- **THEN** the hub refuses the input with the reason `invalid`, as with the store alone

#### Scenario: A store with a different ID

- **WHEN** the update wraps a store with the ID `product`
- **THEN** the wrapped store has the ID `product`, the update subsystem has the ID `update`, and the input types of each of the two are the input types of that store, `time/advance`, `time/set-running`, `update/start`, `update/reload`, `update/reload-failed`, `update/send`, and `update/resume`

#### Scenario: A write into a different store

- **WHEN** a handler of the store `store` writes through a reference into a component of the store `product`
- **THEN** the wrapped store `store` does not apply that write, and the part `store` does not change for it

### Requirement: A tick that changes nothing keeps the part

When no handler changes a field value in a tick, the wrapped store SHALL return the same part object, and the update subsystem SHALL return the same part object when its state does not change.

#### Scenario: No behavior

- **WHEN** the list of scripts is empty, and the hub applies one tick
- **THEN** the parts `store` and `update` are the same objects as before, and the part `time` has one more tick

#### Scenario: A behavior that returns the same values

- **WHEN** a handler of `time/advance` returns its props with no change, and the hub applies one tick
- **THEN** the part of the store is the same object as before

### Requirement: The behaviors follow the record

The state after the handlers SHALL depend only on the first state and the inputs of the record. A replay and a rewind SHALL give the same state as the first run, with the same values of `random()`, and SHALL send `start` again at the position of `update/start` in the record.

#### Scenario: A replay

- **WHEN** a hub with the time subsystem and the two subsystems of the update applies `update/start` and five ticks, and a new hub with the same subsystems replays its record
- **THEN** the parts `store` and `update` of the new hub are equal to the parts of the first hub

#### Scenario: A rewind

- **WHEN** a hub applies five ticks with a script that adds 1 to `count` from `0`, and then `hub/rewind` returns to the state after the second tick
- **THEN** the count is `2`

#### Scenario: Random values in a replay

- **WHEN** a script sets `color` to one of four colors with `random()` at each tick, a hub applies five ticks and notes the color after each tick, and a new hub replays the record
- **THEN** the new hub has the color of the fifth tick, and the five noted colors are not all equal

#### Scenario: Random values after a rewind

- **WHEN** the hub of the scenario above rewinds to the state after the second tick
- **THEN** the color is the noted color of the second tick, and that color differs from the color of the fifth tick

#### Scenario: The start in a replay

- **WHEN** the start handler of a script sets `count` to `100`, a hub applies `update/start` and three ticks of a handler that adds 1, and a new hub replays its record
- **THEN** the new hub has the count `103`

#### Scenario: A rewind to the position before the start

- **WHEN** the hub of the scenario above rewinds to the sequence number before `update/start`
- **THEN** the count is the count of the model, and `begun` of the part `update` is `false`

### Requirement: The update package uses no Node.js API

The package `@thrashplay/wishem-update` SHALL use no Node.js API and SHALL compile with no Node.js types. The package SHALL be private.

#### Scenario: A source file imports a Node.js module

- **WHEN** a source file of the package imports `node:path`
- **THEN** the build of the package fails

### Requirement: The two subsystems of the update declare the same input types

The update subsystem and the wrapped store of its own store SHALL declare the same input types: each input type of the store, `time/advance`, `time/set-running`, `update/start`, `update/reload`, `update/reload-failed`, `update/send`, `update/resume`, and `tasks/result`. The wrapped store of a target SHALL declare the input types of its store and of its option `inputs`. For each input, the update subsystem SHALL set `writes` to the writes of the handlers of that input, or to an empty list.

#### Scenario: The writes of a tick are applied one time

- **WHEN** the handler of `time/advance` of `Count` adds 1 to `count` from `0` in a tick, and then an input `store/set-field` changes a field of a different component
- **THEN** the count is `1`, `writes` of the part `update` is empty, and the store did not apply the write of the tick a second time

#### Scenario: The input types of a reload

- **WHEN** the update wraps a store
- **THEN** the input types of the update subsystem and of the wrapped store each hold `update/reload` and `update/reload-failed`

#### Scenario: The input types of a custom event and of a resume

- **WHEN** the update wraps a store
- **THEN** the input types of the update subsystem and of the wrapped store each hold `update/send` and `update/resume`

#### Scenario: The input types of the wrapped store of a target

- **WHEN** the update subsystem has `targets: [product]`, and a hub gets `createWritesStore(product, { owner: 'store', inputs: update.inputs })`
- **THEN** the input types of that wrapped store hold each input type of the store `product` and each input type of the update subsystem, each one time (no repeat)

#### Scenario: The input type of a task result

- **WHEN** the update wraps a store
- **THEN** the input types of the update subsystem and of the wrapped store each hold `tasks/result`

### Requirement: The handlers run in the model order

For each event of one input, the update subsystem SHALL run the handlers for each entity in the order of the entities of the store, and for one entity for each component in the order of its components. A handler SHALL run one time for each component of the type of its script, also for two components of one type on one entity. Each handler SHALL get the props after the writes of the handlers before it in the same input.

#### Scenario: The order of the components

- **WHEN** the first entity has the `Counter` components `a` and then `b`, the second entity has the `Counter` component `c`, and the hub applies one tick
- **THEN** the handler of `time/advance` of the `Counter` script runs for `a`, then for `b`, and then for `c`

#### Scenario: Two scripts on one entity

- **WHEN** an entity has a `Color` component and then a `Counter` component, each type has a script with a handler of `time/advance`, and the hub applies one tick
- **THEN** the handler of `Color` runs before the handler of `Counter`

#### Scenario: Two components of one type in one entity

- **WHEN** the handler of `Counter` adds 1 to `count`, one entity has two `Counter` components with the counts `0` and `10`, and the hub applies one tick
- **THEN** the counts are `1` and `11`

#### Scenario: A lookup sees an earlier write

- **WHEN** the handler of the first entity writes `count` `5`, and the handler of the second entity reads that component with `component(id)` in the same tick
- **THEN** the second handler gets the count `5`

### Requirement: A disabled entity or component gets no event

The update subsystem SHALL run no handler for a component that has `enabled: false`, or for a component of an entity that has `enabled: false`, except the handler of `disable`.

#### Scenario: A disabled component

- **WHEN** the handler of `Counter` adds 1 to `count`, an entity has two `Counter` components with the counts `0` and `10`, the second has `enabled: false`, and the hub applies one tick
- **THEN** the counts are `1` and `10`

#### Scenario: A disabled entity

- **WHEN** the entity of a `Counter` component with the count `5` has `enabled: false`, and the hub applies one tick
- **THEN** the count stays `5`, and the part of the store is the same object as before

#### Scenario: An entity that is enabled again

- **WHEN** the entity of a `Counter` component with the count `5` has `enabled: false` for two ticks, then an input sets `enabled` to `true`, and the hub applies one tick
- **THEN** the count is `6`

### Requirement: The event time/advance comes at each tick

At each tick, the update subsystem SHALL send `time/advance` to each component that is enabled, whose entity is enabled, and that got `start`. The event SHALL hold `ms`, the length of the tick from the payload of `time/advance`, and `ticks` and `now` of the part `time` after the tick. When the joined state has no part `time`, the update subsystem SHALL refuse the tick.

#### Scenario: The tick

- **WHEN** a handler writes `ticks`, `now`, and `ms` of its event into three number fields, and the hub applies two ticks of 50 milliseconds
- **THEN** the fields hold `2`, `100`, and `50`

#### Scenario: No part time

- **WHEN** a hub has the update and no time subsystem, and an input subsystem sends `time/advance`
- **THEN** the result is `invalid`, and a problem names the part `time`

### Requirement: The event start comes one time for each component

The update subsystem SHALL send `start` to a component the first time that the component and its entity are enabled after `update/start`. `update/start` SHALL send `start` to each such component of the model. A component that a later input adds, or enables for the first time, SHALL get `start` in that input. A component that leaves the model and comes back SHALL get `start` again. Before `update/start`, no handler SHALL run.

#### Scenario: The start of the construct

- **WHEN** the model has two enabled `Counter` components, and the hub applies `update/start`
- **THEN** the handler of `start` runs for each of them, in the model order

#### Scenario: A component that is added

- **WHEN** the scripts started, and an input `store/add-entity` adds an entity with an enabled `Counter` component
- **THEN** the handler of `start` runs for that component in that input, and for no other component

#### Scenario: A component that gets a different type

- **WHEN** the scripts started, and an input `store/replace-model` keeps the ID of a live component and changes its component type to one with a script
- **THEN** the handler of `start` of the script of the new type runs for that component in that input, and no handler of the old type runs

#### Scenario: A component that is disabled at the start

- **WHEN** a `Counter` component has `enabled: false` at `update/start`, and a later input sets its `enabled` to `true`
- **THEN** the handler of `start` runs for it in that input, and the handler of `enable` does not run

#### Scenario: Before the start

- **WHEN** the hub applies a tick before `update/start`
- **THEN** no handler runs, and the part `time` has one more tick

### Requirement: The events enable and disable follow the flag enabled

When an input makes a component that got `start` enabled again, the update subsystem SHALL send `enable` to it in that input. When an input disables a component that is enabled, or the entity of such a component, the update subsystem SHALL send `disable` to it in that input. A component that leaves the model SHALL get no event.

#### Scenario: A disabled component

- **WHEN** a started `Color` component is enabled, and an input `store/set-component-enabled` sets its `enabled` to `false`
- **THEN** the handler of `disable` runs for it, and a write of that handler changes the store

#### Scenario: A disabled entity

- **WHEN** an entity has two enabled `Color` components, and an input `store/set-entity-enabled` sets its `enabled` to `false`
- **THEN** the handler of `disable` runs for each of the two, in their order

#### Scenario: Enabled again

- **WHEN** a started component is disabled, and an input sets its `enabled` to `true`
- **THEN** the handler of `enable` runs for it, and the handler of `start` does not run

#### Scenario: A component that was already disabled

- **WHEN** a component has `enabled: false`, and an input sets the `enabled` of its entity to `false`
- **THEN** no handler runs for that component

### Requirement: The event changed comes for a change of a field by an input

When an input other than `time/advance` changes a field of a started, enabled component, and the prop map of its script names that field, the update subsystem SHALL send `changed` to that component, with the names of the changed props in the order of the map. A write of a handler SHALL NOT send `changed`. A write through a reference SHALL NOT send `changed` to its target, except a write through a reference in a task result (see `wishem/update/tasks`).

#### Scenario: A change of the panel

- **WHEN** an input `store/set-field` changes the color of a started `Color` component from `#1d4ed8` to `#000000`
- **THEN** the handler of `changed` runs for that component with the event `{ type: 'changed', props: ['color'] }`

#### Scenario: The same value

- **WHEN** an input `store/set-field` sets the color to the color that it has
- **THEN** the handler of `changed` does not run

#### Scenario: A write of a handler

- **WHEN** the handler of `time/advance` of `Color` writes a new color
- **THEN** the handler of `changed` does not run in that tick

#### Scenario: A write through a reference

- **WHEN** the handler of `changed` of `Generator` writes `image` through `target`, and the target has a script with a handler of `changed` that maps `image`
- **THEN** the handler of `changed` of the target does not run for that input

#### Scenario: A write through a reference in a task result

- **WHEN** the task result of `Generator` writes `image` through `target`, and the target has a script with a handler of `changed` that maps `image`
- **THEN** the handler of `changed` of the target runs in the input of the task result, with the event `{ type: 'changed', props: ['image'] }`

### Requirement: The part update holds the state of the scripts

The part `update` SHALL hold `begun` (`true` after `update/start`), `started` (the component IDs with `start`, in model order), `fault` and `missed` (the fault and its held state or `null`), `waiting`, and `writes`, `marks`, and `taskResult` (the store inputs, task marks, and task outcome or `null` of the last input). `started` SHALL hold each live component with `start`, also with no script. The update subsystem SHALL come after `time` and before the wrapped store.

#### Scenario: The first part

- **WHEN** a hub has the update and has applied no input
- **THEN** the part `update` is `{ "begun": false, "started": [], "fault": null, "missed": null, "waiting": [], "writes": [], "marks": [], "taskResult": null, "version": 1, "digest": "", "reloadError": null }`

#### Scenario: After the start

- **WHEN** the model has the enabled components `a` and `b` and the disabled component `c`, the type of `b` has no script, and the hub applies `update/start`
- **THEN** the part `update` has `begun` `true` and `started` `["a", "b"]`

#### Scenario: A removed entity

- **WHEN** the component `a` got `start`, and an input removes its entity
- **THEN** `started` does not hold `a`

### Requirement: Each write names its script

Each item of `writes` SHALL hold `script`, the name of the script of the handler that made the write.

#### Scenario: The script of a write

- **WHEN** the handler of `time/advance` of the script `Color` writes a new color in a tick
- **THEN** the item of `writes` has the type `set-field`, the payload of the write, and `script` `Color`

### Requirement: A fault of a handler is recorded and the input keeps no write of a handler

When a handler throws, or returns a value that the store refuses or that is not correct, the update subsystem SHALL set `fault` of the part `update` to the name of the script, the event, the entity, the component, the message (`errorText` of the error), and the sequence number of the input. The input SHALL be accepted with no write of any handler of that input. The mode `refuse` changes this for a write through a reference. `begun` and `started` SHALL keep their values from before the input.

#### Scenario: A handler throws at a tick

- **WHEN** the handler of `time/advance` of the script `Color` throws `Error('boom')`, and an input subsystem sends one tick
- **THEN** the result is `ok`, the part `time` has one more tick, the part `store` does not change, and `fault` names `Color`, `time/advance`, the entity, the component, and the message `boom`

#### Scenario: A handler whose promise rejects

- **WHEN** the `async` handler of `time/advance` of the script `Count` throws `Error('async boom')` in a product construct process, and an input subsystem sends one tick
- **THEN** `fault` names `Count`, `time/advance`, the entity, the component, and the message `The handler gives a promise.`, and the process continues with its live state

#### Scenario: A thrown error with a code

- **WHEN** the handler of `start` of a script throws an error with the code `E_TEST` and the message `boom`
- **THEN** `fault` has the message `E_TEST: boom`

#### Scenario: A value of the wrong type

- **WHEN** a handler writes the text `"x"` into a field of the type `number`
- **THEN** `fault` has a message that names the field and the type `number`, and the part `store` does not change

#### Scenario: A change of the panel whose handler throws

- **WHEN** the handler of `changed` of `Color` throws, and an input `store/set-field` changes the color
- **THEN** the store holds the new color, and `fault` names the event `changed`

#### Scenario: A write through a reference with the mode refuse

- **WHEN** the mode is `refuse`, the target of `target` is gone, and an input `store/set-field` makes the handler of `changed` of `Generator` write through `target`
- **THEN** the hub refuses the input, and `fault` of the part `update` does not change

### Requirement: A fault keeps the state of the held events

At a fault, `missed` SHALL hold `live`, the IDs of the started components that were live before the input, in the model order, and `changed`, the names of the mapped props that the input of the store changed for each component of `live`. For a fault in the input of a clear, `live` and `changed` SHALL be those of the `missed` before that input.

#### Scenario: A fault of a change of the panel

- **WHEN** the components `a` and `b` got `start` and are live, and the handler of `changed` of `b` throws in an input `store/set-field` that changes the color of `b`
- **THEN** `live` of `missed` is `["a", "b"]`, and `changed` of `missed` holds `color` for `b`

#### Scenario: A fault at the clear

- **WHEN** `missed` holds the component `b` with `color` in `changed`, and a handler fails in the input that clears the fault
- **THEN** the new `missed` still holds `b` with `color` in `changed`

### Requirement: A held fault stops the handlers until the time runs again

While the part `update` holds a fault, the update subsystem SHALL run no handler, the wrapped store SHALL apply each input of the store, and the update subsystem SHALL refuse each input that is not an input of the store, `time/set-running`, `update/reload`, `update/reload-failed`, or `update/resume`. Each input of the store SHALL add the names of its changed mapped props to `changed` of `missed`. `update/resume` and `time/set-running` with `running` `true` SHALL clear `fault` and `missed`.

#### Scenario: A tick while a fault is held

- **WHEN** the part `update` holds a fault of `Color`, and an input subsystem sends one tick
- **THEN** the result is `invalid`, a problem says `A fault of the script Color holds the construct.`, and the part `time` does not change

#### Scenario: update/start while a fault is held

- **WHEN** the part `update` holds a fault, and an input subsystem sends `update/start`
- **THEN** the result is `invalid`, a problem says `A fault of the script <name> holds the construct.`, and `onFault` of a scripts port gets a fault with the event `update/start`

#### Scenario: A change of the panel while a fault is held

- **WHEN** the part `update` holds a fault, and an input `store/set-field` changes a color
- **THEN** the store holds the new color, no handler runs, and `changed` of `missed` holds `color` for that component

#### Scenario: A failed reload while a fault is held

- **WHEN** the part `update` holds a fault, and an input subsystem sends `update/reload-failed` with a message
- **THEN** the result is `ok`, `reloadError` holds the message, the fault stays, and no handler runs

#### Scenario: Resume clears the fault

- **WHEN** the part `update` holds a fault, and an input `time/set-running` sets `running` to `true`
- **THEN** `fault` and `missed` are `null`, and the next tick runs the handlers

#### Scenario: update/resume clears the fault

- **WHEN** the part `update` holds a fault, and an input `update/resume` comes
- **THEN** `fault` and `missed` are `null`, and the part `time` does not change

#### Scenario: update/send while a fault is held

- **WHEN** the part `update` holds a fault of the script `AppBar`, and an input `update/send` comes
- **THEN** the result is `invalid`, a problem says `A fault of the script AppBar holds the construct.`, and the record holds no input

### Requirement: The clear of a fault sends the events that the fault held back

In the input that clears a fault, the update subsystem SHALL send the events of the rule of the events, with the components of `live` of `missed` as the components that were live before the input, and the prop names of `changed` of `missed` as the changed props. Each component SHALL get at most one event of the rule of the events, in the model order. When `begun` is `false`, the clear SHALL send no event. The writes of these handlers SHALL apply in the input of the clear.

#### Scenario: A component disabled while a fault is held

- **WHEN** a `Color` component got `start`, a fault of a different component is held, an input `store/set-component-enabled` sets the `enabled` of the `Color` component to `false`, and then an input `time/set-running` sets `running` to `true`
- **THEN** the handler of `disable` of `Color` runs for it in the input of the clear, and the write of that handler changes the store

#### Scenario: A component enabled while a fault is held

- **WHEN** a started `Counter` component was disabled before the fault, an input enables it while the fault is held, and then the fault clears
- **THEN** the handler of `enable` runs for it in the input of the clear, and the handler of `start` does not run

#### Scenario: A field changed while a fault is held

- **WHEN** a started `Color` component has the color `#1d4ed8` at the fault, an input `store/set-field` changes it to `#000000` while the fault is held, and then the fault clears
- **THEN** the handler of `changed` runs for it in the input of the clear with the event `{ type: 'changed', props: ['color'] }`, and the props hold `#000000`

#### Scenario: A component disabled and enabled again while a fault is held

- **WHEN** a started component is live at the fault, an input disables it and a second input enables it while the fault is held, and then the fault clears
- **THEN** neither the handler of `disable` nor the handler of `enable` runs for it

#### Scenario: A component added while a fault is held

- **WHEN** an input `store/add-entity` adds an entity with an enabled `Counter` component while a fault is held, and then the fault clears
- **THEN** the handler of `start` runs for that component in the input of the clear

#### Scenario: A component that gets a different type while a fault is held

- **WHEN** an input `store/replace-model` gives a live component a different type with a script while a fault is held, and then the fault clears
- **THEN** the component is not in `missed.live`, the handler of `start` of the new type runs in the input of the clear, and no handler of the old type runs

#### Scenario: A reload and a changed field while a fault is held

- **WHEN** a started `Color` component is live at the fault, the script `Color` is loaded again and an input changes its color while the fault is held, and then the fault clears
- **THEN** the handler of `reload` of the new code runs for it and then the handler of `changed` of the new code, in the input of the clear

#### Scenario: A reload that renames a prop while a fault is held

- **WHEN** a started `Color` component is live at the fault, an input changes its color while the fault is held, the script `Color` is loaded again with the prop map `{ tint: <the color field> }` instead of `{ color: <the color field> }`, and then the fault clears
- **THEN** the handler of `changed` of the new code gets `props` `["tint"]`, and `changed` of `missed` holds `tint` from the reload on

#### Scenario: Two components with a reload and a changed field

- **WHEN** two started `Color` components `a` and `b` are live at the fault, the script `Color` is loaded again and an input changes the color of both while the fault is held, and then the fault clears
- **THEN** the handlers run in this order: `reload` of `a`, `changed` of `a`, `reload` of `b`, `changed` of `b`

### Requirement: The scripts port starts the scripts and pauses at a fault

`attachScripts(hub)` SHALL attach the input subsystem `scripts` and send `update/start` before each other input of the process after the start of the hub. After each applied event or rewind with a fault in the part `update` and `running` `true` in the part `time`, it SHALL send `time/set-running` with `running` `false`. When a fault clears and `begun` is `false`, it SHALL send `update/start` again. `onFault` SHALL call its listeners one time for each fault with a new sequence number.

#### Scenario: The start

- **WHEN** a product construct starts with the scripts of the sample product
- **THEN** the first input of its record is `update/start` from the source `scripts`

#### Scenario: A fault pauses the time

- **WHEN** the handler of `time/advance` of `Color` throws at the third tick of a running construct
- **THEN** the record holds three ticks and then `time/set-running` with `running` `false` from the source `scripts`, and the part `time` has `ticks` `3` and `running` `false`

#### Scenario: More ticks of the clock in one call

- **WHEN** the clock sends five ticks in one call, and the handler throws at the first of them
- **THEN** the record holds one tick and one `time/set-running`, and the hub refuses the other four ticks

#### Scenario: A rewind to a held fault

- **WHEN** a fault came at the third tick of a running construct, and `hub/rewind` returns to the sequence number of that tick, at which the part `update` holds the fault and the part `time` has `running` `true`
- **THEN** the port sends `time/set-running` with `running` `false`, and the listeners of `onFault` get no call

### Requirement: No handler gets an event for a component of an asset

The update subsystem SHALL give an event only for the components of the entities. It SHALL NOT give an event to a handler for a component of an asset, also when the asset and the component have `enabled: true`.

#### Scenario: An asset with a component of the type of a script

- **WHEN** the handler of `time/advance` of the script `Counter` adds 1 to `count`, the sample entity has a `Counter` component with the count `0`, an asset has a `Counter` component with the count `5`, and the hub applies one tick
- **THEN** the count of the entity is `1`, and the count of the asset stays `5`

#### Scenario: Only an asset

- **WHEN** the handler of `time/advance` of the script `Counter` adds 1 to `count`, no entity has a `Counter` component, an asset has one, and the hub applies one tick
- **THEN** the part of the store is the same object as before

### Requirement: The part update holds the version of the scripts and the last failed reload

The part `update` SHALL hold `version` (the version of the code of the scripts, `1` at the start), `digest` (the digest of the set of that version, `""` for a set with no digests), and `reloadError` (the last failed reload, or `null`).

#### Scenario: A first set with digests

- **WHEN** a hub has the update with a first set of scripts whose digest is `d1`, and applies `update/start`
- **THEN** `version` of the part `update` is `1`, `digest` is `d1`, and `reloadError` is `null`

### Requirement: A reload of the scripts is an input of the construct

The input `update/reload` SHALL hold the version of a set of scripts that the process loaded, and the digest of that set. The update subsystem SHALL set `version` and `digest` to them and `reloadError` to `null`, and SHALL run the handlers of that version from that input on. The store SHALL keep its state.

#### Scenario: The reload keeps the live state

- **WHEN** a script `Count` adds `1` at each tick, the hub applies `update/start` and seven ticks, and then `update/reload` with a version whose `Count` adds `10`
- **THEN** the count is still `7`, `version` is `2`, no handler of `start` ran in the reload, and the next tick gives the count `17`

### Requirement: A reload with an unknown version or digest is refused

The update subsystem SHALL refuse `update/reload` with a version that the process did not load, or with a digest that differs from the digest of that version in the process. No component SHALL get `start` because of a reload.

#### Scenario: A version that the process did not load

- **WHEN** an input subsystem sends `update/reload` with the version `9`, and the process loaded only the versions 1 and 2
- **THEN** the result is `invalid`, a problem says `The version 9 of the scripts is not loaded in this process.`, and the part `update` does not change

#### Scenario: A digest that differs

- **WHEN** an input subsystem sends `update/reload` with the version `2` and a digest that differs from the digest of the version 2 in the process
- **THEN** the result is `invalid`, a problem says `The version 2 of the scripts in this process is not the version of the record.`, and the part `update` does not change

### Requirement: The event reload comes to each component of a changed script

In the input `update/reload`, the update subsystem SHALL send `reload` to each component that got `start` and is live, whose component type has a script that changed or is new in that version, in the model order. A component of a script that did not change, a disabled component, a component of a disabled entity, and a component of an asset SHALL get no event. Before `update/start`, a reload SHALL run no handler. The writes of these handlers SHALL apply in the input of the reload.

#### Scenario: Only the changed script

- **WHEN** the scripts `Count` and `Color` have a handler of `reload`, and a reload changes only `Count`
- **THEN** the handler of `reload` of the new `Count` runs for each live `Counter` component in the model order, and no handler of `Color` runs

#### Scenario: A new script of a started component

- **WHEN** the `Counter` components got `start` while the type `Counter` had no script, and a reload adds a script `Count` with a handler of `start` and a handler of `reload`
- **THEN** the handler of `reload` runs for each live `Counter` component, and the handler of `start` does not run

#### Scenario: A disabled component

- **WHEN** an entity has two started `Counter` components, the second has `enabled: false`, and a reload changes `Count`
- **THEN** the handler of `reload` runs only for the first component

#### Scenario: A component of an asset

- **WHEN** the sample entity has a started `Counter` component, an asset has a `Counter` component with `enabled: true`, and a reload changes `Count`, whose handler of `reload` sets `count` to `100`
- **THEN** the count of the entity is `100`, and the count of the asset does not change

#### Scenario: A write of a reload handler

- **WHEN** the handler of `reload` of the new `Color` returns `{ color: '#000000' }`
- **THEN** the store holds `#000000` after the input of the reload, and each item of `writes` names `Color`

#### Scenario: A reload before the start

- **WHEN** the hub applies `update/reload` before `update/start`
- **THEN** no handler runs, `version` changes, and `update/start` then runs the handlers of `start` of the new version

#### Scenario: A reload handler that throws

- **WHEN** the handler of `reload` of the new `Color` throws `Error('boom')`
- **THEN** the input is accepted, `version` is the new version, and `fault` names `Color`, the event `reload`, and the message `boom`

### Requirement: A failed reload is recorded and keeps the code

The input `update/reload-failed` SHALL hold the message of a load that failed. The update subsystem SHALL set `reloadError` to the message and the sequence number of the input, and SHALL keep `version`. The handlers of the earlier version SHALL run from that input on, and no handler SHALL run in that input.

#### Scenario: A file with an error

- **WHEN** the scripts of the version 2 run, and an input subsystem sends `update/reload-failed` with the message `Count.ts: the code file cannot be loaded: SyntaxError: Unexpected token`
- **THEN** `reloadError` holds that message and the sequence number of the input, `version` is `2`, and the next tick runs the handlers of the version 2

#### Scenario: A later reload

- **WHEN** `reloadError` holds a message, and the hub applies `update/reload` with the version 3
- **THEN** `reloadError` is `null`, and `version` is `3`

### Requirement: A rewind and a replay run the code of each position

The process SHALL keep each version of the scripts that it loaded, with the digest of its set. When a rewind or a replay applies an input again, the update subsystem SHALL run the handlers of the version of the part `update` before that input.

#### Scenario: A rewind before a reload

- **WHEN** `Count` adds `1` in the version 1 and `10` in the version 2, a hub with a checkpoint interval larger than the number of inputs applies `update/start`, three ticks, `update/reload` with the version 2, and two ticks, and then `hub/rewind` returns to the state after the third tick
- **THEN** the count is `3`, `version` is `1`, and the count before the rewind was `23`

#### Scenario: A rewind after a reload

- **WHEN** the hub of the scenario above rewinds to the state after the first tick after the reload
- **THEN** the count is `13`, and `version` is `2`

#### Scenario: A replay in the same process

- **WHEN** a new hub with the same versions of the scripts replays the record of the first hub
- **THEN** the parts `store` and `update` of the new hub are equal to the parts of the first hub, and a rewind of the new hub to each tick gives the count of the first hub at that tick

### Requirement: A replay with other code fails

A replay whose record holds a version that the new hub does not have, or a version whose digest differs from the digest of the same version in the new hub, SHALL fail, and the error SHALL name the version. Thus a replay in a different process never runs different code.

#### Scenario: A replay with no version 2

- **WHEN** a new hub that has only the version 1 replays the record of the first hub
- **THEN** the hub is not made, and the error names the sequence number of the `update/reload` and says `The version 2 of the scripts is not loaded in this process.`

#### Scenario: A replay in a process with different code for version 1

- **WHEN** a new hub has a version 1 whose digest differs from the digest of the version 1 in the part `update` of the start of the record, and replays the record
- **THEN** the hub is not made, and the error names the sequence number of the first input of the record and says `The version 1 of the scripts in this process is not the version of the record.`

#### Scenario: A replay with different code for version 2

- **WHEN** a new hub has the same version 1 and a version 2 whose digest differs from the digest of the `update/reload` of the record, and replays the record
- **THEN** the hub is not made, and the error names the sequence number of that `update/reload` and says `The version 2 of the scripts in this process is not the version of the record.`

### Requirement: A removed script stops

A reload of a version whose set lacks a script of the earlier version SHALL drop the handlers of that script. The components of that script SHALL get no more events, and no `reload` event. The other scripts SHALL keep their state.

#### Scenario: A removed script stops

- **WHEN** a version 2 has the script `Color` and lacks the script `Count`, and the construct reloads to it after two ticks of version 1
- **THEN** the count stays `2` at the next ticks, the color goes on, and the handler `reload` of `Count` does not run

### Requirement: A held fault holds the reload event

While a fault is held, `update/reload` SHALL set `version` and `digest`, SHALL keep the fault, and SHALL run no handler. `missed` SHALL get `reloaded` and `corrected`, the names of the scripts that changed while the fault was held. At the clear, in the model order, a component of `live` of `missed` that is live after the clear, whose script is in `reloaded`, and that gets no `start`, `enable`, or `disable` SHALL get `reload` and then the event of the rule, before the next component.

#### Scenario: A correction while a fault is held

- **WHEN** the handler of `time/advance` of `Color` throws at a tick, a reload loads a `Color` that does not throw and has a handler of `reload`, and then an input `time/set-running` sets `running` to `true`
- **THEN** the fault stays after the reload, `reloaded` and `corrected` of `missed` hold `Color`, the handler of `reload` of the new `Color` runs in the input of the clear, and the next tick runs the new handler of `time/advance`

#### Scenario: A component disabled while a reload is held

- **WHEN** a reload of `Color` is held, an input disables the `Color` component, and then the fault clears
- **THEN** the handler of `disable` of the new `Color` runs for it, and the handler of `reload` does not run

### Requirement: A fault keeps the held reload

When a handler of `reload` throws in an `update/reload`, `missed.reloaded` SHALL get the names of the scripts that changed in that input, and `missed.corrected` SHALL be empty. When the input that clears a fault faults again, `missed.reloaded` SHALL be kept and `missed.corrected` SHALL be empty. Thus no held `reload` event is lost, and `corrected` names only the scripts that a reload changed while the fault was held.

#### Scenario: A reload handler that throws holds the reload for each component

- **WHEN** a reload changes `Color`, the handler of `reload` of the new `Color` throws for the second `Color` component after the first `Color` component ran it, and then the designer corrects `Color` with a second reload and an input `time/set-running` sets `running` to `true`
- **THEN** `reloaded` of `missed` holds `Color` and `corrected` is empty after the first reload, `corrected` holds `Color` after the second reload, and the handler of `reload` of the corrected `Color` runs for both `Color` components in the input of the clear

#### Scenario: A fault in the input of a clear keeps the held reload

- **WHEN** a reload of `Color` is held, and the input of the clear throws in the handler of `reload` of `Color`
- **THEN** the fault stays, `reloaded` of `missed` still holds `Color`, and `corrected` is empty

### Requirement: The scripts port sends the current code after a rewind

With no digest of the code of the state, after each rewind, the scripts port SHALL send the accepted load first, and then the last load. For each load: when `version` of the part `update` is not the version of the load, or when the load succeeded and `reloadError` is not `null`, the port SHALL send `update/reload` with that version. When the load failed and `reloadError` does not hold its message, the port SHALL send `update/reload-failed` with that message. These inputs SHALL come before each input of a timer after the rewind.

#### Scenario: A step back across a reload

- **WHEN** a construct applies a tick, a reload to the version 2, and `hub/rewind` to the state before the tick
- **THEN** the record holds `update/reload` with the version 2 after the `hub/rewind`, with no `time/advance` between them, and the next tick runs the handlers of the version 2

#### Scenario: A rewind that removes the cause of a refused reload

- **WHEN** the hub refuses `update/reload` with the version 2 because a handler of `reload` writes through a reference with no target, and `hub/rewind` returns to a state in which the target exists
- **THEN** the port sends `update/reload` with the version 2 after the `hub/rewind`, and `version` is 2

#### Scenario: A rewind in the turn of a refused load

- **WHEN** the version 2 is loaded, the hub refuses a later `update/reload`, and `hub/rewind` to a state before the version 2 applies in the same turn as that load
- **THEN** the port sends `update/reload` with the version 2 in the same drain as the `hub/rewind`, and no handler of the version 1 runs for an input after the `hub/rewind`

#### Scenario: The accepted code runs first

- **WHEN** a rewind sends the accepted load and then the last load
- **THEN** the handlers of `reload` of the accepted code run first, and can give a fault, or cause the refusal again; after a failed load and a later refused load, each rewind adds one more `update/reload-failed`; a load that queues behind a rewind in a listener runs again after the rewind; a listener that resumes the clock after each pause makes the drain endless, and a user of the port SHALL NOT do this

#### Scenario: A step back to a position after a corrected failure

- **WHEN** a load fails (`reloadError` is set), a later `update/reload` with the same version corrects it, and then a rewind returns to a position between the failure and the correction
- **THEN** the port sends `update/reload` with the last version after the `hub/rewind`, and `reloadError` is `null`

#### Scenario: A rewind to before the start across a reload

- **WHEN** a construct loaded the version 2 after `update/start`, and `hub/rewind` returns to the sequence number 0
- **THEN** the record holds `hub/rewind`, `update/reload` with the version 2, and then `update/start` (the reload comes first), and the handler of `start` of the version 2 runs, and no handler of the version 1 runs

#### Scenario: A rewind with no reload

- **WHEN** a construct that loaded only the version 1 rewinds
- **THEN** the port sends no `update/reload`

### Requirement: The update subsystem and the wrapped store can be made one by one

`@thrashplay/wishem-update` SHALL export `createUpdateSubsystem(options)` for the update subsystem (ID `update`) and `createWritesStore(store, options)` for the wrapped store. `createUpdate(options)` SHALL give the list of these two. The wrapped store SHALL apply the input of the store and each other input type of the update subsystem, and then each item of `writes` of the part `update` whose store is its own store. The option `owner` SHALL be the ID of the store of the update subsystem (default: the ID of `store`). A write with no `store` SHALL be a write to `owner`. It SHALL need no script.

#### Scenario: The same result as createUpdate

- **WHEN** a hub gets `createUpdateSubsystem({ store, scripts })` and `createWritesStore(store)` in this order, and a second hub gets `createUpdate({ store, scripts })`, and both apply the same inputs
- **THEN** the joined states of the two hubs are equal

#### Scenario: A wrapped store with no scripts

- **WHEN** a hub gets a stand-in subsystem `update` and `createWritesStore(store)`, and the stand-in gives a part with one write
- **THEN** the part `store` holds the value of that write

#### Scenario: The wrapped stores of two stores

- **WHEN** a hub gets a stand-in subsystem `update`, `createWritesStore(store)`, and `createWritesStore(product, { owner: 'store', inputs: update.inputs })`, and the stand-in gives a part with one write with `store: 'product'` and one write with no `store`
- **THEN** the part `product` holds the value of the first write, and the part `store` holds the value of the second write

### Requirement: The input update/send runs the handler of a custom name for one component

The update subsystem and the wrapped store SHALL declare the input type `update/send`, with the payload `{ component, name }`. The update subsystem SHALL run the handler `name` (or mark it as a task) of the script of the component type, for that component only, with the event `{ type: name }`, and SHALL write the changed props as for each other handler. It SHALL send no `changed` and no other event to a different component. `random()` SHALL give the values of the sequence number of the input.

#### Scenario: A handler of a custom name

- **WHEN** the script `AppBar` has the handler `reset-title` that returns `{ title: 'Wishem' }`, the title is `Studio`, and an input `update/send` has the app bar component and the name `reset-title`
- **THEN** the title is `Wishem`, and the part `update` holds one write with the script `AppBar`

#### Scenario: Two components of one type

- **WHEN** an entity has two components of one type with the titles `A` and `B`, and an input `update/send` names the second component
- **THEN** the handler runs one time, for the second component, and the first title stays `A`

#### Scenario: No change event

- **WHEN** the handler `reset-title` writes `title`, and the script also has a handler of `changed`
- **THEN** the handler of `changed` does not run for that input

#### Scenario: The record

- **WHEN** an input subsystem sends `update/send`
- **THEN** the record holds the input with its type, its payload, and its source, and a replay of the record runs the handler again with the same values

#### Scenario: A task of a custom name

- **WHEN** the handler `generate` of `Generator` is a task, and an input `update/send` names its component and `generate`
- **THEN** the handler does not run, `writes` is empty, and `marks` holds one mark for the component with the sequence number of the input

### Requirement: The update subsystem refuses an update/send that cannot run

The update subsystem SHALL refuse `update/send` with the reason `invalid`, and the record SHALL hold no input, when the payload is not correct, the name is not a custom name, the component is not a component of an entity (for example, of an asset), the component or its entity is disabled, `begun` is `false`, the part `update` holds a fault, the script has no handler of that name, or its task is working. Each problem SHALL name the cause, with the path `['payload', <field>]` for a payload field.

#### Scenario: A name that is an event

- **WHEN** an input `update/send` has the name `start`
- **THEN** the result is `invalid`, and the problem says that `start` is not a custom name

#### Scenario: A component that does not exist

- **WHEN** an input `update/send` names a component that is not in the model
- **THEN** the result is `invalid`, and the problem names the component

#### Scenario: A component of an asset

- **WHEN** an asset has a component of the type of the script `AppBar`, and an input `update/send` names that component
- **THEN** the result is `invalid`, the problem names the component, and no handler runs

#### Scenario: A disabled component

- **WHEN** the component of `AppBar` has `enabled: false`, and an input `update/send` names it
- **THEN** the result is `invalid`, and the problem says that the component is disabled

#### Scenario: A disabled entity

- **WHEN** the entity of the app bar has `enabled: false`, and an input `update/send` names its component
- **THEN** the result is `invalid`, and the part `update` does not change

#### Scenario: A held fault

- **WHEN** the part `update` holds a fault of the script `AppBar`, and an input `update/send` comes
- **THEN** the result is `invalid`, and the problem says `A fault of the script AppBar holds the construct.`

#### Scenario: No handler

- **WHEN** the script `AppBar` has no handler `generate`, and an input `update/send` has the name `generate`
- **THEN** the result is `invalid`, and the problem says that the script `AppBar` has no handler `generate`

#### Scenario: A component type with no script

- **WHEN** the component type of the component has no script, and an input `update/send` comes
- **THEN** the result is `invalid`, and the problem says that the component type has no script

#### Scenario: Before the start

- **WHEN** no `update/start` came, and an input `update/send` comes
- **THEN** the result is `invalid`, and the problem says that the scripts did not start

#### Scenario: A working task

- **WHEN** the entry of the component `C` in the part `tasks` is `working`, and an input `update/send` names `C` and its task handler
- **THEN** the result is `invalid`, and the problem says `The task of the component C is working.`

### Requirement: The input update/resume clears a held fault

The update subsystem and the wrapped store SHALL declare the input type `update/resume`. The input SHALL clear `fault` and `missed` of a held fault, and SHALL send the events that the fault held back with the rules of the clear of `time/set-running` with `running` `true`. With no held fault, the input SHALL run no handler and SHALL set `writes` to an empty list, and the update subsystem SHALL give the same part object when `writes` is already empty.

#### Scenario: A clear with held events

- **WHEN** the part `update` holds a fault, an input changed the title while the fault was held, and an input `update/resume` comes
- **THEN** `fault` and `missed` are `null`, and the handler of `changed` runs for the title

#### Scenario: A construct with a clock

- **WHEN** a construct with a clock holds a fault, the time is paused, and an input `update/resume` comes
- **THEN** the fault clears, and the part `time` does not change

#### Scenario: No fault

- **WHEN** the part `update` holds no fault and no write, and an input `update/resume` comes
- **THEN** the part `update` is the same object as before

#### Scenario: No fault after a write

- **WHEN** the input before held one write of a handler, the part `update` holds no fault, and an input `update/resume` comes
- **THEN** `writes` of the part `update` is empty, and the store does not apply the write a second time

### Requirement: The scripts port pauses nothing in a construct with no part time

The scripts port SHALL send `time/set-running` only when the joined state has a part `time` with `running` `true`. In a construct with no part `time`, the port SHALL send no pause when a fault comes, and `onFault` SHALL call its listeners one time for each fault with a new sequence number.

#### Scenario: A fault in a construct with no clock

- **WHEN** a handler throws in a construct with no part `time`
- **THEN** the record holds no `time/set-running`, and the listener of `onFault` gets the fault one time

### Requirement: The scripts port starts the scripts again after a rewind to a position before the start

After each rewind that leaves `begun` `false` and no fault in the part `update`, the scripts port SHALL send `update/start`. After each applied `update/resume` that leaves `begun` `false` and no fault, the port SHALL send `update/start` too, as it does after `time/set-running` with `running` `true`. The port SHALL send it in the same drain as the rewind or the resume, before an input of a timer, except for the case that follows. When the hub refused or rejected an earlier `update/start` of the port, and the rewind or the resume applied before the port saw that result, the port SHALL send `update/start` one time after that result, in a microtask after the submit, when `begun` is still `false`, no fault is held, the port is open, and the hub runs. An input of a timer that applied before that result gets no handler of the update subsystem. The rule SHALL hold for each construct, also a product construct with a part `time`.

#### Scenario: A rewind to the first state

- **WHEN** the record holds `update/start` and three inputs, and `hub/rewind` returns to the sequence number 0
- **THEN** the port sends `update/start`, the record holds `hub/rewind` and then `update/start`, and `begun` is `true`

#### Scenario: A rewind to a held fault of the start

- **WHEN** a handler of `start` threw in `update/start`, and `hub/rewind` returns to the state after that input, at which the part `update` holds the fault and `begun` is `false`
- **THEN** the port sends no `update/start`, and the listeners of `onFault` get no call

#### Scenario: A resume of a fault of the start

- **WHEN** a handler of `start` threw in `update/start` in a construct with no part `time`, a reload corrected the script, and an input `update/resume` comes
- **THEN** the fault clears, the port sends `update/start`, the record holds `update/resume` and then `update/start` from the source `scripts`, `begun` is `true`, and the handler of `start` of the new code runs

#### Scenario: A rewind to a later state

- **WHEN** `hub/rewind` returns to a state at which `begun` is `true`
- **THEN** the port sends no `update/start`

#### Scenario: A step back of a product construct to the first state

- **WHEN** a product construct with a part `time` applied `update/start` and three ticks, so that the count of `Count` is `3`, and `hub/rewind` returns to the sequence number 0
- **THEN** the port sends `update/start` before the next tick, the count is `0` (it differs from the count `3` before the rewind), and the next tick runs the handler of `time/advance` and gives the count `1`

### Requirement: scriptWrites gives the script of each write

`scriptWrites(part, store)` of `@thrashplay/wishem-update` SHALL give one item for each `set-field` and `clear-field` item of `writes` of the part `update`, in the order of `writes`, with `script`, `component`, `field`, and `value` (`undefined` for a `clear-field`), and `store`: the `store` of the write, or the argument `store` (default `store`) for a write with no `store`. It SHALL give no item for an `add-asset` write. It SHALL give an empty list for a part with no write of a field.

#### Scenario: A write of a script

- **WHEN** the part `update` has one `set-field` write of `AppBar` for the field `renames` with the value `1`
- **THEN** `scriptWrites` gives one item with the script `AppBar`, that component, that field, and the value `1`

#### Scenario: A cleared field

- **WHEN** the part `update` has one `clear-field` write of `AppBar`
- **THEN** the item has the value `undefined`

#### Scenario: A write into the product

- **WHEN** the part `update` has one write with `store: 'product'`
- **THEN** the item of `scriptWrites` has `store: 'product'`

#### Scenario: A write into the own store

- **WHEN** the part `update` has one write with no `store`, and the caller gives no argument `store`
- **THEN** the item of `scriptWrites` has `store: 'store'`

#### Scenario: A new asset

- **WHEN** the part `update` has one `add-asset` write and one `set-field` write
- **THEN** `scriptWrites` gives one item, for the `set-field` write

### Requirement: The update subsystem can read a byte index

The code that makes the update subsystem (`createUpdate` or `createUpdateSubsystem`) MAY give the ID of a byte index that is earlier in the order of the hub. The update subsystem SHALL then give the part of that byte index of the same input to the lookup `bytes` of each handler. The update subsystem SHALL give the `context` of its input to the store for each write of a handler, so that a store with a byte index checks each write.

#### Scenario: A handler reads the size of an image

- **WHEN** a hub has `time`, the byte index `bytes` with the entry of `H1` (`width` `2`), and the update subsystem with `byteIndex` `bytes`, and a script sets a `number` prop to `context.bytes(props.image)?.width`
- **THEN** after a tick, the prop holds `2`

#### Scenario: A handler writes a hash with no entry

- **WHEN** the store of the update subsystem has the byte index `bytes`, and a handler writes a hash that `bytes` does not hold to a `bytes` field
- **THEN** the input of the event is accepted, the write of the handler is not applied, and the update subsystem holds a fault of the handler whose message names the hash and the byte index `bytes`

### Requirement: The update subsystem gets the other stores of its construct

`UpdateOptions` SHALL have `targets`: the other store subsystems whose models a `component` field of the store can name. The scope of a reference SHALL be the model of the store first, and then the model of each target in its order, read from the joined state of the input. With no `targets`, the scope SHALL be the store alone. A product construct SHALL give no `targets`.

#### Scenario: A product construct

- **WHEN** a product construct runs a script whose `component` field refers to a component of its own store
- **THEN** the read and the write through the reference use that store

#### Scenario: A target in a different store

- **WHEN** an update subsystem has `targets: [product]`, and a `component` field of the store refers to a component of the part `product`
- **THEN** `ref` gives the props of that component, and a write through the reference goes to the store `product`

#### Scenario: No target store

- **WHEN** an update subsystem has no `targets`, and a `component` field of the store refers to a component that only the part `product` holds
- **THEN** `ref` gives `undefined`, and a write through the reference is an error of the handler

### Requirement: A write through a reference goes to the store of its target

Each write through a reference SHALL be an item of `writes` with the type, the payload with the ID of the target, and `script`. A write to a different store SHALL also hold `store`, the ID of that store. A wrapped store SHALL apply each write whose store is its own store, and SHALL NOT apply a different write. A write with no `store` SHALL be a write to the store of the update subsystem.

#### Scenario: A write into the product

- **WHEN** a handler of the store `store` writes `H1` into `image` of a component of the part `product`
- **THEN** the item of `writes` holds `store: 'product'`, the wrapped store `product` applies it, and the part `store` does not change for that write

#### Scenario: A write into the own store

- **WHEN** a handler writes through a reference whose target is in its own store
- **THEN** the item of `writes` has no key `store`, and the wrapped store of the own store applies it

#### Scenario: The input types of the wrapped store of a target

- **WHEN** a wrapped store of the store `product` gets the input types of the update subsystem, and an input `store/set-field` gives a write into the product
- **THEN** the hub gives that input to the wrapped store `product`, and the part `product` holds the write after the input

### Requirement: The writes apply in the order of the handlers

The writes of one input SHALL apply in the order in which the handlers run (the model order). In one result, the writes of the own props SHALL come first, in the order of the keys, and then the writes of `through`, in the order of its keys. When two writes change one field, the last write SHALL give the value. A handler SHALL read the writes of the handlers before it.

#### Scenario: A write through a reference and the own handler of the target

- **WHEN** the entity `A` comes before the entity `B`, the handler of `A` writes `H1` into `image` of the component of `B` through a reference, and the handler of `B` writes `H2` into its own `image` in the same tick
- **THEN** `image` of `B` is `H2`

#### Scenario: The other order

- **WHEN** the entity `B` comes before the entity `A`, with the same handlers
- **THEN** `image` of `B` is `H1`

#### Scenario: Two writes in one result

- **WHEN** a handler of a component returns `{ image: 'H1', through: { self: { image: 'H2' } } }`, and `self` refers to that same component
- **THEN** `image` of the component is `H2`

### Requirement: A write through a reference that is not valid is a fault

With the default mode, an error of a write through a reference SHALL be a fault of the handler, with the rules of "A fault of a handler is recorded and the input keeps no write of a handler". The fault SHALL hold `reference`, the name of the prop of the reference. A different fault SHALL have no `reference`.

#### Scenario: A removed target in a product construct

- **WHEN** a product construct runs, the handler of `time/advance` of `Painter` writes through `target`, and an input removes the asset of the target
- **THEN** the next tick gives a fault with the script `Painter`, the event `time/advance`, the component of `Painter`, `reference: 'target'`, and the message of the reason, and the scripts port pauses the time

#### Scenario: A fault that is not of a reference

- **WHEN** a handler throws `Error('boom')`
- **THEN** the fault has no key `reference`

### Requirement: The update subsystem can refuse an input for a write through a reference that is not valid

With the mode `refuse`, an error of a write through a reference SHALL refuse the input with one problem: `The script <name> cannot write through the reference "<prop>" of the component <ID>: <reason>.`, with the path `["through", <ID>, <prop>]`. This SHALL apply to each input, also `update/reload`, `update/send`, and `update/resume`. For `tasks/result`, the error SHALL fail the task with no write (see `wishem/update/tasks`). For `update/start`, the error SHALL be a fault with `reference`, as in the default mode.

#### Scenario: A refused change

- **WHEN** the mode is `refuse`, the target of `target` is gone, and an input `store/set-field` makes the handler of `changed` of `Generator` write through `target`
- **THEN** the hub refuses the input with the reason `invalid` and the problem, records nothing, and no part changes

#### Scenario: The start

- **WHEN** the mode is `refuse`, the target of `target` is gone, and the handler of `start` of `Generator` writes through `target`
- **THEN** the hub accepts `update/start`, and the part `update` holds the fault with `reference: 'target'`

#### Scenario: A reload

- **WHEN** the mode is `refuse`, the target of `target` is gone, and an input `update/reload` gives a version whose handler of `reload` of `Generator` writes through `target`
- **THEN** the hub refuses `update/reload` with the reason `invalid` and the problem, records nothing, and `version` and `digest` of the part `update` keep their values

#### Scenario: A resume

- **WHEN** the mode is `refuse`, the part `update` holds a fault, `missed` holds `changed` of `prompt` for `Generator`, the target of `target` is gone, and an input `update/resume` comes
- **THEN** the hub refuses `update/resume` with the problem, and the part `update` keeps the fault

#### Scenario: A different fault

- **WHEN** the mode is `refuse`, and a handler of `changed` throws `Error('boom')`
- **THEN** the hub accepts the input, and the part `update` holds the fault, as in the default mode

### Requirement: A rewind restores the writes through a reference

A rewind and a replay SHALL give the parts of each store after the writes through a reference of each recorded input, also for a target in a different store.

#### Scenario: A rewind across two stores

- **WHEN** the handler of `Generator` in the store `store` writes `H1` and then `H2` into `image` of a component of the store `product`, and a rewind returns to the state after the first write
- **THEN** `image` of the component of the part `product` is `H1`

#### Scenario: A replay

- **WHEN** a new hub with the same subsystems replays the record of that run
- **THEN** the parts `store`, `product`, and `update` are equal to the parts of the first hub

### Requirement: The code of a script runs in the script scope

The update subsystem SHALL run the code of a script (its handler, the reads of its result, and the text of its error) in the function of the option `inScript`. The default function SHALL call the code with no scope. The option SHALL NOT change a fault, a write, or the record of an input. A process with `handleScriptErrors` SHALL pass the scope of the load of the script.

#### Scenario: The construct manager

- **WHEN** a product construct process of the construct manager runs a handler that starts a rejection that nobody handles
- **THEN** the process prints one line with the name of the script, and the construct stays `running` with the same process

#### Scenario: The workbench scripts

- **WHEN** the workbench script process runs a handler that starts a rejection that nobody handles
- **THEN** the process prints one line with the name of the script, and the host stays `running`

#### Scenario: The product process

- **WHEN** the construct process of a product build runs a handler that opens a socket with no listener of the event `error`
- **THEN** the process prints `wishem: the script <name> has an asynchronous error: <message>`, and the product runs on

#### Scenario: A product build with two scripts

- **WHEN** the top-level code of two scripts of a product build each start a timer that throws
- **THEN** the process prints two lines, one with the name of each script

### Requirement: The scripts port follows the code of the state

A scripts port can get the digest of the code of the state. After a rewind, when that digest is the digest of the part `update`, or the rewind changed it, the version of the part SHALL take the place of the last version. When the digest of the code of the state becomes the digest of the last load, and the part `update` has a different digest, the port SHALL send `update/reload` with the last load.

#### Scenario: A rewind that restores the code

- **WHEN** a port loaded the version 2, the digest of the code becomes the one of the version 2, and a rewind returns to a position with the version 1 and its digest of the code
- **THEN** the port sends no `update/reload` and no `update/reload-failed`, and no handler of the version 2 runs

#### Scenario: A hand edit that comes back after the rewind

- **WHEN** after that rewind, the digest of the code of the state becomes the digest of the version 2 again, and the process loads nothing
- **THEN** the port sends one `update/reload` with the version 2

#### Scenario: A digest that does not agree

- **WHEN** a rewind does not change the digest of the code of the state, and returns to a position whose part `update` does not have that digest
- **THEN** the port sends the last version as with no digest

#### Scenario: A restored position with a failed reload

- **WHEN** a rewind returns to a position with a `reloadError` whose part `update` has the digest of the code of the state, and the last load succeeded
- **THEN** the port sends `update/reload` with the version of the part, and `reloadError` is `null`

#### Scenario: A rewind to a position with code that does not load

- **WHEN** a port has the good version 2 and then a failed load of a bad code, a rewind returns to the version 1 and the process loads it as the version 3, and a second rewind returns to the bad position
- **THEN** the part has the version 2, the port sends no `update/reload` with the version 1 or 3, and no handler of them runs

### Requirement: The scripts port sends no load of undone code

When a rewind changes the digest of the code of the state, each earlier digest of it SHALL be undone, except the new one. The port SHALL send no input for a load with an undone digest while the digest of the code of the state is a different one, and SHALL answer the load with success. When that digest becomes the digest of the code of the state again, the port SHALL send `update/reload` with the load, when it is the last load. A load whose digest the state never had SHALL be sent.

#### Scenario: A load in progress at a rewind

- **WHEN** the state has the code X, a load of X is in progress, a rewind returns to the code W, and the load of X then ends
- **THEN** the port sends no `update/reload` for X, the load gets a result with success, and no handler of X runs

#### Scenario: The load of an earlier edit

- **WHEN** the state had the codes X and then Y, a load of X is in progress, and a rewind returns to the code W
- **THEN** the port sends no `update/reload` for X

#### Scenario: The undone code comes back

- **WHEN** after that rewind the digest of the code of the state becomes the one of X, and X is the last load
- **THEN** the port sends one `update/reload` with that load

#### Scenario: A load that the state never had

- **WHEN** after that rewind a load with a digest ends that the code of the state never had
- **THEN** the port sends `update/reload` with that load

### Requirement: A load of a process that does not run is not the last load

A host can tell the scripts port whether the process of a load runs after that load. When it does not run, the port SHALL keep the earlier last load.

#### Scenario: A restart with no switch

- **WHEN** a port has the last load of the version 2, a restart gives a load of the version 3, the hub does not apply it, the new process does not run, and a client rewinds
- **THEN** the port sends no `update/reload` with the version 3

### Requirement: A library can hold chosen versions

The package `update` SHALL make a library from a map of versions and sets. The library SHALL give no set for a version that the map does not have, also when a later version exists. The version of an added set SHALL be one more than the last version.

#### Scenario: A gap

- **WHEN** a test makes a library with the versions 1 and 4
- **THEN** `get(1)` and `get(4)` give their sets, `get(2)` gives none, `latest` is 4, and an added set gets the version 5

### Requirement: update/send gives the values to the handler

The payload of `update/send` SHALL have the optional key `values`. The update subsystem SHALL run the handler (or mark the task) with the event `{ type: name, values }`. When the payload has no `values`, the event SHALL hold an empty object. The object of the values SHALL be a frozen copy with a null prototype.

#### Scenario: A handler sets a field from a value

- **WHEN** the script `Hero` has the handler `move` that reads `x` and `y` of `context.event.values`, and returns `{ moveX: x, moveY: y }` only when `typeof x === 'number' && typeof y === 'number'`, and an input `update/send` has the component of the hero, the name `move`, and the values `{ x: 1, y: 0 }`
- **THEN** the field `moveX` is 1, the field `moveY` is 0, and the part `update` holds two writes with the script `Hero`

#### Scenario: A replay with values

- **WHEN** a hub accepts three inputs `update/send` with the name `move` and the values `{ x: 1, y: 0 }`, `{ x: 0, y: -1 }`, and `{ x: 0.5, y: 0.5 }`, and a new hub replays the record
- **THEN** the record holds each payload with its values, and the fields `moveX` and `moveY` of the new hub are equal to the fields of the first hub after each input

#### Scenario: An input with no values

- **WHEN** an input `update/send` has the payload `{ component, name }` and no `values`
- **THEN** the handler runs with an event whose `values` is an empty object, and the record holds the payload with no key `values`

#### Scenario: A name of Object.prototype

- **WHEN** a handler of a custom name runs for an input with no value `toString`
- **THEN** `context.event.values.toString` is `undefined`

### Requirement: The update subsystem refuses values that are not correct

The update subsystem SHALL refuse an `update/send` whose values are not correct (`eventValuesProblem` of `@thrashplay/wishem-scripts`) with the reason `invalid`, and the record SHALL hold no input. The problem SHALL have the message of the check and the path `['payload', ...path]`.

#### Scenario: A value that is an object

- **WHEN** an input `update/send` has the name `move` and the values `{ position: { x: 1 } }`
- **THEN** the result is `invalid`, the problem has the path `['payload', 'values', 'position']` and the message `The value "position" of the event is not a number, a text, or a boolean.`, no handler runs, and the record holds no input

#### Scenario: Values that are a list

- **WHEN** an input `update/send` has the values `[1, 0]`
- **THEN** the result is `invalid`, and the problem has the path `['payload', 'values']`

#### Scenario: Too many values

- **WHEN** an input `update/send` has values with 17 keys
- **THEN** the result is `invalid`, and the problem names the limit of 16

### Requirement: A script waits while its prop map names a missing field

The part `update` SHALL hold `waiting`. After each applied input, it SHALL hold one item for each script of the current version whose component type is in the model and whose prop map names a field ID that the definition of that type does not have. An item SHALL hold `script`, `componentType`, and `missing` (`{ prop, field }` for each such prop, in the order of the prop map). The items SHALL be in the order of the script names. A part with the same items SHALL keep the same `waiting` object.

#### Scenario: The undo removes the field

- **WHEN** the script `Color` maps the prop `phase` to the field `F`, and `store/replace-definitions` removes `F` from the type `Color`
- **THEN** `waiting` is `[{ "script": "Color", "componentType": "<ID of Color>", "missing": [{ "prop": "phase", "field": "F" }] }]`

#### Scenario: The field comes back

- **WHEN** `Color` waits for `F`, and `store/replace-definitions` adds `F` to the type `Color` again
- **THEN** `waiting` is `[]`, and the next tick runs the handler of `time/advance` of `Color`

#### Scenario: A reload ends the wait

- **WHEN** `Color` waits for `F`, and `update/reload` gives a version whose script `Color` does not map `F`
- **THEN** `waiting` is `[]`, and the components of `Color` get `reload` in that input

#### Scenario: A type that is not in the model

- **WHEN** a script names the component type `T`, and the model does not define `T`
- **THEN** `waiting` holds no item for that script

#### Scenario: A rewind and a replay

- **WHEN** a rewind returns to the input before the removal of `F`, and a replay of the record runs again to its end
- **THEN** after the rewind `waiting` is `[]`, and after the replay each part `update` is equal to the part of the first run

### Requirement: A waiting script gets no event

The update subsystem SHALL run no handler of a waiting script, and SHALL make no task mark for it. Each event of the components of its type SHALL be dropped, also `start`, `reload`, a held event at the clear of a fault, and the custom name of `update/send`. A dropped event SHALL NOT be a fault, SHALL NOT be held, and SHALL NOT come again when the wait ends. A component that gets `start` while its script waits SHALL count as started. The handlers of the other scripts SHALL run.

#### Scenario: A tick while the script waits

- **WHEN** `Color` waits for `F`, the type `Count` has a script with no missing field, and a tick comes
- **THEN** the handler of `Color` does not run, the handler of `Count` runs, `fault` is `null`, and the part `time` keeps `running` `true`

#### Scenario: A send to a waiting script

- **WHEN** `Color` waits for `F`, and an input `update/send` names the `Color` component and the custom name `shuffle` of its script
- **THEN** the input is accepted, no handler runs, and `writes` is `[]`

#### Scenario: A change while the script waits

- **WHEN** `Color` waits for `F`, an input changes the field `color` of the `Color` component, and then `F` comes back
- **THEN** no `changed` event runs for that input or for the return of `F`

### Requirement: The scripts port tells each new wait

`attachScripts(hub, options)` SHALL take the option `onWait`, and the port SHALL have the method `onWait(listener)`. After each applied input or rewind, the port SHALL call each listener one time for each item of `waiting` that the part `update` before did not hold with the same `missing`. The listener SHALL get the item.

#### Scenario: One call for one wait

- **WHEN** a removal of `F` makes `Color` wait, and three ticks come
- **THEN** the listener gets one call with the item of `Color`

#### Scenario: A new wait after the end of a wait

- **WHEN** `F` comes back, and a later input removes `F` again
- **THEN** the listener gets a second call

### Requirement: The wrapped store applies the writes of one input as one input

When its store declares the input type `<id>/write-fields`, the wrapped store SHALL apply the items of `writes` of the part `update` whose store is its own store as one `write-fields` input for each run of `set-field` and `clear-field` items, in the order of `writes`. It SHALL apply each `add-asset` item as its own input at its place in that order. When that list is empty, it SHALL apply no input. When the store does not declare that type, the wrapped store SHALL apply one input for each item.

#### Scenario: One input for the writes of a tick

- **WHEN** the handlers of one tick make three writes to the store `store`, and a spy records the inputs that the wrapped store gives to the store
- **THEN** the spy records one `store/write-fields` input with the three writes in their order, with no `script` and no `store` key

#### Scenario: A tick with no write

- **WHEN** no handler writes in a tick
- **THEN** the wrapped store gives the store no `write-fields` input

#### Scenario: A store with no write-fields input

- **WHEN** the wrapped store wraps a stand-in store that declares `set-field` and `clear-field` but not `write-fields`, and the part `update` holds two writes
- **THEN** the wrapped store gives the stand-in two inputs, one for each write

#### Scenario: An add-asset write before field writes

- **WHEN** the part `update` holds an `add-asset` write and then two field writes to the store `store`
- **THEN** the spy records one `store/add-asset` input and then one `store/write-fields` input with the two field writes

### Requirement: A reload from a version that the process knows only by its digests

A library can hold a version only by its digests (the digest of the set and the digest of each script). When the part `update` has such a version, the update subsystem SHALL apply `update/reload` of a loaded version, with the changed scripts that the digests give. It SHALL refuse each other input, and a reload while the part holds a fault, with `The version <n> of the scripts is not loaded in this process.`

#### Scenario: A reload from a version of digests

- **WHEN** the library holds the version 3 by its digests and the version 4 with its code, the part `update` has the version 3, and an input subsystem sends `update/reload` with the version 4
- **THEN** the part has the version 4, and only the components of the scripts whose digests differ get `reload`

#### Scenario: Another input at a version of digests

- **WHEN** the library holds the version 3 by its digests, the part `update` has the version 3, and an input subsystem sends `time/advance`
- **THEN** the result is `invalid`, a problem says `The version 3 of the scripts is not loaded in this process.`, and the part `update` does not change

#### Scenario: A digest that differs

- **WHEN** the library holds the version 3 by its digests, and the part `update` has the version 3 with another digest
- **THEN** `update/reload` is `invalid` with `The version 3 of the scripts in this process is not the version of the record.`

### Requirement: A fault has the line of the throw

When a handler throws, `fault` of the part `update` SHALL have `line`: the line of the first frame of the stack of the error in the code file `<script>.ts` of the script, from 1. With no such frame, `fault` SHALL have no `line`. The part SHALL NOT hold the text of the stack.

#### Scenario: The line of the throw

- **WHEN** the handler of the custom event `boom` of the script `Bomb` throws `new Error('boom')` at line 4 of `Bomb.ts`
- **THEN** `fault` has the message `boom` and the line 4

#### Scenario: A throw in a helper file

- **WHEN** the handler of `Bomb` calls a function of a helper file at line 7 of `Bomb.ts`, and that function throws
- **THEN** `fault` has the line 7

#### Scenario: A thrown value with no stack

- **WHEN** a handler throws the text `'boom'`
- **THEN** `fault` has the message `boom` and no `line`
