## MODIFIED Requirements

### Requirement: The update subsystem wraps the store one time

The package `@thrashplay/wishem-update` SHALL make two model subsystems from one store and one list of checked scripts: the update subsystem with the ID `update`, and the wrapped store with the ID and the first part of the store. The wrapped store SHALL apply each input type of the store as the store does, and then the writes of the handlers of that input. A construct SHALL have one update subsystem.

#### Scenario: An input of the store

- **WHEN** a hub has the time subsystem and the two subsystems of the update of a store, and an input subsystem sends `store/set-field` with a correct value
- **THEN** the part `store` holds the value, as with the store alone

#### Scenario: An input that the store refuses

- **WHEN** an input subsystem sends `store/set-field` for a component that does not exist
- **THEN** the hub refuses the input with the reason `invalid`, as with the store alone

#### Scenario: A store with a different ID

- **WHEN** the update wraps a store with the ID `product`
- **THEN** the wrapped store has the ID `product`, the update subsystem has the ID `update`, and the input types of each of the two are the input types of that store, `time/advance`, `time/set-running`, and `update/start`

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

## REMOVED Requirements

### Requirement: A native behavior does not run for a component of an asset

**Reason**: A script replaces the native behavior. See "No handler gets an event for a component of an asset".
**Migration**: See "No handler gets an event for a component of an asset".

### Requirement: A native behavior acts on one component type

**Reason**: A script replaces the native behavior. A handler gets the props of one component and a context, and returns the props that it changes.
**Migration**: Write a script `scripts/<Name>.ts` with a handler `time/advance` and a sidecar `scripts/<Name>.script.json`. See `wishem/scripts/script-contract`.

### Requirement: The behaviors run in the order of the list

**Reason**: The handlers of scripts run for each entity in the model order and then for each component in its order. A component type has one script, so no list of behaviors exists.
**Migration**: Put the rules of one component type in one script. See "The handlers run in the model order".

### Requirement: A fault of a behavior refuses the tick

**Reason**: A fault of a handler is recorded in the part `update`, and the construct pauses.
**Migration**: See "A fault of a handler is recorded and the input keeps no write of a handler".

### Requirement: The list of behaviors is checked

**Reason**: The loader checks the scripts of a folder. See `wishem/scripts/script-contract`.
**Migration**: Give `createUpdate` the result of `loadScripts` or `checkScripts`.

### Requirement: A native behavior runs for each enabled component of its type

**Reason**: A script replaces the native behavior. Its handlers run for each enabled component of the type of the script, in the model order.
**Migration**: See "The handlers run in the model order" (two components of one type in one entity) and "A disabled entity or component gets no event" (a disabled component, a disabled entity, and an entity that is enabled again).

## ADDED Requirements

### Requirement: The two subsystems of the update declare the same input types

The update subsystem and the wrapped store SHALL declare the same input types: each input type of the store, `time/advance`, `time/set-running`, and `update/start`. For each input, the update subsystem SHALL set `writes` to the writes of the handlers of that input, or to an empty list.

#### Scenario: The writes of a tick are applied one time

- **WHEN** the handler of `time/advance` of `Count` adds 1 to `count` from `0` in a tick, and then an input `store/set-field` changes a field of a different component
- **THEN** the count is `1`, `writes` of the part `update` is empty, and the store did not apply the write of the tick a second time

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

When an input other than `time/advance` changes a field of a started, enabled component, and the prop map of its script names that field, the update subsystem SHALL send `changed` to that component, with the names of the changed props in the order of the map. A write of a handler SHALL NOT send `changed`.

#### Scenario: A change of the panel

- **WHEN** an input `store/set-field` changes the color of a started `Color` component from `#1d4ed8` to `#000000`
- **THEN** the handler of `changed` runs for that component with the event `{ type: 'changed', props: ['color'] }`

#### Scenario: The same value

- **WHEN** an input `store/set-field` sets the color to the color that it has
- **THEN** the handler of `changed` does not run

#### Scenario: A write of a handler

- **WHEN** the handler of `time/advance` of `Color` writes a new color
- **THEN** the handler of `changed` does not run in that tick

### Requirement: The part update holds the state of the scripts

