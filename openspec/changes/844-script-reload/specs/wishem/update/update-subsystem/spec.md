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
- **THEN** the wrapped store has the ID `product`, the update subsystem has the ID `update`, and the input types of each of the two are the input types of that store, `time/advance`, `time/set-running`, `update/start`, `update/reload`, and `update/reload-failed`

### Requirement: The two subsystems of the update declare the same input types

The update subsystem and the wrapped store SHALL declare the same input types: each input type of the store, `time/advance`, `time/set-running`, `update/start`, `update/reload`, and `update/reload-failed`. For each input, the update subsystem SHALL set `writes` to the writes of the handlers of that input, or to an empty list.

#### Scenario: The writes of a tick are applied one time

- **WHEN** the handler of `time/advance` of `Count` adds 1 to `count` from `0` in a tick, and then an input `store/set-field` changes a field of a different component
- **THEN** the count is `1`, `writes` of the part `update` is empty, and the store did not apply the write of the tick a second time

#### Scenario: The input types of a reload

- **WHEN** the update wraps a store
- **THEN** the input types of the update subsystem and of the wrapped store each hold `update/reload` and `update/reload-failed`

### Requirement: A held fault stops the handlers until the time runs again

While the part `update` holds a fault, the update subsystem SHALL run no handler, the wrapped store SHALL apply each input of the store, and the update subsystem SHALL refuse each input that is not an input of the store and is not `time/set-running`, `update/reload`, or `update/reload-failed`. Each input of the store SHALL add the names of its changed mapped props to `changed` of `missed`. `time/set-running` with `running` `true` SHALL set `fault` and `missed` to `null`.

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

### Requirement: The part update holds the state of the scripts

The part `update` SHALL hold `begun` (true after `update/start`), `started` (the IDs of the components in the model that got `start`, in the model order), `fault` (the fault, or `null`), `missed` (the state of a held fault, or `null`), and `writes` (the store inputs of the handlers of the last input). `started` SHALL hold each live component that got `start`, also a component of a type with no script. The update subsystem SHALL come after `time` and before the wrapped store.

#### Scenario: The first part

- **WHEN** a hub has the update and has applied no input
- **THEN** the part `update` is `{ "begun": false, "started": [], "fault": null, "missed": null, "writes": [], "version": 1, "digest": "", "reloadError": null }`

#### Scenario: After the start

- **WHEN** the model has the enabled components `a` and `b` and the disabled component `c`, the type of `b` has no script, and the hub applies `update/start`
- **THEN** the part `update` has `begun` `true` and `started` `["a", "b"]`

#### Scenario: A removed entity

- **WHEN** the component `a` got `start`, and an input removes its entity
- **THEN** `started` does not hold `a`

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

#### Scenario: Two components with a reload and a changed field

- **WHEN** two started `Color` components `a` and `b` are live at the fault, the script `Color` is loaded again and an input changes the color of both while the fault is held, and then the fault clears
- **THEN** the handlers run in this order: `reload` of `a`, `changed` of `a`, `reload` of `b`, `changed` of `b`

## ADDED Requirements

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

After each rewind, when `version` of the part `update` is not the last version that the process loaded, or when the last load succeeded and `reloadError` is not `null`, the scripts port SHALL send `update/reload` with the last version. When the last load failed and `reloadError` does not hold its message, the port SHALL send `update/reload-failed` with that message. These inputs SHALL come before each input of a timer after the rewind.

#### Scenario: A step back across a reload

- **WHEN** a construct applies a tick, a reload to the version 2, and `hub/rewind` to the state before the tick
- **THEN** the record holds `update/reload` with the version 2 after the `hub/rewind`, with no `time/advance` between them, and the next tick runs the handlers of the version 2

#### Scenario: A step back to a position after a corrected failure

- **WHEN** a load fails (`reloadError` is set), a later `update/reload` with the same version corrects it, and then a rewind returns to a position between the failure and the correction
- **THEN** the port sends `update/reload` with the last version after the `hub/rewind`, and `reloadError` is `null`

#### Scenario: A rewind with no reload

- **WHEN** a construct that loaded only the version 1 rewinds
- **THEN** the port sends no `update/reload`
