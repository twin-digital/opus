# Spec Delta

## MODIFIED Requirements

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

### Requirement: The part update holds the state of the scripts

The part `update` SHALL hold `begun` (`true` after `update/start`), `started` (the component IDs with `start`, in model order), `fault` and `missed` (the fault and its held state or `null`), and `writes`, `marks`, and `taskResult` (the store inputs of the handlers, the task marks, and the task outcome or `null` of the last input). `started` SHALL hold each live component with `start`, also of a type with no script. The update subsystem SHALL come after `time` and before the wrapped store.

#### Scenario: The first part

- **WHEN** a hub has the update and has applied no input
- **THEN** the part `update` is `{ "begun": false, "started": [], "fault": null, "missed": null, "writes": [], "marks": [], "taskResult": null, "version": 1, "digest": "", "reloadError": null }`

#### Scenario: After the start

- **WHEN** the model has the enabled components `a` and `b` and the disabled component `c`, the type of `b` has no script, and the hub applies `update/start`
- **THEN** the part `update` has `begun` `true` and `started` `["a", "b"]`

#### Scenario: A removed entity

- **WHEN** the component `a` got `start`, and an input removes its entity
- **THEN** `started` does not hold `a`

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
