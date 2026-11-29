## MODIFIED Requirements

### Requirement: The two subsystems of the update declare the same input types

The update subsystem and the wrapped store SHALL declare the same input types: each input type of the store, `time/advance`, `time/set-running`, `update/start`, `update/reload`, `update/reload-failed`, `update/send`, and `update/resume`. For each input, the update subsystem SHALL set `writes` to the writes of the handlers of that input, or to an empty list.

#### Scenario: The writes of a tick are applied one time

- **WHEN** the handler of `time/advance` of `Count` adds 1 to `count` from `0` in a tick, and then an input `store/set-field` changes a field of a different component
- **THEN** the count is `1`, `writes` of the part `update` is empty, and the store did not apply the write of the tick a second time

#### Scenario: The input types of a reload

- **WHEN** the update wraps a store
- **THEN** the input types of the update subsystem and of the wrapped store each hold `update/reload` and `update/reload-failed`

#### Scenario: The input types of a custom event and of a resume

- **WHEN** the update wraps a store
- **THEN** the input types of the update subsystem and of the wrapped store each hold `update/send` and `update/resume`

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

## ADDED Requirements

### Requirement: The update subsystem and the wrapped store can be made one by one

`@thrashplay/wishem-update` SHALL export `createUpdateSubsystem(options)` for the update subsystem (ID `update`) and `createWritesStore(store)` for the wrapped store. `createUpdate(options)` SHALL give the list of these two. The wrapped store SHALL apply the input of the store and each other input type of the update subsystem, and then the `writes` of the part `update`. It SHALL need no script.

#### Scenario: The same result as createUpdate

- **WHEN** a hub gets `createUpdateSubsystem({ store, scripts })` and `createWritesStore(store)` in this order, and a second hub gets `createUpdate({ store, scripts })`, and both apply the same inputs
- **THEN** the joined states of the two hubs are equal

#### Scenario: A wrapped store with no scripts

- **WHEN** a hub gets a stand-in subsystem `update` and `createWritesStore(store)`, and the stand-in gives a part with one write
- **THEN** the part `store` holds the value of that write

### Requirement: The input update/send runs the handler of a custom name for one component

The update subsystem and the wrapped store SHALL declare the input type `update/send`, with the payload `{ component, name }`. The update subsystem SHALL run the handler `name` of the script of the component type, for that component only, with the event `{ type: name }`, and SHALL write the changed props as for each other handler. It SHALL send no `changed` and no other event to a different component. `random()` SHALL give the values of the sequence number of the input.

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

### Requirement: The update subsystem refuses an update/send that cannot run

The update subsystem SHALL refuse `update/send` with the reason `invalid`, and the record SHALL hold no input, when the payload is not correct, the name is not a custom name, the component is not a component of an entity (also a component of an asset), the component or its entity is disabled, `begun` is `false`, the part `update` holds a fault, or the script has no handler of that name. Each problem SHALL name the cause, with the path `['payload', <field>]` for a field of the payload.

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

After each rewind that leaves `begun` `false` and no fault in the part `update`, the scripts port SHALL send `update/start`. After each applied `update/resume` that leaves `begun` `false` and no fault, the port SHALL send `update/start` too, as it does after `time/set-running` with `running` `true`. The port SHALL send it in the same drain as the rewind or the resume, before an input of a timer. The rule SHALL hold for each construct, also a product construct with a part `time`.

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

`scriptWrites(part)` of `@thrashplay/wishem-update` SHALL give one item for each item of `writes` of the part `update`, in the order of `writes`, with `script`, `component`, `field`, and `value` (`undefined` for a `clear-field`). It SHALL give an empty list for a part with no write.

#### Scenario: A write of a script

- **WHEN** the part `update` has one `set-field` write of `AppBar` for the field `renames` with the value `1`
- **THEN** `scriptWrites` gives one item with the script `AppBar`, that component, that field, and the value `1`

#### Scenario: A cleared field

- **WHEN** the part `update` has one `clear-field` write of `AppBar`
- **THEN** the item has the value `undefined`