The part `update` SHALL hold `begun` (true after `update/start`), `started` (the IDs of the components in the model that got `start`, in the model order), `fault` (the fault, or `null`), `missed` (the state of a held fault, or `null`), and `writes` (the store inputs of the handlers of the last input). `started` SHALL hold each live component that got `start`, also a component of a type with no script. The update subsystem SHALL come after `time` and before the wrapped store.

#### Scenario: The first part

- **WHEN** a hub has the update and has applied no input
- **THEN** the part `update` is `{ "begun": false, "started": [], "fault": null, "missed": null, "writes": [] }`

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

When a handler throws, or returns a value that the store refuses or that is not correct, the update subsystem SHALL set `fault` of the part `update` to the name of the script, the event, the entity, the component, the message (`errorText` of the error), and the sequence number of the input. The input SHALL be accepted with no write of any handler of that input. `begun` and `started` SHALL keep their values from before the input.

#### Scenario: A handler throws at a tick

- **WHEN** the handler of `time/advance` of the script `Color` throws `Error('boom')`, and an input subsystem sends one tick
- **THEN** the result is `ok`, the part `time` has one more tick, the part `store` does not change, and `fault` names `Color`, `time/advance`, the entity, the component, and the message `boom`

#### Scenario: A thrown error with a code

- **WHEN** the handler of `start` of a script throws an error with the code `E_TEST` and the message `boom`
- **THEN** `fault` has the message `E_TEST: boom`

#### Scenario: A value of the wrong type

- **WHEN** a handler writes the text `"x"` into a field of the type `number`
- **THEN** `fault` has a message that names the field and the type `number`, and the part `store` does not change

#### Scenario: A change of the panel whose handler throws

- **WHEN** the handler of `changed` of `Color` throws, and an input `store/set-field` changes the color
- **THEN** the store holds the new color, and `fault` names the event `changed`

### Requirement: A fault keeps the state of the held events

At a fault, `missed` SHALL hold `live`, the IDs of the started components that were live before the input, in the model order, and `changed`, the names of the mapped props that the input of the store changed for each component of `live`. For a fault in the input of a clear, `live` and `changed` SHALL be those of the `missed` before that input.

#### Scenario: A fault of a change of the panel

- **WHEN** the components `a` and `b` got `start` and are live, and the handler of `changed` of `b` throws in an input `store/set-field` that changes the color of `b`
- **THEN** `live` of `missed` is `["a", "b"]`, and `changed` of `missed` holds `color` for `b`

#### Scenario: A fault at the clear

- **WHEN** `missed` holds the component `b` with `color` in `changed`, and a handler fails in the input that clears the fault
- **THEN** the new `missed` still holds `b` with `color` in `changed`

### Requirement: A held fault stops the handlers until the time runs again

While the part `update` holds a fault, the update subsystem SHALL run no handler, the wrapped store SHALL apply each input of the store, and the update subsystem SHALL refuse each input that is not an input of the store and is not `time/set-running`. Each input of the store SHALL add the names of its changed mapped props to `changed` of `missed`. `time/set-running` with `running` `true` SHALL set `fault` and `missed` to `null`.

#### Scenario: A tick while a fault is held

- **WHEN** the part `update` holds a fault of `Color`, and an input subsystem sends one tick
- **THEN** the result is `invalid`, a problem says `A fault of the script Color holds the construct.`, and the part `time` does not change

#### Scenario: update/start while a fault is held

- **WHEN** the part `update` holds a fault, and an input subsystem sends `update/start`
- **THEN** the result is `invalid`, a problem says `A fault of the script <name> holds the construct.`, and `onFault` of a scripts port gets a fault with the event `update/start`

#### Scenario: A change of the panel while a fault is held

- **WHEN** the part `update` holds a fault, and an input `store/set-field` changes a color
- **THEN** the store holds the new color, no handler runs, and `changed` of `missed` holds `color` for that component

#### Scenario: Resume clears the fault

- **WHEN** the part `update` holds a fault, and an input `time/set-running` sets `running` to `true`
- **THEN** `fault` and `missed` are `null`, and the next tick runs the handlers

### Requirement: The clear of a fault sends the events that the fault held back

In the input that clears a fault, the update subsystem SHALL send the events of the rule of the events, with the components of `live` of `missed` as the components that were live before the input, and the prop names of `changed` of `missed` as the changed props. Each component SHALL get at most one event, in the model order. When `begun` is `false`, the clear SHALL send no event. The writes of these handlers SHALL apply in the input of the clear.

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
