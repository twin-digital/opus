## MODIFIED Requirements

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

## ADDED Requirements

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
