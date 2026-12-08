## MODIFIED Requirements

### Requirement: The part update holds the state of the scripts

The part `update` SHALL hold `begun` (`true` after `update/start`), `started` (the component IDs with `start`, in model order), `fault` and `missed` (the fault and its held state or `null`), and `writes`, `marks`, and `taskResult` (the store inputs of the handlers, the task marks, and the task outcome or `null` of the last input). `started` SHALL hold each live component with `start`, also of a type with no script. The update subsystem SHALL come after `time` and before the wrapped store.

#### Scenario: The first part

- **WHEN** a hub has the update and has applied no input
- **THEN** the part `update` is `{ "begun": false, "started": [], "fault": null, "missed": null, "waiting": [], "writes": [], "marks": [], "taskResult": null, "version": 1, "digest": "", "reloadError": null }`

#### Scenario: After the start

- **WHEN** the model has the enabled components `a` and `b` and the disabled component `c`, the type of `b` has no script, and the hub applies `update/start`
- **THEN** the part `update` has `begun` `true` and `started` `["a", "b"]`

#### Scenario: A removed entity

- **WHEN** the component `a` got `start`, and an input removes its entity
- **THEN** `started` does not hold `a`

## ADDED Requirements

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
